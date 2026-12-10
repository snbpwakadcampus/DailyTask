// SNBP ERP — live data subscriptions shared by modules.
import { collection, query, where, onSnapshot, documentId, doc, getDocs, setDoc, writeBatch } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { db, S, soon, isManager, isApprover, isHod, addD, today, lvlShort } from './core.js';

// Daily activity lives in one document per day: days/2026-12-10 = { emp001: {...}, emp002: {...} }.
const watchers = {};
export function watchDays(name, lo, hi, after) {
  if (watchers[name] && watchers[name].lo === lo && watchers[name].hi === hi) return;
  if (watchers[name]) { try { watchers[name].off(); } catch (_) {} }
  const w = { lo, hi, seen: new Set() };
  w.off = onSnapshot(query(collection(db, 'days'), where(documentId(), '>=', lo), where(documentId(), '<=', hi)), sn => {
    const seen = new Set();
    for (const d of sn.docs) { S.days[d.id] = d.data(); seen.add(d.id); }
    for (const d of w.seen) if (!seen.has(d)) delete S.days[d];
    w.seen = seen; after ? after() : soon();
  }, () => {});
  watchers[name] = w;
  S.unsub.push(() => { try { w.off(); } catch (_) {} if (watchers[name] === w) delete watchers[name]; });
}
// Make sure the dashboard's date range is loaded (the recent 60 days always are).
export function ensureDays(lo, hi) {
  const r = watchers.recent;
  if (r && lo >= r.lo && hi <= r.hi) return;
  watchDays('dash', lo, hi);
}

export function startData() {
  const me = S.me;
  watchDays('recent', addD(today(), -59), today(), () => { S.mineLoaded = true; soon(); });
  S.unsub.push(onSnapshot(collection(db, 'staff'), sn => { S.staff = sn.docs.map(d => ({ id: d.id, ...d.data() })); if (isManager(S.me)) syncRoster(); soon(); }, () => {}));
  S.unsub.push(onSnapshot(collection(db, 'notices'), sn => { S.notices = sn.docs.map(d => ({ id: d.id, ...d.data() })); soon(); }, () => {}));
  // Leave: each person sees their own; HOD also sees the department; principal and managers see all.
  const L = {}; const put = (k, docs) => { L[k] = docs; const m = new Map(); for (const arr of Object.values(L)) for (const x of arr) m.set(x.id, x); S.leaves = [...m.values()]; soon(); };
  const lq = (k, q) => S.unsub.push(onSnapshot(q, sn => put(k, sn.docs.map(d => ({ id: d.id, ...d.data() }))), () => {}));
  if (isApprover(me)) lq('all', collection(db, 'leaves'));
  else {
    lq('own', query(collection(db, 'leaves'), where('uid', '==', S.uid)));
    if (isHod(me) && me.dept) lq('dept', query(collection(db, 'leaves'), where('dept', '==', me.dept)));
  }
  if (isManager(me)) {
    S.unsub.push(onSnapshot(collection(db, 'roster'), sn => { S.roster = sn.docs.map(d => ({ id: d.id, ...d.data() })); S.rosterLoaded = true; syncRoster(); }, () => {}));
    migrateOld();
  }
}

// Public board names (roster) mirror staff records; a manager's browser keeps them in step.
export const pubOf = s => ({ name: s.name || '', emp: s.emp, empId: s.empId || s.emp, role: s.role || '', dept: s.dept || '', level: lvlShort(s), active: !!s.active });
let syncing = false;
export async function syncRoster() {
  if (!S.rosterLoaded || syncing || !isManager(S.me)) return;
  const pick = x => JSON.stringify({ name: x.name || '', emp: x.emp, empId: x.empId || x.emp, role: x.role || '', dept: x.dept || '', level: x.level || '', active: !!x.active });
  const want = S.staff.map(s => [s.id, pubOf(s)]).filter(([id, p]) => { const x = (S.roster || []).find(y => y.id === id); return !x || pick(x) !== pick(p); });
  if (!want.length) return;
  syncing = true;
  try { const b = writeBatch(db); for (const [id, p] of want.slice(0, 400)) b.set(doc(db, 'roster', id), p); await b.commit(); } catch (_) {}
  syncing = false;
}
async function migrateOld() {
  try {
    if (localStorage.getItem('snbp-migrated-v2')) return;
    const sn = await getDocs(collection(db, 'entries')); const by = {};
    for (const d of sn.docs) { const e = d.data(); if (e.emp && e.date) (by[e.date] || (by[e.date] = {}))[e.emp] = e; }
    for (const [date, m] of Object.entries(by)) await setDoc(doc(db, 'days', date), m, { merge: true });
    localStorage.setItem('snbp-migrated-v2', '1');
  } catch (_) {}
}
