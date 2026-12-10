// People & accounts — managers open, edit, promote and close accounts. New staff get a welcome email with a one-time password.
import { doc, writeBatch, collection, getDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { sendPasswordResetEmail } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { C, D, loginKey, db, auth, S, esc, LEVELS, lvlOf, lvlName, lvlShort, isManager, setting, av, showId, toEmp, genPw, createLogin, toast, errMsg, fmt, appUrl, DOMAIN, pseudoEmail, realEmail } from '../core.js';
import { pubOf } from '../data.js';

let panel = '', credsHtml = '', F = { q: '', show: 'active' };
const authEmailOf = s => s.authEmail || (realEmail(s) && !s.legacy ? s.email : pseudoEmail(s.emp));
const isLegacy = s => authEmailOf(s).endsWith('@' + DOMAIN);
const lastFiled = emp => Object.keys(S.days).filter(d => S.days[d][emp]).sort().pop();
const levelOpts = (sel) => LEVELS.filter(l => lvlOf(S.me) === 'admin' || l.k !== 'admin').map(l => `<option value="${l.k}"${l.k === sel ? ' selected' : ''}>${l.n}</option>`).join('');
const deptOpts = (sel) => { const ds = [...new Set([...(setting('departments') || []), ...S.staff.map(s => s.dept).filter(Boolean)])].sort(); return `<option value="">Choose…</option>` + ds.map(d => `<option${d === sel ? ' selected' : ''}>${esc(d)}</option>`).join(''); };

export default {
  keep: () => !!document.querySelector('#view form[data-dirty]'),
  render(el) {
    if (!isManager(S.me)) { el.innerHTML = '<p>Only admins can manage accounts.</p>'; return; }
    const all = S.staff.filter(s => F.show === 'all' ? true : s.active).filter(s => !F.q || [s.name, showId(s), s.email, s.dept, s.role].join(' ').toLowerCase().includes(F.q.toLowerCase()))
      .sort((a, b) => (b.active - a.active) || LEVELS.findIndex(l => l.k === lvlOf(a)) - LEVELS.findIndex(l => l.k === lvlOf(b)) || (a.name || '').localeCompare(b.name || ''));
    const counts = LEVELS.map(l => [l, S.staff.filter(s => s.active && lvlOf(s) === l.k).length]);
    el.innerHTML = `<div class="vhead"><div><h1>People & accounts</h1><p class="mut">${S.staff.filter(s => s.active).length} active accounts · ${counts.filter(c => c[1]).map(([l, n]) => `${n} ${l.short}`).join(' · ')}</p></div>
      <div class="row"><button class="pri" data-panel="add">+ New staff account</button></div></div>
    <div id="panel">${panel === 'add' ? addForm() : panel === 'creds' ? `<div class="card" style="margin-bottom:20px">${credsHtml}<button type="button" data-panel="" style="margin-top:10px">Done</button></div>` : panel.startsWith('edit:') ? editForm(S.staff.find(s => s.id === panel.slice(5))) : ''}</div>
    <div class="ctl card"><div><label for="pQ">Search</label><input id="pQ" type="search" value="${esc(F.q)}" placeholder="Name, ID, email, department…"></div>
      <div><label for="pShow">Show</label><select id="pShow"><option value="active"${F.show === 'active' ? ' selected' : ''}>Active accounts</option><option value="all"${F.show === 'all' ? ' selected' : ''}>Including closed</option></select></div></div>
    <div class="scroll"><table class="staff stack"><thead><tr><th>Name</th><th>ID</th><th>Level</th><th>Designation · Dept</th><th>Profile</th><th>Last filed</th><th></th></tr></thead><tbody>
    ${all.map(s => { const self = s.id === S.uid, l = lastFiled(s.emp), protectedAdmin = lvlOf(s) === 'admin' && lvlOf(S.me) !== 'admin';
      return `<tr class="${s.active ? '' : 'off'}"><td><span class="ph">${av(s.emp, s.name)}<span><b>${esc(s.name)}</b><span class="sm mut" style="display:block">${esc(realEmail(s) || 'no email yet')}</span></span></span></td>
      <td>${esc(showId(s))}</td><td><span class="tag ${['admin', 'subadmin'].includes(lvlOf(s)) ? 'tl' : lvlOf(s) === 'principal' || lvlOf(s) === 'hod' ? 'wip' : ''}">${esc(lvlShort(s))}</span>${s.mustChange ? ' <span class="tag" title="Has not changed the one-time password yet">New</span>' : ''}${s.active ? '' : ' <span class="tag cl">Closed</span>'}</td>
      <td>${esc(s.role || '')}<span class="sm mut" style="display:block">${esc(s.dept || '')}</span></td><td>${s.profilePct ? s.profilePct + '%' : '—'}</td><td>${l ? fmt(l) : '—'}</td>
      <td><div class="acts">${protectedAdmin ? '<span class="sm mut">Admin</span>' : s.active ? `<button data-edit="${s.id}">Edit</button><button data-reset="${s.id}">${isLegacy(s) ? 'Move to email login' : 'Send password link'}</button>${self ? '' : `<button data-close="${s.id}">Close</button>`}` : `<button data-open="${s.id}">Reactivate</button>`}</div></td></tr>`; }).join('')}
    </tbody></table></div>`;
  }
};
function addForm() {
  return `<form id="addForm" class="card" style="margin-bottom:20px"><div class="row" style="justify-content:space-between"><h2>New staff account</h2><button type="button" data-panel="">Close</button></div>
   <p class="sm mut">They get a welcome email with a one-time password, must set their own password at first login, then fill in their profile.</p>
   <div class="fgrid"><div><label for="aName">Full name *</label><input id="aName" required maxlength="80"></div>
   <div><label for="aId">Employee ID *</label><input id="aId" required maxlength="40" placeholder="e.g. SNBPEMP03"></div>
   <div><label for="aEmail">Email *</label><input id="aEmail" type="email" required maxlength="120" placeholder="name@example.com"></div>
   <div><label for="aLevel">Level *</label><select id="aLevel">${levelOpts('faculty')}</select></div>
   <div><label for="aRole">Designation</label><input id="aRole" maxlength="80" placeholder="e.g. Assistant Professor"></div>
   <div><label for="aDept">Department *</label><select id="aDept" required>${deptOpts('')}</select></div>
   <div><label for="aPw">One-time password</label><div class="row"><input id="aPw" value="${genPw()}" minlength="8" maxlength="40" required style="flex:1"><button type="button" id="aGen">New</button></div></div></div>
   <div class="save"><button class="pri">Create account and send welcome email</button><span class="sm" id="aMsg"></span></div><div id="creds">${credsHtml}</div></form>`;
}
function editForm(s) {
  if (!s) return '';
  return `<form id="editForm" class="card" data-id="${s.id}" style="margin-bottom:20px"><div class="row" style="justify-content:space-between"><h2>Edit ${esc(s.name)}</h2><button type="button" data-panel="">Close</button></div>
   <div class="fgrid"><div><label for="eName">Full name</label><input id="eName" required maxlength="80" value="${esc(s.name)}"></div>
   <div><label for="eLevel">Level</label><select id="eLevel"${s.id === S.uid ? ' disabled' : ''}>${levelOpts(lvlOf(s))}</select></div>
   <div><label for="eRole">Designation</label><input id="eRole" maxlength="80" value="${esc(s.role || '')}"></div>
   <div><label for="eDept">Department</label><select id="eDept">${deptOpts(s.dept || '')}</select></div>
   <div><label>Employee ID</label><input value="${esc(showId(s))}" disabled></div>
   <div><label for="eEmail">${isLegacy(s) ? 'Email (for reminders, and they can log in with it)' : 'Login email'}</label><input id="eEmail" type="email" maxlength="120" value="${esc(realEmail(s))}"${isLegacy(s) ? '' : ' disabled'}></div></div>
   ${isLegacy(s) ? '' : '<p class="sm mut">The login email and Employee ID can\'t be changed here. To change them, close this account and open a new one.</p>'}
   <div class="save"><button class="pri">Save changes</button><span class="sm" id="eMsg"></span></div></form>`;
}
function credsBox(name, id, email, pw) {
  const text = `Hi ${name},\n\nYour ${setting('orgName')} ERP account is ready.\nLogin: ${appUrl()}\nEmployee ID: ${id}  (or use ${email})\nOne-time password: ${pw}\n\nYou'll be asked to set your own password and complete your profile when you first log in.`;
  return `<div class="creds"><b>Account created.</b> A welcome email is on its way to ${esc(email)}. You can also send this yourself:<pre>${esc(text)}</pre><button type="button" id="copyCreds">Copy message</button></div>`;
}

const rr = () => window.__erpRender && window.__erpRender();
document.addEventListener('input', e => { const f = e.target.closest('#view form'); if (f && S.view === 'people' && f.id) f.dataset.dirty = '1'; if (e.target.id === 'pQ') { F.q = e.target.value.trim(); clearTimeout(rr.t); rr.t = setTimeout(() => { rr(); const i = document.getElementById('pQ'); i && (i.focus(), i.setSelectionRange(i.value.length, i.value.length)); }, 250); } });
document.addEventListener('change', e => { if (e.target.id === 'pShow') { F.show = e.target.value; rr(); } });
document.addEventListener('click', async e => {
  if (S.view !== 'people' || !e.target.closest('#view')) return;
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.panel !== undefined) { panel = b.dataset.panel; credsHtml = ''; rr(); return; }
  if (b.id === 'aGen') { document.getElementById('aPw').value = genPw(); return; }
  if (b.id === 'copyCreds') { try { await navigator.clipboard.writeText(b.closest('.creds').querySelector('pre').textContent); toast('Copied.'); } catch (_) { toast('Select the text and copy it.', true); } return; }
  const id = b.dataset.edit || b.dataset.reset || b.dataset.close || b.dataset.open; if (!id) return;
  const s = S.staff.find(x => x.id === id); if (!s) return;
  if (b.dataset.edit) { panel = 'edit:' + id; rr(); window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
  if ((b.dataset.close || b.dataset.reset) && b.dataset.ok !== '1') { const t = b.textContent; b.dataset.ok = '1'; b.textContent = 'Tap again to confirm'; setTimeout(() => { b.dataset.ok = ''; b.textContent = t; }, 4000); return; }
  b.disabled = true;
  try {
    if (b.dataset.close || b.dataset.open) {
      const on = !!b.dataset.open, bt = writeBatch(db);
      bt.update(D('staff', id), on ? { active: true } : { active: false, closedAt: Date.now() });
      bt.set(D('roster', id), pubOf({ ...s, active: on })); await bt.commit(); toast(on ? 'Account reactivated.' : 'Account closed. Their history is kept.');
    } else if (!isLegacy(s)) {
      await sendPasswordResetEmail(auth, authEmailOf(s)); toast('Password link emailed to ' + authEmailOf(s));
    } else await moveToEmail(s);
  } catch (x) { toast(errMsg(x), true); b.disabled = false; }
});
// Older accounts signed in with "ID@snbp.staff". This gives them a real email login, keeping their history.
async function moveToEmail(s) {
  const email = realEmail(s);
  if (!email) { panel = 'edit:' + s.id; rr(); toast('Add their email first, save, then press "Move to email login" again.', true); return; }
  const pw = genPw(), uid = await createLogin(email, pw);
  const { id, ...rest } = s, rec = { ...rest, email, authEmail: email, legacy: false, mustChange: true, active: true, replaces: id, createdAt: Date.now(), createdBy: S.uid };
  const bt = writeBatch(db);
  bt.set(D('staff', uid), rec); bt.update(D('staff', id), { active: false, replacedBy: uid });
  bt.set(D('roster', uid), pubOf(rec)); bt.set(D('roster', id), pubOf({ ...s, active: false }));
  bt.set(doc(db, 'logins', loginKey(S.cid, s.emp)), { email, uid, cid: S.cid }); bt.set(doc(db, 'logins', email), { email, uid, cid: S.cid }); bt.set(doc(db, 'users', uid), { cid: S.cid });
  try { const p = await getDoc(D('profiles', id)); if (p.exists()) bt.set(D('profiles', uid), p.data()); } catch (_) {}
  bt.set(doc(collection(db, 'outbox')), { kind: 'welcome', toUid: uid, cid: S.cid, data: { tempPw: pw, loginUrl: appUrl(), empId: showId(s), email, name: s.name, college: setting('orgName') }, at: Date.now() });
  await bt.commit();
  credsHtml = credsBox(s.name, showId(s), email, pw); panel = 'creds'; rr(); window.scrollTo({ top: 0, behavior: 'smooth' });
}
document.addEventListener('submit', async e => {
  if (S.view !== 'people') return;
  if (e.target.id === 'addForm') {
    e.preventDefault(); const g = x => document.getElementById(x), m = g('aMsg');
    const name = g('aName').value.trim(), empId = g('aId').value.trim(), emp = toEmp(empId), email = g('aEmail').value.trim().toLowerCase(), pw = g('aPw').value;
    if (!emp || emp.includes('@')) { m.textContent = 'Employee ID: letters and numbers only.'; return; }
    if (S.staff.some(s => s.active && s.emp === emp)) { m.textContent = 'That Employee ID is already in use.'; return; }
    if (S.staff.some(s => s.active && (s.email || '').toLowerCase() === email)) { m.textContent = 'That email is already in use.'; return; }
    m.textContent = 'Creating…'; const btn = e.target.querySelector('.pri'); btn.disabled = true;
    try {
      const uid = await createLogin(email, pw);
      const rec = { name: name.slice(0, 80), emp, empId: empId.slice(0, 40), email, authEmail: email, level: g('aLevel').value, role: g('aRole').value.trim().slice(0, 80), dept: g('aDept').value, active: true, mustChange: true, createdAt: Date.now(), createdBy: S.uid };
      const bt = writeBatch(db);
      bt.set(D('staff', uid), rec); bt.set(D('roster', uid), pubOf(rec));
      bt.set(doc(db, 'logins', loginKey(S.cid, emp)), { email, uid, cid: S.cid }); bt.set(doc(db, 'logins', email), { email, uid, cid: S.cid }); bt.set(doc(db, 'users', uid), { cid: S.cid });
      bt.set(doc(collection(db, 'outbox')), { kind: 'welcome', toUid: uid, cid: S.cid, data: { tempPw: pw, loginUrl: appUrl(), empId: rec.empId, email, name: rec.name, college: setting('orgName') }, at: Date.now() });
      await bt.commit();
      credsHtml = credsBox(rec.name, rec.empId, email, pw); e.target.reset(); delete e.target.dataset.dirty; m.textContent = ''; panel = 'creds'; rr(); window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (x) { m.textContent = x?.code === 'auth/email-already-in-use' ? 'That email already has a login. Use a different email, or reactivate their old account.' : errMsg(x); }
    btn.disabled = false;
  }
  if (e.target.id === 'editForm') {
    e.preventDefault(); const g = x => document.getElementById(x), id = e.target.dataset.id, s = S.staff.find(x => x.id === id), m = g('eMsg');
    const upd = { name: g('eName').value.trim().slice(0, 80), role: g('eRole').value.trim().slice(0, 80), dept: g('eDept').value };
    if (id !== S.uid) upd.level = g('eLevel').value;
    const newEmail = isLegacy(s) ? g('eEmail').value.trim().toLowerCase() : '';
    if (newEmail) { upd.email = newEmail; upd.legacy = true; }
    try {
      const bt = writeBatch(db); bt.update(D('staff', id), upd); bt.set(D('roster', id), pubOf({ ...s, ...upd }));
      if (newEmail) bt.set(doc(db, 'logins', newEmail), { email: pseudoEmail(s.emp), uid: id, cid: S.cid });
      await bt.commit(); panel = ''; delete e.target.dataset.dirty; toast('Saved.'); rr();
    } catch (x) { m.textContent = errMsg(x); }
  }
});
