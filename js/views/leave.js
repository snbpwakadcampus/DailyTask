// Leave — apply, track, approve. Chain: employee → HOD (recommend) → Principal (approve); HOD → Principal; Principal / Sub-admin → Admin.
import { collection, doc, addDoc, updateDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { db, S, esc, today, fmt, days, isHoliday, setting, lvlOf, isManager, isApprover, isHod, activeStaff, av, toast, errMsg, byUid } from '../core.js';

let tab = null, busy = false;
const ST = { pending_hod: ['Waiting for HOD', 'wip'], pending_principal: ['Waiting for Principal', 'wip'], pending_admin: ['Waiting for Admin', 'wip'], approved: ['Approved', 'tl'], rejected: ['Rejected', 'cl'], cancelled: ['Cancelled', ''] };
const countDays = (a, b, half) => half ? 0.5 : days(a, b).filter(d => !isHoliday(d)).length;
const year = () => today().slice(0, 4);
const used = (uid, code) => S.leaves.filter(l => l.uid === uid && l.type === code && l.status === 'approved' && (l.from || '').startsWith(year())).reduce((s, l) => s + (+l.days || 0), 0);
function firstStatus(me) {
  const L = lvlOf(me);
  if (L === 'faculty' || L === 'staff') return activeStaff().some(s => lvlOf(s) === 'hod' && s.dept === me.dept && s.id !== S.uid) ? 'pending_hod' : 'pending_principal';
  if (L === 'hod') return 'pending_principal';
  return 'pending_admin';
}
const approversFor = (status, dept) => activeStaff().filter(s => status === 'pending_hod' ? lvlOf(s) === 'hod' && s.dept === dept : status === 'pending_principal' ? lvlOf(s) === 'principal' : ['admin'].includes(lvlOf(s))).map(s => s.id).filter(id => id !== S.uid);
const canAct = l => l.uid !== S.uid && (
  (isManager(S.me) && l.status.startsWith('pending')) ||
  (lvlOf(S.me) === 'principal' && ['pending_hod', 'pending_principal'].includes(l.status)) ||
  (isHod(S.me) && l.status === 'pending_hod' && l.dept === S.me.dept));
export const pendingForMe = () => S.leaves.filter(canAct);
async function mail(kind, toUids, data) { for (const u of [...new Set(toUids)].slice(0, 10)) { try { await addDoc(collection(db, 'outbox'), { kind, toUid: u, data, at: Date.now() }); } catch (_) {} } }

export default {
  render(el) {
    const me = S.me, types = setting('leaveTypes') || [], mine = S.leaves.filter(l => l.uid === S.uid).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    const todo = pendingForMe().sort((a, b) => (a.from || '').localeCompare(b.from || ''));
    const approver = isApprover(me) || isHod(me);
    const tabNow = tab || (todo.length ? 'approvals' : 'apply');
    const T = today(), onLeave = S.leaves.filter(l => l.status === 'approved' && l.from <= T && l.to >= T && (isApprover(me) || l.dept === me.dept));
    el.innerHTML = `
    <div class="vhead"><div><h1>Leave</h1><p class="mut">Apply, track and approve leave. Balances are for ${year()}.</p></div></div>
    <div class="bal">${types.filter(t => +t.quota > 0).map(t => { const u = used(S.uid, t.code), left = Math.max(0, +t.quota - u); return `<div class="card"><span class="sm mut">${esc(t.name)}</span><b>${left}<small> / ${+t.quota}</small></b><div class="bar"><i style="width:${Math.min(100, u / t.quota * 100)}%"></i></div><span class="sm mut">${u} used</span></div>`; }).join('')}</div>
    <div class="tabs" role="tablist">${[['apply', 'Apply for leave'], ['mine', `My requests (${mine.length})`], ...(approver ? [['approvals', `Approvals${todo.length ? ` <b class="nb">${todo.length}</b>` : ''}`], ['who', 'On leave today']] : [])].map(([k, t]) => `<button role="tab" data-tab="${k}" aria-selected="${tabNow === k}">${t}</button>`).join('')}</div>
    <div id="ltab">${tabNow === 'apply' ? apply(types) : tabNow === 'mine' ? list(mine, false) : tabNow === 'approvals' ? (todo.length ? list(todo, true) : '<p class="card mut">Nothing waiting for you. 🎉</p>') : who(onLeave)}</div>`;
  }
};
function apply(types) {
  const T = today(), st = firstStatus(S.me);
  return `<form id="lvForm" class="card" style="max-width:720px">
    <div class="fgrid"><div><label for="lvType">Leave type</label><select id="lvType" required>${types.map(t => `<option value="${esc(t.code)}">${esc(t.name)}${+t.quota ? ` (${Math.max(0, +t.quota - used(S.uid, t.code))} left)` : ''}</option>`).join('')}</select></div>
    <div><label>&nbsp;</label><label class="chk"><input type="checkbox" id="lvHalf"> Half day</label></div>
    <div><label for="lvFrom">From</label><input type="date" id="lvFrom" required value="${T}"></div>
    <div><label for="lvTo">To</label><input type="date" id="lvTo" required value="${T}"></div>
    <div class="wide"><label for="lvWhy">Reason</label><textarea id="lvWhy" rows="2" maxlength="400" required placeholder="e.g. Family function out of town"></textarea></div></div>
    <p class="sm mut" id="lvInfo">Goes to: <b>${{ pending_hod: 'your HOD, then the Principal', pending_principal: 'the Principal', pending_admin: 'the Admin' }[st]}</b>. Sundays and holidays are not counted.</p>
    <div class="save"><button class="pri">Send request</button><span class="sm" id="lvMsg"></span></div></form>`;
}
function list(arr, act) {
  if (!arr.length) return '<p class="card mut">No leave requests yet.</p>';
  return `<div class="lvl">${arr.map(l => { const s = ST[l.status] || [l.status, '']; const t = (setting('leaveTypes') || []).find(x => x.code === l.type);
    return `<div class="card lv"><div class="ph">${av(l.emp || l.uid, l.name)}<div><b>${esc(l.name)}</b><span class="sm mut">${esc(l.dept || '')}</span></div><span class="tag ${s[1]}" style="margin-left:auto">${s[0]}</span></div>
     <p style="margin:10px 0 4px"><b>${esc(t ? t.name : l.type)}</b> · ${l.from === l.to ? fmt(l.from) : fmt(l.from) + ' – ' + fmt(l.to)} · ${l.days} day${l.days === 1 ? '' : 's'}</p>
     <p class="sm">${esc(l.reason || '')}</p>
     ${(l.history || []).length ? `<ol class="hist">${l.history.map(h => `<li><b>${esc(h.byName)}</b> ${esc(h.action)}${h.note ? ` — “${esc(h.note)}”` : ''} <span class="mut">${new Date(h.at).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</span></li>`).join('')}</ol>` : ''}
     ${act ? `<div class="row" style="margin-top:10px"><input class="note" data-note="${l.id}" placeholder="Note (optional)" maxlength="200" style="flex:1;min-width:160px"><button class="pri" data-ok="${l.id}">${isHod(S.me) && l.status === 'pending_hod' && !isApprover(S.me) ? 'Recommend' : 'Approve'}</button><button data-no="${l.id}">Reject</button></div>`
       : l.uid === S.uid && l.status.startsWith('pending') ? `<button data-cancel="${l.id}" style="margin-top:8px">Cancel request</button>` : ''}</div>`; }).join('')}</div>`;
}
function who(arr) { return arr.length ? `<div class="lvl">${arr.map(l => `<div class="card lv"><div class="ph">${av(l.emp || l.uid, l.name)}<div><b>${esc(l.name)}</b><span class="sm mut">${esc(l.dept || '')} · ${esc(l.type)} until ${fmt(l.to)}</span></div></div></div>`).join('')}</div>` : '<p class="card mut">Nobody is on approved leave today.</p>'; }

const rr = () => window.__erpRender && window.__erpRender();
document.addEventListener('click', async e => {
  if (S.view !== 'leave' || !e.target.closest('#view')) return;
  const b = e.target.closest('button'); if (!b || busy) return;
  if (b.dataset.tab) { tab = b.dataset.tab; rr(); return; }
  const id = b.dataset.ok || b.dataset.no || b.dataset.cancel; if (!id) return;
  const l = S.leaves.find(x => x.id === id); if (!l) return;
  const note = (document.querySelector(`[data-note="${id}"]`)?.value || '').trim().slice(0, 200);
  let status, action;
  if (b.dataset.cancel) { status = 'cancelled'; action = 'cancelled the request'; }
  else if (b.dataset.no) { status = 'rejected'; action = 'rejected'; }
  else if (l.status === 'pending_hod' && isHod(S.me) && !isApprover(S.me)) { status = 'pending_principal'; action = 'recommended (sent to Principal)'; }
  else { status = 'approved'; action = 'approved'; }
  busy = true; b.disabled = true;
  try {
    await updateDoc(doc(db, 'leaves', id), { status, updatedAt: Date.now(), history: [...(l.history || []), { by: S.uid, byName: S.me.name, action, note, at: Date.now() }] });
    if (status === 'pending_principal') await mail('leave_request', approversFor('pending_principal', l.dept), { name: l.name, type: l.type, from: l.from, to: l.to, days: l.days, reason: l.reason, via: S.me.name });
    if (['approved', 'rejected'].includes(status) || status === 'pending_principal') await mail('leave_decision', [l.uid], { status, by: S.me.name, type: l.type, from: l.from, to: l.to, note });
    toast(status === 'cancelled' ? 'Request cancelled.' : `Leave ${action}.`);
  } catch (x) { toast(errMsg(x), true); b.disabled = false; }
  busy = false;
});
document.addEventListener('submit', async e => {
  if (e.target.id !== 'lvForm') return; e.preventDefault();
  const m = document.getElementById('lvMsg'), from = document.getElementById('lvFrom').value, to = document.getElementById('lvTo').value, half = document.getElementById('lvHalf').checked;
  if (to < from) { m.textContent = '"To" must be on or after "From".'; return; }
  if (half && from !== to) { m.textContent = 'A half day must start and end on the same date.'; return; }
  const n = countDays(from, to, half); if (!n) { m.textContent = 'Those dates are all Sundays or holidays.'; return; }
  const type = document.getElementById('lvType').value, t = (setting('leaveTypes') || []).find(x => x.code === type);
  if (t && +t.quota > 0 && used(S.uid, type) + n > +t.quota) { m.textContent = `Only ${Math.max(0, t.quota - used(S.uid, type))} ${t.name.toLowerCase()} days left this year.`; return; }
  const status = firstStatus(S.me), me = S.me;
  const rec = { uid: S.uid, emp: me.emp, name: me.name, dept: me.dept || '', level: lvlOf(me), type, from, to, half, days: n, reason: document.getElementById('lvWhy').value.trim().slice(0, 400), status, history: [{ by: S.uid, byName: me.name, action: 'applied', note: '', at: Date.now() }], createdAt: Date.now() };
  m.textContent = 'Sending…';
  try {
    await addDoc(collection(db, 'leaves'), rec);
    await mail('leave_request', approversFor(status, me.dept || ''), { name: me.name, type, from, to, days: n, reason: rec.reason });
    toast('Leave request sent.'); tab = 'mine'; rr();
  } catch (x) { m.textContent = errMsg(x); }
});
