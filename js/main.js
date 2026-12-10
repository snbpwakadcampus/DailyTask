// SNBP ERP — boot, sign-in, first-login steps, navigation.
import { signInWithEmailAndPassword, signOut, onAuthStateChanged, createUserWithEmailAndPassword, updatePassword, reauthenticateWithCredential, EmailAuthProvider, sendPasswordResetEmail } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { doc, getDoc, onSnapshot, writeBatch, setDoc, updateDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { CFG, configured, auth, db, S, $, esc, toEmp, pseudoEmail, errMsg, toast, bus, setting, lvlName, isManager, isApprover, isHod, canApprove, missingRequired, REQUIRED, profilePct, today, entry, av, DEFAULT_SETTINGS } from './core.js';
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

const VIEWS = { home, daily, team, leave, notices, directory, profile, people, settings };
const NAV = [
  ['home', 'Home', '⌂'], ['daily', 'Daily activity', '✎'], ['team', 'Team activity', '▦'], ['leave', 'Leave', '◷'],
  ['notices', 'Notices', '✉'], ['directory', 'Directory', '☰'], ['profile', 'My profile', '◉'],
  ['people', 'People & accounts', '⚙', 'manager'], ['settings', 'Institute settings', '⚑', 'manager']
];
const SOON = ['Recruitment', 'Students & admissions', 'Attendance', 'Timetable', 'Fees', 'Examinations', 'Library', 'Payroll'];

/* ---------- gates ---------- */
const GATES = ['config', 'setup', 'login', 'closed', 'password', 'wizard'];
function gate(id) { for (const g of GATES) $('#g-' + g).hidden = g !== id; $('#shell').hidden = !!id; }
document.title = `${setting('orgName')} ERP`;

if (!configured) gate('config');
else {
  onSnapshot(doc(db, 'settings', 'main'), sn => { S.settings = sn.exists() ? { ...DEFAULT_SETTINGS, ...sn.data() } : { ...DEFAULT_SETTINGS }; brand(); bus.render(); }, () => { S.settings = { ...DEFAULT_SETTINGS }; });
  onAuthStateChanged(auth, onUser);
}
function brand() { for (const el of document.querySelectorAll('.orgName')) el.textContent = setting('orgName'); document.title = `${setting('orgName')} ERP`; }

let profileLoaded = false;
async function onUser(u) {
  for (const f of S.unsub) { try { f(); } catch (_) {} }
  S.unsub = []; S.me = null; S.profile = null; S.staff = []; S.days = {}; S.leaves = []; S.notices = []; S.mineLoaded = false; profileLoaded = false; started = false;
  if (!u) {
    let done = true; try { done = (await getDoc(doc(db, 'meta', 'setup'))).exists(); } catch (_) {}
    gate(done ? 'login' : 'setup'); return;
  }
  S.uid = u.uid;
  S.unsub.push(onSnapshot(doc(db, 'staff', u.uid), sn => {
    const me = sn.exists() ? { id: sn.id, ...sn.data() } : null;
    if (!me || !me.active) { S.me = null; gate('closed'); $('#closedWho').textContent = u.email || ''; return; }
    S.me = me; decide();
  }, () => gate('closed')));
  S.unsub.push(onSnapshot(doc(db, 'profiles', u.uid), sn => { S.profile = sn.exists() ? sn.data() : {}; profileLoaded = true; decide(); }, () => { S.profile = {}; profileLoaded = true; decide(); }));
}

let started = false;
function decide() {
  if (!S.me || !profileLoaded) return;
  if (S.me.mustChange) { gate('password'); $('#pwCurWrap').hidden = !!S.lastPw; return; }
  if (missingRequired(S.profile).length) { showWizard(); return; }
  gate(null);
  if (!started) { started = true; startData(); }
  shell(); route();
}

/* ---------- first admin ---------- */
$('#setupForm').addEventListener('submit', async e => {
  e.preventDefault();
  const err = $('#suErr'), btn = e.target.querySelector('button'); err.textContent = '';
  const empId = $('#suId').value.trim(), emp = toEmp(empId), email = $('#suEmail').value.trim().toLowerCase(), name = $('#suName').value.trim();
  if (!emp || emp.includes('@')) { err.textContent = 'Enter an Employee ID (letters and numbers).'; return; }
  btn.disabled = true;
  try {
    const cred = await createUserWithEmailAndPassword(auth, email, $('#suPw').value);
    const uid = cred.user.uid;
    const rec = { name: name.slice(0, 80), emp, empId: empId.slice(0, 40), email, level: 'admin', role: $('#suRole').value.trim().slice(0, 80) || 'Administrator', dept: $('#suDept').value.trim().slice(0, 80) || 'Administration', active: true, mustChange: false, createdAt: Date.now() };
    const b = writeBatch(db);
    b.set(doc(db, 'staff', uid), rec);
    b.set(doc(db, 'roster', uid), pubOf(rec));
    b.set(doc(db, 'logins', emp), { email, uid });
    b.set(doc(db, 'logins', email), { email, uid });
    b.set(doc(db, 'meta', 'setup'), { at: Date.now(), by: uid });
    await b.commit();
    await setDoc(doc(db, 'settings', 'main'), { ...DEFAULT_SETTINGS, appUrl: new URL('app.html', location.href).href.replace(/[?#].*$/, '') }, { merge: true }).catch(() => {});
  } catch (x) { err.textContent = errMsg(x); btn.disabled = false; }
});

/* ---------- sign in (email or Employee ID) ---------- */
async function loginEmail(id) {
  const key = toEmp(id);
  try { const s = await getDoc(doc(db, 'logins', key)); if (s.exists() && s.data().email) return s.data().email; } catch (_) {}
  return key.includes('@') ? key : pseudoEmail(key);
}
$('#loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  const err = $('#liErr'), btn = e.target.querySelector('button'); err.textContent = ''; btn.disabled = true;
  const pw = $('#liPw').value;
  try { await signInWithEmailAndPassword(auth, await loginEmail($('#liId').value), pw); S.lastPw = pw; $('#liPw').value = ''; }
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

/* ---------- first login: new password ---------- */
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
    await updatePassword(u, n1);
    await updateDoc(doc(db, 'staff', S.uid), { mustChange: false });
    S.lastPw = n1; toast('Password changed.');
  } catch (x) { m.textContent = x?.code === 'auth/invalid-credential' ? 'The one-time password is wrong.' : errMsg(x); }
});

/* ---------- first login: profile ---------- */
function showWizard() {
  gate('wizard');
  $('#wzHello').textContent = `Welcome, ${(S.me.name || '').split(' ')[0]}`;
  const need = REQUIRED, p = S.profile || {};
  if (!$('#wzFields').dataset.ready) { $('#wzFields').innerHTML = fieldsHtml(need, p); $('#wzFields').dataset.ready = '1'; }
}
$('#wzForm').addEventListener('submit', async e => {
  e.preventDefault();
  const m = $('#wzErr'), data = { ...(S.profile || {}), ...readFields($('#wzFields'), REQUIRED) };
  const miss = missingRequired(data);
  if (miss.length) { m.textContent = 'Please fill: ' + miss.map(f => f[1]).join(', '); return; }
  try {
    await setDoc(doc(db, 'profiles', S.uid), { ...data, updatedAt: Date.now() }, { merge: true });
    await updateDoc(doc(db, 'staff', S.uid), { profilePct: profilePct(data), phone: data.phone || '', profileAt: Date.now() });
    toast('Profile saved. Welcome aboard!');
  } catch (x) { m.textContent = errMsg(x); }
});
for (const b of document.querySelectorAll('.outBtn')) b.addEventListener('click', () => signOut(auth));

/* ---------- shell ---------- */
function shell() {
  const me = S.me;
  $('#meName').textContent = me.name; $('#meRole').textContent = lvlName(me) + (me.dept ? ' · ' + me.dept : '');
  $('#meAv').innerHTML = av(me.emp, me.name, 40);
  const pend = S.leaves.filter(l => (isApprover(me) && ['pending_principal', 'pending_admin'].includes(l.status) && (l.status !== 'pending_admin' || isManager(me))) || (isHod(me) && l.status === 'pending_hod' && l.dept === me.dept && l.uid !== S.uid)).length;
  const notFiled = !entry(me.emp, today());
  $('#nav').innerHTML = NAV.filter(n => n[3] !== 'manager' || isManager(me)).map(([k, t, i]) => {
    const badge = k === 'leave' && pend ? `<b class="nb">${pend}</b>` : k === 'daily' && notFiled ? '<b class="nb dot" title="Today not filed"></b>' : '';
    return `<a href="#${k}" data-v="${k}" class="${S.view === k ? 'on' : ''}"><i aria-hidden="true">${i}</i><span>${t}</span>${badge}</a>`;
  }).join('');
  $('#soon').innerHTML = SOON.map(s => `<li>${esc(s)}</li>`).join('');
}
function route() {
  if (!S.me) return;
  let v = (location.hash || '').slice(1);
  if (!VIEWS[v]) v = 'home';
  if ((v === 'people' || v === 'settings') && !isManager(S.me)) v = 'home';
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
bindRerender(() => render(true));
$('#view').addEventListener('focusout', () => setTimeout(() => { if (pending) render(false); }, 150));

/* ---------- evening clock ---------- */
function tick() {
  const n = new Date(), m = n.getHours() * 60 + n.getMinutes(), close = (+setting('closeHour') || 21) * 60;
  const h12 = h => `${(h % 12) || 12} ${h < 12 ? 'AM' : 'PM'}`;
  $('#clk').textContent = m < 17 * 60 ? `Daily log opens at 5 PM · closes ${h12(close / 60)}` : m < close ? `Daily log closes at ${h12(close / 60)} · ${Math.floor((close - m) / 60)}h ${(close - m) % 60}m left` : 'Daily log closed · late entries welcome';
}
tick(); setInterval(tick, 30000);
