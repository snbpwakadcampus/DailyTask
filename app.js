// SNBP Daily Task — app logic (Firebase Auth + Firestore, free Spark plan)
import { initializeApp, deleteApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged, createUserWithEmailAndPassword,
  updatePassword, reauthenticateWithCredential, EmailAuthProvider, sendPasswordResetEmail } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getFirestore, doc, getDoc, getDocs, setDoc, updateDoc, collection, query, where, onSnapshot, writeBatch, documentId } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

const CFG = window.SNBP_CONFIG || {};
const DOMAIN = (CFG.loginDomain || 'snbp.staff').toLowerCase();
const CLOSE_H = Number.isFinite(+CFG.closeHour) ? +CFG.closeHour : 21;

/* ---------- helpers ---------- */
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addD = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
const fmt = (s, o = { weekday: 'short', day: 'numeric', month: 'short' }) => parse(s).toLocaleDateString(undefined, o);
const CATS = ['Client work', 'Site / field', 'Sales & calls', 'Admin & docs', 'Meetings', 'Learning', 'Other'];
const STAT = ['Done', 'In progress', 'Blocked'];
const MODES = ['Office', 'Field', 'Remote'];
const COLS = ['#0d7680', '#990f3d', '#5b4a8a', '#b5651d', '#2f6b3a', '#1a5f9e', '#8a3a6b', '#6b5d58'];
let TODAY = ymd(new Date());

// Employee ID → login. "EMP014" → "emp014@snbp.staff"; a real email stays as is (then password reset emails work).
const toEmp = id => { id = String(id || '').trim().toLowerCase(); return id.includes('@') ? id : id.replace(/[^a-z0-9._-]/g, ''); };
const toEmail = emp => emp.includes('@') ? emp : `${emp}@${DOMAIN}`;
const showId = s => s ? (s.empId || s.emp) : '';
const genPw = () => { const a = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789'; const r = crypto.getRandomValues(new Uint32Array(10)); return Array.from(r, x => a[x % a.length]).join(''); };
const authMsg = e => ({
  'auth/invalid-credential': 'Wrong Employee ID or password.', 'auth/wrong-password': 'Wrong password.', 'auth/user-not-found': 'No account with that Employee ID.',
  'auth/too-many-requests': 'Too many tries. Wait a few minutes and try again.', 'auth/email-already-in-use': 'That Employee ID already has a login.',
  'auth/weak-password': 'Password must be at least 8 characters.', 'auth/invalid-email': 'That Employee ID has characters that cannot be used.',
  'auth/network-request-failed': 'No internet connection.', 'permission-denied': 'You do not have permission to do that.',
  'auth/operation-not-allowed': 'Email/Password sign-in is not turned on in Firebase yet.'
}[e?.code] || (e?.message || 'Something went wrong.'));

$('#orgName').textContent = CFG.orgName || 'SNBP';
document.title = `${CFG.orgName || 'SNBP'} Daily Task`;

/* ---------- state ---------- */
const S = { view: 'today', period: 'day', date: TODAY, person: 'all', dept: 'all', q: '', fDate: TODAY, form: null,
  uid: null, me: null, staff: [], roster: [], days: {}, winKey: '', mineLoaded: false, lastEnts: [], unsub: [] };

/* ---------- evening clock ---------- */
function tick() {
  const n = new Date(), nt = ymd(n);
  if (nt !== TODAY) { const was = TODAY; TODAY = nt; if (S.date === was) S.date = nt; if (S.fDate === was) { S.fDate = nt; S.form = null; } if (S.me) render(); }
  const m = n.getHours() * 60 + n.getMinutes(), p = Math.min(1, Math.max(0, (m - 540) / 720));
  $('#skyDot').style.left = `calc(${p * 100}% - 2px)`;
  const close = CLOSE_H * 60, open = Math.min(17, CLOSE_H - 1) * 60, h12 = h => `${(h % 12) || 12} ${h < 12 ? 'AM' : 'PM'}`;
  let t;
  if (m < open) t = `Evening log opens at ${h12(open / 60)}`;
  else if (m < close) { const l = close - m; t = `Log closes at ${h12(CLOSE_H)} · ${Math.floor(l / 60)}h ${l % 60}m left`; }
  else t = 'Log closed for today · late entries welcome';
  $('#clk').textContent = t;
}
tick(); setInterval(tick, 30000);

/* ---------- screens ---------- */
function gate(id) {
  for (const g of ['config', 'setup', 'login', 'closed']) $('#g-' + g).hidden = g !== id;
  $('#app').hidden = !!id;
}

const cfgOk = CFG.firebase && CFG.firebase.apiKey && CFG.firebase.projectId;
let app, auth, db;
if (!cfgOk) { gate('config'); $('#whoName').textContent = 'Not set up'; }
else {
  app = initializeApp(CFG.firebase);
  auth = getAuth(app);
  db = getFirestore(app);
  onAuthStateChanged(auth, onUser);
}

async function onUser(u) {
  for (const f of S.unsub) { try { f(); } catch (_) {} }
  S.unsub = []; S.me = null; S.staff = []; S.roster = []; S.rosterLoaded = false; S.days = {}; S.winKey = ''; S.mineLoaded = false; S.form = null;
  $('#outBtn').hidden = !u;
  if (!u) {
    $('#whoName').textContent = '';
    let setupDone = true;
    try { setupDone = (await getDoc(doc(db, 'meta', 'setup'))).exists(); } catch (e) { setupDone = true; }
    gate(setupDone ? 'login' : 'setup');
    return;
  }
  S.uid = u.uid;
  $('#whoName').textContent = 'Signing in…';
  S.unsub.push(onSnapshot(doc(db, 'staff', u.uid), snap => {
    const me = snap.exists() ? snap.data() : null;
    if (!me || !me.active) { S.me = null; gate('closed'); $('#whoName').textContent = u.email; return; }
    const first = !S.me;
    S.me = { id: snap.id, ...me };
    $('#whoName').textContent = me.name + (me.admin ? ' · Admin' : '');
    $('#navPeople').hidden = !me.admin; $('#csvBtn').hidden = !me.admin;
    if (first) { gate(null); startData(); route(); }
  }, () => { gate('closed'); }));
}

function startData() {
  S.unsub.push(onSnapshot(collection(db, 'staff'), sn => {
    S.staff = sn.docs.map(d => ({ id: d.id, ...d.data() }));
    if (S.me.admin) syncRoster();
    soon();
  }, err => banner('Could not load the team list: ' + authMsg(err))));
  if (S.me.admin) {
    S.unsub.push(onSnapshot(collection(db, 'roster'), sn => { S.roster = sn.docs.map(d => ({ id: d.id, ...d.data() })); S.rosterLoaded = true; syncRoster(); }, () => {}));
    migrateOld();
  }
  // Your own recent days (for My day, streaks): always loaded.
  watchDays('recent', addD(TODAY, -59), TODAY, () => { const first = !S.mineLoaded; S.mineLoaded = true; if (first || S.view !== 'today' || !S.form) soon(); });
  ensureWindow();
}

// One Firestore document per day ("days/2026-12-10") holds everyone's entry for that day, keyed by Employee ID.
// That keeps reads tiny: a 60-day view is at most 60 reads, whatever the team size.
const watchers = {};
function watchDays(name, lo, hi, after) {
  if (watchers[name]) { try { watchers[name].off(); } catch (_) {} }
  const w = { lo, hi, seen: new Set() };
  w.off = onSnapshot(query(collection(db, 'days'), where(documentId(), '>=', lo), where(documentId(), '<=', hi)), sn => {
    const seen = new Set();
    for (const d of sn.docs) { S.days[d.id] = d.data(); seen.add(d.id); }
    for (const d of w.seen) if (!seen.has(d)) delete S.days[d];
    w.seen = seen;
    after ? after() : soon();
  }, err => banner('Could not load entries: ' + authMsg(err)));
  watchers[name] = w;
  S.unsub.push(() => { try { w.off(); } catch (_) {} if (watchers[name] === w) delete watchers[name]; });
}
function ensureWindow() {
  if (!S.me) return;
  const [a, z] = range();
  const lo = [a, addD(S.date, -27)].sort()[0], hi = [z, S.date].sort()[1];
  const rw = watchers.recent;
  if (rw && lo >= rw.lo && hi <= rw.hi) return;
  const key = lo + '|' + hi; if (key === S.winKey) return;
  S.winKey = key; watchDays('dash', lo, hi);
}

// Public names for the team board (no login): roster/{uid} = name, Employee ID, designation, department, active.
const pubOf = s => ({ name: s.name || '', emp: s.emp, empId: s.empId || s.emp, role: s.role || '', dept: s.dept || '', active: !!s.active });
let syncing = false;
async function syncRoster() {
  if (!S.rosterLoaded || syncing || !S.me?.admin) return;
  const want = S.staff.map(s => [s.id, pubOf(s)]).filter(([id, p]) => { const x = S.roster.find(y => y.id === id); return !x || JSON.stringify(pubOf(x)) !== JSON.stringify(p); });
  if (!want.length) return;
  syncing = true;
  try { const b = writeBatch(db); for (const [id, p] of want.slice(0, 400)) b.set(doc(db, 'roster', id), p); await b.commit(); } catch (_) {}
  syncing = false;
}
// Moves entries saved by the first version (one document per person per day) into the day documents. Runs once per browser.
async function migrateOld() {
  try {
    if (localStorage.getItem('snbp-migrated-v2')) return;
    const sn = await getDocs(collection(db, 'entries'));
    const by = {};
    for (const d of sn.docs) { const e = d.data(); if (e.emp && e.date) (by[e.date] || (by[e.date] = {}))[e.emp] = e; }
    for (const [date, m] of Object.entries(by)) await setDoc(doc(db, 'days', date), m, { merge: true });
    localStorage.setItem('snbp-migrated-v2', '1');
  } catch (_) {}
}

function banner(t) { const b = $('#banner'); b.textContent = t; b.style.display = t ? 'block' : 'none'; }
$('#outBtn').addEventListener('click', () => signOut(auth));

/* ---------- first admin + sign in ---------- */
$('#setupForm').addEventListener('submit', async e => {
  e.preventDefault();
  const err = $('#suErr'), btn = e.submitter || e.target.querySelector('button'); err.textContent = '';
  const emp = toEmp($('#suId').value), name = $('#suName').value.trim();
  if (!emp) { err.textContent = 'Enter an Employee ID.'; return; }
  btn.disabled = true;
  try {
    const cred = await createUserWithEmailAndPassword(auth, toEmail(emp), $('#suPw').value);
    const b = writeBatch(db);
    b.set(doc(db, 'staff', cred.user.uid), { name: name.slice(0, 80), emp, empId: $('#suId').value.trim().slice(0, 60), role: $('#suRole').value.trim().slice(0, 80), dept: $('#suDept').value.trim().slice(0, 80), admin: true, active: true, createdAt: Date.now() });
    b.set(doc(db, 'roster', cred.user.uid), { name: name.slice(0, 80), emp, empId: $('#suId').value.trim().slice(0, 60), role: $('#suRole').value.trim().slice(0, 80), dept: $('#suDept').value.trim().slice(0, 80), active: true });
    b.set(doc(db, 'meta', 'setup'), { at: Date.now(), by: cred.user.uid });
    await b.commit();
  } catch (x) { err.textContent = authMsg(x); btn.disabled = false; }
});
$('#loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  const err = $('#liErr'), btn = e.target.querySelector('button'); err.textContent = ''; btn.disabled = true;
  try { await signInWithEmailAndPassword(auth, toEmail(toEmp($('#liId').value)), $('#liPw').value); $('#liPw').value = ''; }
  catch (x) { err.textContent = authMsg(x); }
  btn.disabled = false;
});

/* ---------- data helpers ---------- */
const active = () => S.staff.filter(s => s.active).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
const byEmp = emp => S.staff.find(s => s.emp === emp && s.active) || S.staff.find(s => s.emp === emp) || {};
const nameOf = emp => byEmp(emp).name || emp;
const hrs = e => (e.tasks || []).reduce((a, t) => a + (+t.h || 0), 0);
const hasBlock = e => !!(e.block && e.block.trim()) || (e.tasks || []).some(t => t.s === 'Blocked');
const initials = n => String(n).split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';
const colOf = id => { let h = 0; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return COLS[h % COLS.length]; };
const av = emp => `<span class="av" style="background:${colOf(emp)}">${esc(initials(nameOf(emp)))}</span>`;
const entry = (emp, d) => (S.days[d] || {})[emp];
const myE = d => entry(S.me.emp, d);
const workday = d => parse(d).getDay() !== 0;
function streak(emp) { let d = TODAY, n = 0; if (!entry(emp, d)) d = addD(d, -1); for (let i = 0; i < 400; i++) { if (!workday(d)) { d = addD(d, -1); continue; } if (entry(emp, d)) { n++; d = addD(d, -1); } else break; } return n; }
function lastFiled(emp) { const k = Object.keys(S.days).filter(d => S.days[d][emp]).sort(); return k[k.length - 1]; }
function range() { const d = S.date; if (S.period === 'day') return [d, d]; if (S.period === 'week') return [addD(d, -6), d]; const x = parse(d); return [ymd(new Date(x.getFullYear(), x.getMonth(), 1)), ymd(new Date(x.getFullYear(), x.getMonth() + 1, 0))]; }
function days(a, b) { const o = []; for (let d = a; d <= b; d = addD(d, 1)) o.push(d); return o; }
const people = () => active().filter(s => (S.dept === 'all' || (s.dept || '') === S.dept) && (S.person === 'all' || s.emp === S.person)).map(s => s.emp);
function matches(e) { if (!S.q) return true; const q = S.q.toLowerCase(); return [e.win, e.block, e.plan, ...(e.tasks || []).map(t => t.t + ' ' + t.c)].join(' ').toLowerCase().includes(q); }

/* ---------- routing ---------- */
function route() {
  if (!S.me) return;
  let v = (location.hash || '').slice(1);
  if (!['today', 'dashboard', 'people', 'account'].includes(v)) v = 'today';
  if (v === 'people' && !S.me.admin) v = 'dashboard';
  S.view = v;
  for (const x of ['today', 'dashboard', 'people', 'account']) $('#v-' + x).hidden = x !== v;
  for (const a of document.querySelectorAll('nav a')) a.classList.toggle('on', a.dataset.v === v);
  render();
}
addEventListener('hashchange', route);
function render() { if (!S.me) return; if (S.view === 'today') renderToday(); else if (S.view === 'dashboard') renderDash(); else if (S.view === 'people') renderPeople(); else renderAccount(); }
let rT; const soon = () => { clearTimeout(rT); rT = setTimeout(() => { if (S.view !== 'today' || !S.form) render(); }, 60); };

/* ---------- MY DAY ---------- */
const blankTask = () => ({ t: '', c: CATS[0], h: '', s: 'Done' });
function loadForm(d) {
  const e = myE(d); let draft = null;
  try { draft = JSON.parse(localStorage.getItem(`snbp-draft-${S.me.emp}-${d}`) || 'null'); } catch (_) {}
  S.form = e ? JSON.parse(JSON.stringify(e)) : (draft || { mode: 'Office', tasks: [blankTask()], win: '', block: '', plan: '', energy: 3 });
  S.form.date = d; if (!S.form.tasks?.length) S.form.tasks = [blankTask()];
}
function saveDraft() { try { localStorage.setItem(`snbp-draft-${S.me.emp}-${S.form.date}`, JSON.stringify(S.form)); } catch (_) {} }
function renderToday() {
  const b = $('#tdBody');
  if (!S.mineLoaded) { b.innerHTML = '<p class="mut" style="margin-top:20px">Opening your log…</p>'; return; }
  if (!S.form || S.form.date !== S.fDate) loadForm(S.fDate);
  const f = S.form, me = S.me, done = !!myE(f.date);
  $('#tdHead').textContent = f.date === TODAY ? (done ? 'Today is filed. Edit anytime.' : 'Close your day, ' + (me.name || '').split(' ')[0]) : 'Log for ' + fmt(f.date);
  $('#tdSub').textContent = [me.role, me.dept].filter(Boolean).join(' · ') || 'Every evening, write down what you worked on.';
  const total = f.tasks.reduce((a, t) => a + (+t.h || 0), 0), st = streak(me.emp);
  const strip = days(addD(TODAY, -13), TODAY).map(d => { const e = myE(d), h = e ? hrs(e) : 0; const c = !e ? '' : h >= 8 ? 'var(--t4)' : h >= 6 ? 'var(--t3)' : h >= 4 ? 'var(--t2)' : 'var(--t1)'; return `<b title="${fmt(d)}${e ? ' · ' + h + 'h' : ' · not filed'}" style="${c ? `background:${c};border-color:${c}` : ''}${d === f.date ? ';outline:2px solid var(--cla)' : ''}"></b>`; }).join('');
  const x = new Date(), ms = days(ymd(new Date(x.getFullYear(), x.getMonth(), 1)), TODAY).map(d => myE(d)).filter(Boolean);
  const mh = ms.reduce((s, e) => s + hrs(e), 0), md = ms.reduce((s, e) => s + (e.tasks || []).filter(t => t.s === 'Done').length, 0);
  b.innerHTML = `<div class="form"><div class="card">
  <div class="row3"><div><label for="tdDate">Date</label><input type="date" id="tdDate" max="${TODAY}" min="${addD(TODAY, -7)}" value="${f.date}"></div>
  <div style="grid-column:span 2"><label>Worked from</label><div class="chips" id="modes">${MODES.map(m => `<button type="button" aria-pressed="${f.mode === m}" data-m="${m}">${m}</button>`).join('')}</div></div></div>
  <h3 style="margin-top:22px">What did you work on?</h3>
  <div id="tasks">${f.tasks.map((t, i) => `<div class="task" data-i="${i}">
   <div class="tt"><label>Task</label><input data-k="t" maxlength="200" value="${esc(t.t)}" placeholder="e.g. Quotation for a client"></div>
   <div><label>Type</label><select data-k="c">${CATS.map(c => `<option${c === t.c ? ' selected' : ''}>${c}</option>`).join('')}</select></div>
   <div><label>Hours</label><input data-k="h" type="number" min="0" max="16" step="0.5" inputmode="decimal" value="${esc(t.h)}"></div>
   <div><label>Status</label><select data-k="s">${STAT.map(c => `<option${c === t.s ? ' selected' : ''}>${c}</option>`).join('')}</select></div>
   <button type="button" data-del="${i}" aria-label="Remove task" title="Remove task">✕</button></div>`).join('')}</div>
  <div class="save" style="margin-top:12px"><button type="button" id="addTask">+ Add task</button><span class="mut sm">Total <b id="tot">${total}</b> h</span></div>
  <div class="stack2" style="margin-top:22px">
   <div><label for="fWin">Today's win — one thing you're proud of</label><textarea id="fWin" rows="2" maxlength="600">${esc(f.win)}</textarea></div>
   <div><label for="fBlock">Blockers — where do you need help?</label><textarea id="fBlock" rows="2" maxlength="600">${esc(f.block)}</textarea></div>
   <div><label for="fPlan">Plan for tomorrow</label><textarea id="fPlan" rows="2" maxlength="600">${esc(f.plan)}</textarea></div>
   <div><label>Energy at day's end</label><div class="energy" id="energy">${[1, 2, 3, 4, 5].map(n => `<button type="button" aria-pressed="${f.energy === n}" data-e="${n}">${['Drained', 'Low', 'Steady', 'Good', 'Charged'][n - 1]}</button>`).join('')}</div></div>
  </div>
  <div class="save"><button class="pri" id="saveBtn">${done ? 'Update entry' : 'File my day'}</button><span class="sm" id="saveMsg">${done ? 'Filed ' + new Date(myE(f.date).at || Date.now()).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : 'Your draft is kept on this device until you file.'}</span></div>
 </div>
 <div class="stack2"><div class="card"><span class="mut sm">Filing streak</span><div class="big">${st}<span style="font-size:20px"> day${st === 1 ? '' : 's'}</span></div><p class="sm mut" style="margin:6px 0 0">Sundays don't break a streak.</p>
  <div class="strip" aria-label="Your last 14 days">${strip}</div><p class="sm mut" style="margin:6px 0 0">Your last 14 days, darker = more hours.</p></div>
  <div class="card"><span class="mut sm">This month</span><div class="big" style="font-size:40px">${+mh.toFixed(1)}<span style="font-size:18px"> h</span></div><p class="sm" style="margin:6px 0 0">${ms.length} days filed · ${md} tasks done</p></div></div></div>`;
}
$('#tdBody').addEventListener('input', e => {
  const f = S.form; if (!f) return; const r = e.target.closest('.task');
  if (r && e.target.dataset.k) { f.tasks[+r.dataset.i][e.target.dataset.k] = e.target.value; $('#tot').textContent = f.tasks.reduce((a, t) => a + (+t.h || 0), 0); }
  else if (e.target.id === 'fWin') f.win = e.target.value; else if (e.target.id === 'fBlock') f.block = e.target.value; else if (e.target.id === 'fPlan') f.plan = e.target.value;
  saveDraft();
});
$('#tdBody').addEventListener('change', e => { if (e.target.id === 'tdDate' && e.target.value) { S.fDate = e.target.value > TODAY ? TODAY : e.target.value; S.form = null; renderToday(); } });
$('#tdBody').addEventListener('click', async e => {
  const f = S.form, t = e.target.closest('button'); if (!t || !f) return;
  if (t.dataset.m) { f.mode = t.dataset.m; for (const x of $('#modes').children) x.setAttribute('aria-pressed', x === t); saveDraft(); }
  else if (t.dataset.e) { f.energy = +t.dataset.e; for (const x of $('#energy').children) x.setAttribute('aria-pressed', x === t); saveDraft(); }
  else if (t.id === 'addTask') { if (f.tasks.length >= 30) return; f.tasks.push(blankTask()); renderToday(); const ins = document.querySelectorAll('.task [data-k=t]'); ins[ins.length - 1]?.focus(); }
  else if (t.dataset.del != null) { f.tasks.splice(+t.dataset.del, 1); if (!f.tasks.length) f.tasks.push(blankTask()); renderToday(); saveDraft(); }
  else if (t.id === 'saveBtn') {
    const m = $('#saveMsg');
    const tasks = f.tasks.filter(x => String(x.t).trim()).map(x => ({ t: String(x.t).trim().slice(0, 200), c: x.c, h: Math.max(0, Math.min(16, +x.h || 0)), s: x.s }));
    if (!tasks.length) { m.textContent = 'Add at least one task first.'; return; }
    t.disabled = true; m.textContent = 'Filing…';
    const d = { emp: S.me.emp, uid: S.uid, date: f.date, mode: f.mode, tasks, win: String(f.win || '').trim().slice(0, 600), block: String(f.block || '').trim().slice(0, 600), plan: String(f.plan || '').trim().slice(0, 600), energy: +f.energy || 3, at: Date.now() };
    try {
      await setDoc(doc(db, 'days', f.date), { [S.me.emp]: d }, { merge: true });
      try { localStorage.removeItem(`snbp-draft-${S.me.emp}-${f.date}`); } catch (_) {}
      (S.days[f.date] || (S.days[f.date] = {}))[S.me.emp] = d; S.form = null; renderToday(); $('#saveMsg').textContent = 'Filed. Good work today.';
    } catch (x) { t.disabled = false; m.textContent = 'Could not save: ' + authMsg(x); }
  }
});

/* ---------- DASHBOARD ---------- */
function renderDash() {
  ensureWindow();
  const act = active();
  const depts = [...new Set(act.map(s => s.dept).filter(Boolean))].sort();
  const dsel = $('#fDept'), dopts = '<option value="all">All departments</option>' + depts.map(d => `<option value="${esc(d)}">${esc(d)}</option>`).join('');
  if (dsel.innerHTML !== dopts) dsel.innerHTML = dopts; if (S.dept !== 'all' && !depts.includes(S.dept)) S.dept = 'all'; dsel.value = S.dept;
  const sel = $('#fPerson'), opts = '<option value="all">Everyone</option>' + act.filter(s => S.dept === 'all' || s.dept === S.dept).map(s => `<option value="${esc(s.emp)}">${esc(s.name)}</option>`).join('');
  if (sel.innerHTML !== opts) sel.innerHTML = opts; if (![...sel.options].some(o => o.value === S.person)) S.person = 'all'; sel.value = S.person;
  $('#fDate').value = S.date; $('#fDate').max = TODAY;
  for (const b of $('#per').children) b.setAttribute('aria-pressed', b.dataset.p === S.period);
  const all = ['#kpis', '#rg', '#ppl', '#cats', '#stars', '#wins', '#blocks', '#feed'];
  if (!act.length) { $('#headline').textContent = 'No accounts yet.'; $('#missing').innerHTML = S.me.admin ? 'Open the <a href="#people">People</a> tab to add your team.' : ''; for (const x of all) $(x).innerHTML = ''; return; }
  const [a, z] = range(), ds = days(a, z).filter(d => d <= TODAY), ids = people();
  $('#rangeLbl').textContent = S.period === 'day' ? fmt(a, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : `${fmt(a)} – ${fmt(z)}`;
  const ents = []; for (const id of ids) for (const d of ds) { const e = entry(id, d); if (e && matches(e)) ents.push({ id, ...e }); }
  const H = ents.reduce((s, e) => s + hrs(e), 0), done = ents.reduce((s, e) => s + (e.tasks || []).filter(t => t.s === 'Done').length, 0), bl = ents.filter(hasBlock), en = ents.length ? ents.reduce((s, e) => s + (+e.energy || 0), 0) / ents.length : 0;
  const slots = ids.length * ds.filter(workday).length, miss = S.period === 'day' ? ids.filter(id => !entry(id, S.date)) : [];
  $('#headline').textContent = S.period === 'day'
    ? `${ids.length - miss.length} of ${ids.length} ${ids.length === 1 ? 'person' : 'people'} filed — ${+H.toFixed(1)} hours logged, ${bl.length} blocker${bl.length === 1 ? '' : 's'} raised.`
    : `${slots ? Math.round(ents.length / slots * 100) : 0}% of working days filed — ${+H.toFixed(1)} hours across ${ents.length} entries.`;
  $('#missing').innerHTML = miss.length ? `<b>Still to file:</b> ${miss.map(id => esc(nameOf(id))).join(', ')}` : (S.period === 'day' && ids.length ? '<b style="color:var(--teal)">Everyone has filed.</b>' : '');
  const K = [[`${ents.length}${S.period === 'day' ? ' / ' + ids.length : ''}`, 'Entries filed'], [+H.toFixed(1) + ' h', 'Hours logged'], [done, 'Tasks done'], [bl.length, 'Blockers raised'], [en ? en.toFixed(1) + ' / 5' : '—', 'Average energy']];
  $('#kpis').innerHTML = K.map(k => `<div><b>${esc(k[0])}</b><span>${k[1]}</span></div>`).join('');
  // rhythm grid
  const gd = days(addD(S.date, -27), S.date), rg = $('#rg'); rg.style.gridTemplateColumns = 'minmax(110px,160px) repeat(28,minmax(18px,1fr))';
  rg.innerHTML = '<span></span>' + gd.map(d => `<span class="dh${workday(d) ? '' : ' we'}">${parse(d).getDate()}</span>`).join('') + ids.map(id => `<span class="nm" title="${esc(nameOf(id))}">${esc(nameOf(id))}</span>` + gd.map(d => { const e = entry(id, d), h = e ? hrs(e) : 0, c = e ? (h >= 8 ? 'h4' : h >= 6 ? 'h3' : h >= 4 ? 'h2' : 'h1') : ''; return `<button class="${c}${e && hasBlock(e) ? ' bl' : ''}${d === S.date ? ' sel' : ''}${d > TODAY ? ' fut' : ''}" data-id="${esc(id)}" data-d="${d}" aria-label="${esc(nameOf(id))}, ${fmt(d)}: ${e ? h + ' hours' : 'not filed'}" title="${esc(nameOf(id))} · ${fmt(d)} · ${e ? h + 'h' : 'not filed'}"></button>`; }).join('')).join('');
  // person cards
  $('#cardsHead').textContent = S.period === 'day' ? (S.date === TODAY ? 'Who filed today' : 'Who filed on ' + fmt(S.date)) : 'Each person this period';
  const maxH = Math.max(8, ...ids.map(id => ds.reduce((s, d) => s + (entry(id, d) ? hrs(entry(id, d)) : 0), 0)));
  $('#ppl').innerHTML = ids.map(id => {
    const st = byEmp(id), es = ds.map(d => entry(id, d)).filter(Boolean), h = es.reduce((s, e) => s + hrs(e), 0), e = S.period === 'day' ? es[0] : null, sk = streak(id);
    return `<div class="pc${es.length ? '' : ' no'}"><div class="ph">${av(id)}<div><b>${esc(nameOf(id))}</b><span class="sm mut">${esc(st.role || '')}</span></div></div>
    ${es.length ? `<div class="bar"><i style="width:${Math.min(100, h / maxH * 100)}%"></i></div><div class="sm"><b>${+h.toFixed(1)} h</b> · ${es.reduce((s, x) => s + (x.tasks || []).length, 0)} tasks${S.period !== 'day' ? ` · ${es.length} days` : ''}</div>
    ${e ? `<div class="sm mut">${esc((e.tasks || []).map(t => t.t).slice(0, 2).join(' · '))}</div>` : ''}
    <div>${e ? `<span class="tag">${esc(e.mode)}</span> ` : ''}${es.some(hasBlock) ? '<span class="tag cl">Blocker</span> ' : ''}${sk >= 5 ? `<span class="tag tl">${sk}-day streak</span>` : ''}</div>`
      : `<div class="sm" style="color:var(--cla);font-weight:600">${S.period === 'day' ? 'Not filed yet' : 'Nothing filed'}</div>`}</div>`;
  }).join('');
  // categories
  const cat = {}; for (const e of ents) for (const t of e.tasks || []) cat[t.c] = (cat[t.c] || 0) + (+t.h || 0); const cm = Math.max(1, ...Object.values(cat));
  $('#cats').innerHTML = Object.keys(cat).length ? Object.entries(cat).sort((x, y) => y[1] - x[1]).map(([c, h]) => `<div class="r"><span>${esc(c)}</span><div class="bar"><i style="width:${h / cm * 100}%"></i></div><span>${+h.toFixed(1)} h</span></div>`).join('') : '<p class="mut sm">No hours in this period.</p>';
  // stars
  const by = {}; for (const e of ents) { const o = by[e.id] || (by[e.id] = { h: 0, d: 0 }); o.h += hrs(e); o.d += (e.tasks || []).filter(t => t.s === 'Done').length; }
  const top = k => Object.entries(by).sort((x, y) => y[1][k] - x[1][k])[0]; const th = top('h'), td = top('d'); const sk = ids.map(id => [id, streak(id)]).sort((x, y) => y[1] - x[1])[0];
  const star = (lbl, id, v) => id ? `<div class="ph">${av(id)}<div><span class="sm mut">${lbl}</span><b>${esc(nameOf(id))} · ${v}</b></div></div>` : '';
  $('#stars').innerHTML = (th ? star('Most hours', th[0], +th[1].h.toFixed(1) + ' h') + star('Most tasks done', td[0], td[1].d) : '<p class="mut sm">Stars appear once entries come in.</p>') + (sk && sk[1] ? star('Longest filing streak', sk[0], sk[1] + ' days') : '');
  // highlights & blockers
  const q = (e, txt, c) => `<blockquote class="${c}">${esc(txt)}<cite>${esc(nameOf(e.id))} · ${fmt(e.date)}</cite></blockquote>`;
  const W = ents.filter(e => e.win).sort((x, y) => y.date.localeCompare(x.date)).slice(0, 6); $('#wins').innerHTML = W.length ? W.map(e => q(e, e.win, '')).join('') : '<p class="mut sm">No wins written in this period.</p>';
  const B = bl.slice().sort((x, y) => y.date.localeCompare(x.date)).slice(0, 6); $('#blocks').innerHTML = B.length ? B.map(e => q(e, e.block || ('Blocked: ' + (e.tasks || []).filter(t => t.s === 'Blocked').map(t => t.t).join(', ')), 'b')).join('') : '<p class="mut sm">Nothing blocked. Clear road.</p>';
  // feed
  S.lastEnts = ents;
  const F = ents.slice().sort((x, y) => y.date.localeCompare(x.date) || nameOf(x.id).localeCompare(nameOf(y.id))); $('#feedHead').textContent = `Full entries (${F.length})`;
  $('#feed').innerHTML = F.length ? F.slice(0, 60).map(e => `<div class="ent"><div class="ph">${av(e.id)}<div><b>${esc(nameOf(e.id))}</b><span class="sm mut">${fmt(e.date)} · ${esc(e.mode)} · ${+hrs(e).toFixed(1)} h · energy ${esc(e.energy)}/5</span></div></div>
   <table class="stack"><thead><tr><th>Task</th><th>Type</th><th>Status</th><th style="text-align:right">Hours</th></tr></thead><tbody>${(e.tasks || []).map(t => `<tr><td>${esc(t.t)}</td><td>${esc(t.c)}</td><td>${t.s === 'Blocked' ? '<span class="tag cl">Blocked</span>' : t.s === 'Done' ? '<span class="tag tl">Done</span>' : '<span class="tag">In progress</span>'}</td><td class="n">${esc(t.h)}</td></tr>`).join('')}</tbody></table>
   <div class="meta"><div><b>Win</b>${esc(e.win || '—')}</div><div><b>Blockers</b>${esc(e.block || '—')}</div><div><b>Tomorrow</b>${esc(e.plan || '—')}</div></div></div>`).join('') + (F.length > 60 ? '<p class="mut sm">Showing the latest 60. Narrow by person or date to see more, or download the CSV.</p>' : '') : '<p class="mut">No entries match these filters.</p>';
}
$('#per').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { S.period = b.dataset.p; renderDash(); } });
$('#fDate').addEventListener('change', e => { if (e.target.value) { S.date = e.target.value > TODAY ? TODAY : e.target.value; renderDash(); } });
$('#fPerson').addEventListener('change', e => { S.person = e.target.value; renderDash(); });
$('#fDept').addEventListener('change', e => { S.dept = e.target.value; S.person = 'all'; renderDash(); });
$('#fQ').addEventListener('input', e => { S.q = e.target.value.trim(); renderDash(); });
$('#rg').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; S.date = b.dataset.d; S.person = b.dataset.id; S.period = 'day'; renderDash(); $('#feed').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
$('#printBtn').addEventListener('click', () => window.print());

const cq = v => { v = String(v ?? ''); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
$('#csvBtn').addEventListener('click', () => {
  const es = S.lastEnts.slice().sort((x, y) => x.date.localeCompare(y.date)); if (!es.length) return;
  const rows = [['Date', 'Name', 'Employee ID', 'Designation', 'Department', 'Worked from', 'Task', 'Type', 'Status', 'Hours', 'Energy (1-5)', 'Win', 'Blockers', 'Plan for tomorrow']];
  for (const e of es) { const st = byEmp(e.id); for (const t of e.tasks || []) rows.push([e.date, nameOf(e.id), showId(st), st.role, st.dept, e.mode, t.t, t.c, t.s, t.h, e.energy, e.win, e.block, e.plan]); }
  const [a, z] = range();
  const blob = new Blob(['﻿' + rows.map(r => r.map(cq).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = `SNBP-daily-log_${a}_to_${z}.csv`; document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(link.href), 5000);
});

/* ---------- PEOPLE (admin) ---------- */
// A second Firebase app signs up new users, so the admin stays signed in.
async function createLogin(emp, pw) {
  const tmp = initializeApp(CFG.firebase, 'creator-' + Date.now());
  try { const cred = await createUserWithEmailAndPassword(getAuth(tmp), toEmail(emp), pw); await signOut(getAuth(tmp)); return cred.user.uid; }
  finally { deleteApp(tmp).catch(() => {}); }
}
function credsBox(name, id, pw) {
  const url = new URL('app.html', location.href).href.replace(/[?#].*$/, '');
  const text = `Hi ${name}, your SNBP Daily Task login:\nSite: ${url}\nEmployee ID: ${id}\nPassword: ${pw}\nPlease change your password under "My account" after signing in.`;
  $('#creds').innerHTML = `<div class="creds"><b>Account ready. Give these to ${esc(name)}:</b><br>Site: <code>${esc(url)}</code><br>Employee ID: <code>${esc(id)}</code><br>Password: <code>${esc(pw)}</code><div class="save" style="margin-top:10px"><button type="button" id="copyCreds">Copy message</button><span class="sm" id="copyMsg"></span></div></div>`;
  $('#copyCreds').onclick = async () => { try { await navigator.clipboard.writeText(text); $('#copyMsg').textContent = 'Copied.'; } catch (_) { $('#copyMsg').textContent = 'Select and copy the details above.'; } };
}
$('#genPw').addEventListener('click', () => { $('#pPw').value = genPw(); });
$('#addForm').addEventListener('submit', async e => {
  e.preventDefault();
  const m = $('#pMsg'), btn = $('#pAdd'); m.textContent = ''; $('#creds').innerHTML = '';
  const rawId = $('#pId').value.trim(), emp = toEmp(rawId), name = $('#pName').value.trim(), pw = $('#pPw').value;
  if (!emp) { m.textContent = 'Enter an Employee ID.'; return; }
  if (S.staff.some(s => s.emp === emp && s.active)) { m.textContent = 'That Employee ID already has an active account.'; return; }
  btn.disabled = true; m.className = 'sm'; m.textContent = 'Opening account…';
  try {
    const uid = await createLogin(emp, pw);
    const rec = { name: name.slice(0, 80), emp, empId: rawId.slice(0, 60), role: $('#pRole').value.trim().slice(0, 80), dept: $('#pDept').value.trim().slice(0, 80), admin: $('#pAdmin').checked, active: true, createdAt: Date.now(), createdBy: S.uid };
    const bt = writeBatch(db); bt.set(doc(db, 'staff', uid), rec); bt.set(doc(db, 'roster', uid), pubOf(rec)); await bt.commit();
    credsBox(name, rawId, pw); e.target.reset(); $('#pPw').value = genPw(); m.textContent = '';
  } catch (x) {
    m.className = 'err'; m.textContent = x?.code === 'auth/email-already-in-use' ? 'That Employee ID already has a login. If it belonged to someone who left, use a new ID, or see "Reset a password" below.' : authMsg(x);
  }
  btn.disabled = false;
});
function renderPeople() {
  if (!S.me.admin) return;
  if (!$('#pPw').value) $('#pPw').value = genPw();
  $('#deptList').innerHTML = [...new Set(S.staff.map(s => s.dept).filter(Boolean))].map(d => `<option value="${esc(d)}">`).join('');
  const list = S.staff.filter(s => s.active || !S.staff.some(o => o.active && o.emp === s.emp)).sort((a, b) => (b.active - a.active) || (a.name || '').localeCompare(b.name || ''));
  $('#staffBody').innerHTML = list.length ? list.map(s => { const l = lastFiled(s.emp); const self = s.id === S.uid; return `<tr class="${s.active ? '' : 'off'}"><td><span class="ph">${av(s.emp)}<b>${esc(s.name)}</b></span></td><td>${esc(showId(s))}</td><td>${esc(s.role || '')}</td><td>${esc(s.dept || '')}</td><td>${s.admin ? '<span class="tag tl">Admin</span>' : 'Employee'}${s.active ? '' : ' <span class="tag cl">Closed</span>'}</td><td>${l ? fmt(l) : '—'}</td>
    <td><div class="acts">${s.active ? `<button data-act="edit" data-id="${esc(s.id)}">Edit</button>${self ? '' : `<button data-act="admin" data-id="${esc(s.id)}">${s.admin ? 'Remove admin' : 'Make admin'}</button>`}<button data-act="reset" data-id="${esc(s.id)}">Reset password</button>${self ? '' : `<button data-act="close" data-id="${esc(s.id)}">Close account</button>`}` : `<button data-act="open" data-id="${esc(s.id)}">Reactivate</button>`}</div></td></tr>`; }).join('') : '<tr><td colspan="7" class="mut">No accounts yet.</td></tr>';
}
$('#staffBody').addEventListener('click', async e => {
  const b = e.target.closest('[data-act]'); if (!b) return; const s = S.staff.find(x => x.id === b.dataset.id); if (!s) return;
  const act = b.dataset.act;
  if ((act === 'close' || act === 'admin') && b.dataset.ok !== '1') { const was = b.textContent; b.dataset.ok = '1'; b.textContent = 'Tap again to confirm'; setTimeout(() => { b.dataset.ok = ''; b.textContent = was; }, 4000); return; }
  if (act === 'reset') return showReset(s);
  if (act === 'edit') return showEdit(s);
  b.disabled = true;
  try {
    if (act === 'admin') await updateDoc(doc(db, 'staff', s.id), { admin: !s.admin });
    if (act === 'close' || act === 'open') { const b2 = writeBatch(db); b2.update(doc(db, 'staff', s.id), act === 'close' ? { active: false, closedAt: Date.now() } : { active: true }); b2.set(doc(db, 'roster', s.id), { ...pubOf(s), active: act === 'open' }); await b2.commit(); }
  } catch (x) { b.disabled = false; b.textContent = authMsg(x); }
});
function showEdit(s) {
  const box = $('#resetBox');
  box.innerHTML = `<form class="card" id="editForm" style="margin-top:22px"><h3>Edit ${esc(s.name)}</h3>
   <div class="add2"><div><label for="eName">Full name</label><input id="eName" required maxlength="80" value="${esc(s.name)}"></div>
   <div><label for="eRole">Designation</label><input id="eRole" maxlength="80" value="${esc(s.role || '')}"></div>
   <div><label for="eDept">Department</label><input id="eDept" maxlength="80" list="deptList" value="${esc(s.dept || '')}"></div>
   <div><label>Employee ID</label><input value="${esc(showId(s))}" disabled><span class="sm mut">The login ID can't change. To use a new ID, close this account and open a new one.</span></div></div>
   <div class="save"><button class="pri">Save changes</button><button type="button" id="eCancel">Cancel</button><span class="sm" id="eMsg"></span></div></form>`;
  box.scrollIntoView({ behavior: 'smooth', block: 'start' }); $('#eName').focus();
  $('#eCancel').onclick = () => { box.innerHTML = ''; };
  $('#editForm').onsubmit = async e => {
    e.preventDefault(); const m = $('#eMsg'); m.textContent = 'Saving…';
    const upd = { name: $('#eName').value.trim().slice(0, 80), role: $('#eRole').value.trim().slice(0, 80), dept: $('#eDept').value.trim().slice(0, 80) };
    if (!upd.name) { m.textContent = 'Name is required.'; return; }
    try { const b = writeBatch(db); b.update(doc(db, 'staff', s.id), upd); b.set(doc(db, 'roster', s.id), pubOf({ ...s, ...upd })); await b.commit(); box.innerHTML = ''; }
    catch (x) { m.textContent = authMsg(x); }
  };
}
function showReset(s) {
  const box = $('#resetBox'), isMail = s.emp.includes('@');
  box.innerHTML = `<div class="card" style="margin-top:22px"><h3>Reset password for ${esc(s.name)}</h3>${isMail
    ? `<p class="mut">This login is an email address, so Firebase can email ${esc(s.emp)} a reset link.</p><div class="save"><button class="pri" id="rsMail">Send reset email</button><span class="sm" id="rsMsg"></span></div>`
    : `<p class="mut" style="max-width:70ch">Firebase's free plan doesn't let one person set another person's password from a website, so this takes two steps. Their past entries are kept.</p>
     <ol style="padding-left:20px"><li>Open the Firebase console → <b>Authentication</b> → <b>Users</b>, find <code>${esc(toEmail(s.emp))}</code>, and choose <b>Delete account</b> from its ⋮ menu.</li>
     <li>Come back here, set a new password, and press <b>Recreate login</b>.</li></ol>
     <div class="save"><input id="rsPw" style="max-width:220px" minlength="8" value="${esc(genPw())}"><button class="pri" id="rsGo">Recreate login</button><span class="sm" id="rsMsg"></span></div>`}</div>`;
  box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  if (isMail) $('#rsMail').onclick = async () => { try { await sendPasswordResetEmail(auth, s.emp); $('#rsMsg').textContent = 'Reset email sent.'; } catch (x) { $('#rsMsg').textContent = authMsg(x); } };
  else $('#rsGo').onclick = async () => {
    const pw = $('#rsPw').value, m = $('#rsMsg'); if (pw.length < 8) { m.textContent = 'Use at least 8 characters.'; return; }
    m.textContent = 'Working…';
    try {
      const uid = await createLogin(s.emp, pw);
      const { id, ...rest } = s;
      const b = writeBatch(db);
      b.set(doc(db, 'staff', uid), { ...rest, active: true, createdAt: Date.now(), createdBy: S.uid, replaces: id });
      b.update(doc(db, 'staff', id), { active: false, replacedBy: uid });
      b.set(doc(db, 'roster', uid), pubOf({ ...rest, active: true }));
      b.set(doc(db, 'roster', id), pubOf({ ...rest, active: false }));
      await b.commit();
      box.innerHTML = ''; credsBox(s.name, showId(s), pw); $('#creds').scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch (x) { m.textContent = x?.code === 'auth/email-already-in-use' ? 'The old login still exists. Delete it in the Firebase console first (step 1).' : authMsg(x); }
  };
}

/* ---------- MY ACCOUNT ---------- */
function renderAccount() {
  $('#acInfo').textContent = `${S.me.name} · Employee ID ${showId(S.me)}${S.me.dept ? ' · ' + S.me.dept : ''}`;
}
$('#pwForm').addEventListener('submit', async e => {
  e.preventDefault(); const m = $('#pwMsg'); m.textContent = 'Changing…';
  try {
    const u = auth.currentUser;
    await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, $('#pwOld').value));
    await updatePassword(u, $('#pwNew').value);
    e.target.reset(); m.textContent = 'Password changed.';
  } catch (x) { m.textContent = x?.code === 'auth/invalid-credential' ? 'Current password is wrong.' : authMsg(x); }
});
