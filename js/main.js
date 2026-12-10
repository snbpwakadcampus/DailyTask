// SNBP ERP — boot, sign-in (per college), first-login steps, main-admin platform, navigation.
import { signInWithEmailAndPassword, signOut, onAuthStateChanged, createUserWithEmailAndPassword, updatePassword, reauthenticateWithCredential, EmailAuthProvider, sendPasswordResetEmail } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { doc, getDoc, getDocs, collection, onSnapshot, writeBatch, setDoc, updateDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, CFG, configured, auth, db, S, $, esc, toEmp, pseudoEmail, realEmail, loginKey, slug, errMsg, toast, bus, setting, lvlName, lvlOf, isManager, isApprover, isHod, isTeacher, isLead, missingRequired, REQUIRED, profilePct, today, entry, av, DEFAULT_SETTINGS, virtual } from './core.js';
import { startData, pubOf } from './data.js';
import { fieldsHtml, readFields } from './views/profile.js';
import home from './views/home.js';
import daily, { bindRerender } from './views/daily.js';
import team from './views/team.js';
import profile from './views/profile.js';
import leave from './views/leave.js';
import notices from './views/notices.js';
import directory from './views/directory.js';
import people from './views/people.js';
import settings from './views/settings.js';
import platform from './views/platform.js';
import students from './views/students.js';
import classes from './views/classes.js';
import attendance from './views/attendance.js';
import marks from './views/marks.js';
import reports from './views/reports.js';
import appraisal from './views/appraisal.js';

const VIEWS = { home, daily, team, leave, notices, directory, profile, people, settings, platform, students, classes, attendance, marks, reports, appraisal };
// [key, label, icon, who]
const NAV = [
  ['Workspace'], ['home', 'Home', '⌂'], ['daily', 'Daily activity', '✎', 'self'], ['team', 'Team activity', '▦'], ['leave', 'Leave', '◷', 'self'], ['notices', 'Notices', '✉'], ['directory', 'Directory', '☰'],
  ['Academics'], ['students', 'Students', '◎'], ['classes', 'Classes & subjects', '▤'], ['attendance', 'Attendance', '✓', 'teacher'], ['marks', 'Marks & exams', '✚', 'teacher'], ['reports', 'Reports', '❏'],
  ['People'], ['appraisal', 'Performance appraisal', '★'], ['profile', 'My profile', '◉', 'self'],
  ['Administration'], ['people', 'People & accounts', '⚙', 'manager'], ['settings', 'College settings', '⚑', 'manager'],
  ['Platform'], ['platform', 'All colleges', '◈', 'super']
];
const allowed = (who) => !who || (who === 'self' && !virtual()) || (who === 'teacher' && isTeacher(S.me)) || (who === 'manager' && isManager(S.me)) || (who === 'super' && S.isSuper);
const SOON = ['Recruitment', 'Admissions', 'Timetable', 'Fees', 'Library', 'Payroll'];

/* ---------- gates ---------- */
const GATES = ['config', 'setup', 'login', 'closed', 'upgrade', 'password', 'wizard'];
function gate(id) { for (const g of GATES) $('#g-' + g).hidden = g !== id; $('#shell').hidden = !!id; }
const brandName = () => (S.college && (S.college.short || S.college.name)) || (S.cid ? setting('orgName') : 'SNBP');
function brand() { for (const el of document.querySelectorAll('.orgName')) el.textContent = brandName(); document.title = `${brandName()} ERP`; }

const unsubUser = [], unsubCollege = [];
const off = arr => { for (const f of arr.splice(0)) { try { f(); } catch (_) {} } };

if (!configured) gate('config');
else onAuthStateChanged(auth, onUser);

/* ---------- login page: college picker ---------- */
async function loadCollegesPublic() {
  try {
    const sn = await getDocs(collection(db, 'colleges'));
    const list = sn.docs.map(d => ({ id: d.id, ...d.data() })).filter(c => c.active !== false).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    const want = new URLSearchParams(location.search).get('c') || localStorage.getItem('snbp-cid') || '';
    const sel = $('#liCollege');
    sel.innerHTML = list.map(c => `<option value="${esc(c.id)}"${c.id === want ? ' selected' : ''}>${esc(c.name)}</option>`).join('');
    $('#liCollegeWrap').hidden = list.length === 0;
    const pick = () => { const c = list.find(x => x.id === sel.value); $('#liTitle').textContent = c ? c.name : 'Sign in'; };
    sel.onchange = pick; pick();
  } catch (_) { $('#liCollegeWrap').hidden = true; }
}

let started = false, profileLoaded = false;
async function onUser(u) {
  off(unsubUser); off(unsubCollege); off(S.unsub);
  Object.assign(S, { me: null, profile: null, staff: [], days: {}, leaves: [], notices: [], classes: [], mineLoaded: false, isSuper: false, cid: null, college: null, settings: null });
  profileLoaded = false; started = false;
  if (!u) {
    let platformDone = false, setupDone = false;
    try { platformDone = (await getDoc(doc(db, 'meta', 'platform'))).exists(); setupDone = (await getDoc(doc(db, 'meta', 'setup'))).exists(); } catch (_) { platformDone = true; }
    if (!platformDone && !setupDone) { gate('setup'); return; }
    gate('login'); loadCollegesPublic(); return;
  }
  S.uid = u.uid;
  let sup = false, usr = null;
  try { sup = (await getDoc(doc(db, 'supers', u.uid))).exists(); } catch (_) {}
  try { const s = await getDoc(doc(db, 'users', u.uid)); usr = s.exists() ? s.data() : null; } catch (_) {}
  if (!sup && !usr) {
    // An account from the original single-college version?
    let legacy = null; try { const s = await getDoc(doc(db, 'staff', u.uid)); legacy = s.exists() ? s.data() : null; } catch (_) {}
    let platformDone = true; try { platformDone = (await getDoc(doc(db, 'meta', 'platform'))).exists(); } catch (_) {}
    if (legacy && !platformDone && (legacy.level === 'admin' || legacy.admin)) { gate('upgrade'); $('#upName').value = 'SNBP Wakad Campus'; $('#upShort').value = 'SNBP Wakad'; $('#upCode').value = 'snbp-wakad'; return; }
    gate('closed'); $('#closedWho').textContent = u.email || '';
    $('#closedWhy').textContent = legacy && !platformDone ? 'Your college is moving to the new ERP. Please try again after your admin has signed in once.' : 'This login has no active account. Ask your college admin to open or reactivate it.';
    return;
  }
  S.isSuper = sup;
  if (sup) unsubUser.push(onSnapshot(collection(db, 'colleges'), sn => { S.colleges = sn.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (a.name || '').localeCompare(b.name || '')); shellIfOpen(); bus.render(); }, () => {}));
  let cid = usr && usr.cid;
  if (sup) cid = localStorage.getItem('snbp-cid') || cid || null;
  if (sup && cid) { try { if (!(await getDoc(doc(db, 'colleges', cid))).exists()) cid = null; } catch (_) { cid = null; } }
  if (!cid) { S.me = { id: u.uid, name: 'Main admin', level: 'admin', emp: '', active: true, virtual: true }; S.mineLoaded = true; gate(null); S.view = 'platform'; brand(); shell(); render(true); return; }
  enterCollege(cid);
}

export function enterCollege(cid) {
  off(unsubCollege); off(S.unsub);
  Object.assign(S, { cid, college: null, settings: null, me: null, profile: null, staff: [], days: {}, leaves: [], notices: [], classes: [], mineLoaded: false });
  profileLoaded = false; started = false;
  try { localStorage.setItem('snbp-cid', cid); } catch (_) {}
  unsubCollege.push(onSnapshot(doc(db, 'colleges', cid), sn => { S.college = sn.exists() ? { id: sn.id, ...sn.data() } : null; brand(); shellIfOpen(); }, () => {}));
  unsubCollege.push(onSnapshot(D('settings', 'main'), sn => { S.settings = { ...DEFAULT_SETTINGS, orgName: S.college?.short || DEFAULT_SETTINGS.orgName, ...(sn.exists() ? sn.data() : {}) }; brand(); bus.render(); }, () => { S.settings = { ...DEFAULT_SETTINGS }; }));
  unsubCollege.push(onSnapshot(D('staff', S.uid), sn => {
    let me = sn.exists() ? { id: sn.id, ...sn.data() } : null;
    if (!me && S.isSuper) me = { id: S.uid, name: 'Main admin', level: 'admin', emp: '', active: true, virtual: true };
    if (!me || !me.active) { S.me = null; gate('closed'); $('#closedWho').textContent = auth.currentUser?.email || ''; $('#closedWhy').textContent = 'This login has no active account in this college.'; return; }
    S.me = me; if (me.virtual) { S.profile = {}; profileLoaded = true; } decide();
  }, () => gate('closed')));
  unsubCollege.push(onSnapshot(D('profiles', S.uid), sn => { S.profile = sn.exists() ? sn.data() : {}; profileLoaded = true; decide(); }, () => { S.profile = S.profile || {}; profileLoaded = true; decide(); }));
}

function decide() {
  if (!S.me || !profileLoaded) return;
  if (!virtual()) {
    if (S.me.mustChange) { gate('password'); $('#pwCurWrap').hidden = !!S.lastPw; return; }
    if (missingRequired(S.profile).length) { showWizard(); return; }
  }
  gate(null);
  if (!started) { started = true; startData(); }
  if (S.view === 'platform' && !S.isSuper) S.view = 'home';
  shell(); route();
}

/* ---------- brand-new install: first main admin and first college ---------- */
$('#setupForm').addEventListener('submit', async e => {
  e.preventDefault();
  const err = $('#suErr'), btn = e.target.querySelector('button'); err.textContent = '';
  const g = id => $(id).value.trim();
  const empId = g('#suId'), emp = toEmp(empId), email = g('#suEmail').toLowerCase(), name = g('#suName'), cname = g('#suCollege'), cid = slug(g('#suCode') || cname);
  if (!emp || emp.includes('@')) { err.textContent = 'Employee ID: letters and numbers only.'; return; }
  if (!cid) { err.textContent = 'Enter a college code.'; return; }
  btn.disabled = true;
  try {
    const cred = await createUserWithEmailAndPassword(auth, email, $('#suPw').value), uid = cred.user.uid;
    S.uid = uid;
    const b1 = writeBatch(db); b1.set(doc(db, 'supers', uid), { at: Date.now(), name }); b1.set(doc(db, 'meta', 'platform'), { at: Date.now(), by: uid }); await b1.commit();
    await createCollegeDocs({ cid, name: cname, short: g('#suShort') || cname, city: g('#suCity') }, { uid, name, emp, empId, email, role: 'Administrator', dept: 'Administration' });
    location.reload();
  } catch (x) { err.textContent = errMsg(x); btn.disabled = false; }
});
export async function createCollegeDocs(c, admin) {
  const b = writeBatch(db), at = Date.now();
  b.set(doc(db, 'colleges', c.cid), { name: c.name, short: c.short || c.name, city: c.city || '', type: c.type || 'College', active: true, createdAt: at, createdBy: S.uid || (admin && admin.uid) || '' });
  b.set(doc(db, 'colleges', c.cid, 'settings', 'main'), { ...DEFAULT_SETTINGS, orgName: c.short || c.name, appUrl: '' });
  if (admin) {
    const rec = { name: admin.name, emp: admin.emp, empId: admin.empId, email: admin.email, authEmail: admin.email, level: 'admin', role: admin.role || 'College admin', dept: admin.dept || 'Administration', active: true, mustChange: !!admin.mustChange, createdAt: at };
    b.set(doc(db, 'colleges', c.cid, 'staff', admin.uid), rec);
    b.set(doc(db, 'colleges', c.cid, 'roster', admin.uid), pubOf(rec));
    b.set(doc(db, 'users', admin.uid), { cid: c.cid });
    b.set(doc(db, 'logins', loginKey(c.cid, admin.emp)), { email: admin.email, uid: admin.uid, cid: c.cid });
    b.set(doc(db, 'logins', admin.email), { email: admin.email, uid: admin.uid, cid: c.cid });
  }
  await b.commit();
}

/* ---------- one-time move of the original single-college data into the first college ---------- */
$('#upForm').addEventListener('submit', async e => {
  e.preventDefault();
  const m = $('#upMsg'), btn = e.target.querySelector('button'); btn.disabled = true;
  const cid = slug($('#upCode').value), name = $('#upName').value.trim(), short = $('#upShort').value.trim() || name;
  const step = t => { m.textContent = t; };
  try {
    step('Making you the main admin…');
    const b1 = writeBatch(db); b1.set(doc(db, 'supers', S.uid), { at: Date.now() }); b1.set(doc(db, 'meta', 'platform'), { at: Date.now(), by: S.uid }); await b1.commit();
    S.isSuper = true;
    step('Creating ' + name + '…');
    await createCollegeDocs({ cid, name, short, city: $('#upCity').value.trim() }, null);
    const read = async col => (await getDocs(collection(db, col))).docs.map(d => ({ id: d.id, data: d.data() }));
    const ops = [], put = (path, data) => ops.push([path, data]);
    const old = {}; for (const col of ['staff', 'profiles', 'roster', 'days', 'leaves', 'notices']) { step('Reading ' + col + '…'); try { old[col] = await read(col); } catch (_) { old[col] = []; } }
    let st = null; try { const s = await getDoc(doc(db, 'settings', 'main')); st = s.exists() ? s.data() : null; } catch (_) {}
    if (st) put(['colleges', cid, 'settings', 'main'], { ...DEFAULT_SETTINGS, ...st, orgName: short, appUrl: '' });
    for (const s of old.staff) {
      const d = { ...s.data, level: s.data.level || (s.data.admin ? 'admin' : 'faculty') }; delete d.admin;
      put(['colleges', cid, 'staff', s.id], d); put(['users', s.id], { cid });
      const authEmail = d.authEmail || pseudoEmail(d.emp);
      if (d.emp) put(['logins', loginKey(cid, d.emp)], { email: authEmail, uid: s.id, cid });
      if (realEmail(d)) put(['logins', d.email.toLowerCase()], { email: authEmail, uid: s.id, cid });
      put(['colleges', cid, 'roster', s.id], pubOf(d));
    }
    for (const col of ['profiles', 'days', 'leaves', 'notices']) for (const x of old[col]) put(['colleges', cid, col, x.id], x.data);
    step(`Saving ${ops.length} records…`);
    for (let i = 0; i < ops.length; i += 400) { const b = writeBatch(db); for (const [p, d] of ops.slice(i, i + 400)) b.set(doc(db, ...p), d); await b.commit(); }
    localStorage.setItem('snbp-cid', cid);
    step('Done! Opening your ERP…'); setTimeout(() => location.reload(), 800);
  } catch (x) { m.textContent = errMsg(x); btn.disabled = false; }
});

/* ---------- sign in ---------- */
async function loginEmail(id) {
  const key = toEmp(id), cid = $('#liCollege').value;
  const look = async k => { try { const s = await getDoc(doc(db, 'logins', k)); return s.exists() && s.data().email ? s.data().email : null; } catch (_) { return null; } };
  if (key.includes('@')) return (await look(key)) || key;
  return (cid && await look(loginKey(cid, key))) || (await look(key)) || pseudoEmail(key);
}
$('#loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  const err = $('#liErr'), btn = e.target.querySelector('button'); err.textContent = ''; btn.disabled = true;
  const pw = $('#liPw').value;
  try { if ($('#liCollege').value) localStorage.setItem('snbp-cid', $('#liCollege').value); await signInWithEmailAndPassword(auth, await loginEmail($('#liId').value), pw); S.lastPw = pw; $('#liPw').value = ''; }
  catch (x) { err.textContent = errMsg(x); }
  btn.disabled = false;
});
$('#forgot').addEventListener('click', async () => {
  const id = $('#liId').value.trim(), err = $('#liErr');
  if (!id) { err.textContent = 'Type your email or Employee ID first, then press "Forgot password".'; return; }
  const email = await loginEmail(id);
  if (email.endsWith('@' + (CFG.loginDomain || 'snbp.staff'))) { err.textContent = 'This login has no email on file. Ask your admin to reset your password.'; return; }
  try { await sendPasswordResetEmail(auth, email); err.textContent = ''; toast('Password reset link sent to ' + email.replace(/(.{2}).*(@.*)/, '$1…$2')); }
  catch (x) { err.textContent = errMsg(x); }
});

/* ---------- first login: password, then profile ---------- */
$('#pwFirst').addEventListener('submit', async e => {
  e.preventDefault();
  const m = $('#pfErr'), n1 = $('#pfNew').value, n2 = $('#pfNew2').value; m.textContent = '';
  if (n1.length < 8) { m.textContent = 'Use at least 8 characters.'; return; }
  if (n1 !== n2) { m.textContent = 'The two passwords do not match.'; return; }
  const cur = S.lastPw || $('#pfCur').value;
  if (n1 === cur) { m.textContent = 'Choose a password different from the one-time password.'; return; }
  try {
    const u = auth.currentUser;
    await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, cur));
    await updatePassword(u, n1); await updateDoc(D('staff', S.uid), { mustChange: false });
    S.lastPw = n1; toast('Password changed.');
  } catch (x) { m.textContent = x?.code === 'auth/invalid-credential' ? 'The one-time password is wrong.' : errMsg(x); }
});
function showWizard() {
  gate('wizard');
  $('#wzHello').textContent = `Welcome, ${(S.me.name || '').split(' ')[0]}`;
  if (!$('#wzFields').dataset.ready) { $('#wzFields').innerHTML = fieldsHtml(REQUIRED, S.profile || {}); $('#wzFields').dataset.ready = '1'; }
}
$('#wzForm').addEventListener('submit', async e => {
  e.preventDefault();
  const m = $('#wzErr'), data = { ...(S.profile || {}), ...readFields($('#wzFields'), REQUIRED) }, miss = missingRequired(data);
  if (miss.length) { m.textContent = 'Please fill: ' + miss.map(f => f[1]).join(', '); return; }
  try {
    await setDoc(D('profiles', S.uid), { ...data, updatedAt: Date.now() }, { merge: true });
    await updateDoc(D('staff', S.uid), { profilePct: profilePct(data), phone: data.phone || '', profileAt: Date.now() });
    toast('Profile saved. Welcome aboard!');
  } catch (x) { m.textContent = errMsg(x); }
});
for (const b of document.querySelectorAll('.outBtn')) b.addEventListener('click', () => signOut(auth));

/* ---------- shell ---------- */
function shellIfOpen() { if (!$('#shell').hidden) shell(); }
function shell() {
  const me = S.me; if (!me) return;
  brand();
  $('#meName').textContent = me.name; $('#meRole').textContent = (me.virtual ? 'Main admin' : lvlName(me)) + (me.dept ? ' · ' + me.dept : '');
  $('#meAv').innerHTML = av(me.emp || me.id, me.name, 40);
  const sw = $('#collegeSw');
  sw.hidden = !S.isSuper;
  if (S.isSuper) sw.innerHTML = `<option value="">◈ All colleges</option>` + S.colleges.map(c => `<option value="${esc(c.id)}"${c.id === S.cid ? ' selected' : ''}>${esc(c.short || c.name)}</option>`).join('');
  const pend = S.leaves.filter(l => l.uid !== S.uid && ((isManager(me) && l.status.startsWith('pending')) || (lvlOf(me) === 'principal' && ['pending_hod', 'pending_principal'].includes(l.status)) || (isHod(me) && l.status === 'pending_hod' && l.dept === me.dept))).length;
  const notFiled = S.cid && !virtual() && !entry(me.emp, today());
  let html = '', section = '', buf = [];
  const flush = () => { if (buf.length) html += (section ? `<span class="navsec">${section}</span>` : '') + buf.join(''); buf = []; };
  for (const n of NAV) {
    if (n.length === 1) { flush(); section = n[0]; continue; }
    const [k, t, i, who] = n;
    if (!allowed(who)) continue;
    if (!S.cid && k !== 'platform') continue;
    const badge = k === 'leave' && pend ? `<b class="nb">${pend}</b>` : k === 'daily' && notFiled ? '<b class="nb dot" title="Today not filed"></b>' : '';
    buf.push(`<a href="#${k}" data-v="${k}" class="${S.view === k ? 'on' : ''}"><i aria-hidden="true">${i}</i><span>${t}</span>${badge}</a>`);
  }
  flush();
  $('#nav').innerHTML = html;
  $('#soon').innerHTML = SOON.map(s => `<li>${esc(s)}</li>`).join('');
  $('#boardLink').href = './' + (S.cid ? '?c=' + encodeURIComponent(S.cid) : '');
}
$('#collegeSw').addEventListener('change', e => { const v = e.target.value; if (!v) { try { localStorage.removeItem('snbp-cid'); } catch (_) {} location.hash = '#platform'; location.reload(); return; } openCollege(v); });
export function openCollege(cid) { location.hash = '#home'; S.view = 'home'; enterCollege(cid); }
function route() {
  if (!S.me) return;
  let v = (location.hash || '').slice(1);
  if (!VIEWS[v]) v = S.cid ? 'home' : 'platform';
  const n = NAV.find(x => x[0] === v);
  if ((n && !allowed(n[3])) || (!S.cid && v !== 'platform')) v = S.cid ? 'home' : 'platform';
  if (S.view !== v) { S.view = v; window.scrollTo(0, 0); }
  shell(); render(true);
}
addEventListener('hashchange', route);

// Re-draw the open module when data changes — but never while someone is typing in it.
let pending = false;
function render(force) {
  if (!S.me || $('#shell').hidden) return;
  const v = VIEWS[S.view], el = $('#view');
  const typing = el.contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
  if (!force && (typing || (v.keep && v.keep()))) { pending = true; return; }
  pending = false; shell(); v.render(el);
}
bus.render = () => render(false);
window.__erpRender = () => render(true);
window.__erpOpenCollege = openCollege;
bindRerender(() => render(true));
$('#view').addEventListener('focusout', () => setTimeout(() => { if (pending) render(false); }, 150));

/* ---------- evening clock ---------- */
function tick() {
  const n = new Date(), m = n.getHours() * 60 + n.getMinutes(), close = (+setting('closeHour') || 21) * 60;
  const h12 = h => `${(h % 12) || 12} ${h < 12 ? 'AM' : 'PM'}`;
  $('#clk').textContent = m < 17 * 60 ? `Daily log opens at 5 PM · closes ${h12(close / 60)}` : m < close ? `Daily log closes at ${h12(close / 60)} · ${Math.floor((close - m) / 60)}h ${(close - m) % 60}m left` : 'Daily log closed · late entries welcome';
}
tick(); setInterval(tick, 30000);
