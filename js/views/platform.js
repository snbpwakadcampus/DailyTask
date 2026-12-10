// All colleges — the main admin's console: open colleges, see their pulse, jump into any of them.
import { collection, doc, getDoc, updateDoc, writeBatch, getCountFromServer, query, where } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { db, S, esc, slug, toEmp, genPw, createLogin, toast, errMsg, today, baseUrl, av } from '../core.js';
import { createCollegeDocs } from '../main.js';

const stats = {}; let open = false, creds = '';
async function loadStats(cid) {
  if (stats[cid]) return; stats[cid] = { staff: '…', filed: '…', students: '…' };
  try {
    // Counting queries cost one read per 1,000 documents, so this stays cheap on the free plan.
    const [r, td, st] = await Promise.all([getCountFromServer(query(collection(db, 'colleges', cid, 'roster'), where('active', '==', true))), getDoc(doc(db, 'colleges', cid, 'days', today())).catch(() => null), getCountFromServer(collection(db, 'colleges', cid, 'students')).catch(() => null)]);
    stats[cid] = { staff: r.data().count, filed: td && td.exists() ? Object.keys(td.data()).length : 0, students: st ? st.data().count : '—' };
  } catch (_) { stats[cid] = { staff: '—', filed: '—', students: '—' }; }
  window.__erpRender && window.__erpRender();
}
export default {
  keep: () => !!document.querySelector('#cgForm[data-dirty]'),
  render(el) {
    if (!S.isSuper) { el.innerHTML = '<p>Only the main admin can see this.</p>'; return; }
    S.colleges.forEach(c => loadStats(c.id));
    const tot = k => S.colleges.reduce((a, c) => a + (+((stats[c.id] || {})[k]) || 0), 0);
    el.innerHTML = `<section class="hero dark"><div><p class="kick">Main admin</p><h1>All colleges</h1><p>${S.colleges.length} colleges · ${tot('staff')} staff · ${tot('students')} students</p></div>
      <button class="pri big" data-new="1">+ Open a new college</button></section>
    ${open ? form() : ''}${creds ? `<div class="card" style="margin-top:16px">${creds}<button type="button" data-done="1" style="margin-top:10px">Done</button></div>` : ''}
    <div class="colleges">${S.colleges.map(c => { const s = stats[c.id] || {}; return `<article class="college card${c.active === false ? ' off' : ''}">
      <div class="ctop"><span class="cmark" style="--h:${[...c.id].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 360}">${esc((c.short || c.name || '?').split(/\s+/).map(w => w[0]).join('').slice(0, 3).toUpperCase())}</span>
        <div><h3>${esc(c.name)}</h3><p class="sm mut">${esc([c.type, c.city].filter(Boolean).join(' · '))} · code <b>${esc(c.id)}</b></p></div></div>
      <div class="cstats"><div><b>${s.staff ?? '…'}</b><span>staff</span></div><div><b>${s.students ?? '…'}</b><span>students</span></div><div><b>${s.filed ?? '…'}</b><span>filed today</span></div></div>
      <div class="row"><button class="pri" data-open="${esc(c.id)}">Open college →</button><button data-copy="${esc(c.id)}" title="Copy this college's login link">Copy login link</button><button data-toggle="${esc(c.id)}">${c.active === false ? 'Reactivate' : 'Pause'}</button></div></article>`; }).join('') || '<p class="card mut">No colleges yet. Open the first one.</p>'}</div>`;
  }
};
function form() {
  return `<form id="cgForm" class="card" style="margin-top:16px"><div class="row" style="justify-content:space-between"><h2>Open a new college</h2><button type="button" data-new="0">Close</button></div>
   <p class="sm mut">The college gets its own private space. Its admin receives an email with their login and one-time password, and can then add their own staff and students.</p>
   <fieldset><legend>College</legend><div class="fgrid">
    <div><label for="cgName">Full name *</label><input id="cgName" required maxlength="100" placeholder="e.g. SNBP College of Commerce"></div>
    <div><label for="cgShort">Short name *</label><input id="cgShort" required maxlength="30" placeholder="e.g. SNBP Commerce"></div>
    <div><label for="cgCode">College code (in links) *</label><input id="cgCode" required maxlength="40" placeholder="e.g. snbp-commerce"></div>
    <div><label for="cgType">Type</label><select id="cgType"><option>College</option><option>Institute</option><option>School</option><option>University</option></select></div>
    <div><label for="cgCity">City</label><input id="cgCity" maxlength="40" placeholder="e.g. Pune"></div></div></fieldset>
   <fieldset><legend>College admin</legend><div class="fgrid">
    <div><label for="caName">Admin name *</label><input id="caName" required maxlength="80"></div>
    <div><label for="caEmail">Admin email *</label><input id="caEmail" type="email" required maxlength="120"></div>
    <div><label for="caId">Admin Employee ID *</label><input id="caId" required maxlength="40" value="ADMIN01"></div>
    <div><label for="caPw">One-time password</label><input id="caPw" value="${genPw()}" minlength="8" required></div></div></fieldset>
   <div class="save"><button class="pri">Create college and email the admin</button><span class="sm" id="cgMsg"></span></div></form>`;
}
const rr = () => window.__erpRender && window.__erpRender();
document.addEventListener('input', e => {
  const f = e.target.closest('#cgForm'); if (!f) return; f.dataset.dirty = '1';
  if (e.target.id === 'cgShort' || e.target.id === 'cgName') { const code = document.getElementById('cgCode'); if (!code.dataset.touched) code.value = slug(document.getElementById('cgShort').value || document.getElementById('cgName').value); }
  if (e.target.id === 'cgCode') e.target.dataset.touched = '1';
});
document.addEventListener('click', async e => {
  if (S.view !== 'platform') return; const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.new !== undefined) { open = b.dataset.new === '1'; creds = ''; rr(); return; }
  if (b.dataset.done) { creds = ''; rr(); return; }
  if (b.dataset.open) { window.__erpOpenCollege(b.dataset.open); return; }
  if (b.dataset.copy) { const url = baseUrl() + '?c=' + encodeURIComponent(b.dataset.copy); try { await navigator.clipboard.writeText(url); toast('Copied: ' + url); } catch (_) { toast(url); } return; }
  if (b.dataset.toggle) { const c = S.colleges.find(x => x.id === b.dataset.toggle); try { await updateDoc(doc(db, 'colleges', c.id), { active: c.active === false }); toast(c.active === false ? 'College reactivated.' : 'College paused: it disappears from the login list.'); } catch (x) { toast(errMsg(x), true); } }
});
document.addEventListener('submit', async e => {
  if (e.target.id !== 'cgForm') return; e.preventDefault();
  const vals = Object.fromEntries(['cgName', 'cgShort', 'cgCode', 'cgType', 'cgCity', 'caName', 'caEmail', 'caId', 'caPw'].map(id => [id, document.getElementById(id).value.trim()]));
  const g = id => vals[id], m = document.getElementById('cgMsg'), btn = e.target.querySelector('.pri');
  const cid = slug(g('cgCode')), empId = g('caId'), emp = toEmp(empId), email = g('caEmail').toLowerCase(), pw = g('caPw');
  if (!cid) { m.textContent = 'Enter a college code.'; return; }
  if (S.colleges.some(c => c.id === cid)) { m.textContent = 'That college code is already used.'; return; }
  if (!emp || emp.includes('@')) { m.textContent = 'Employee ID: letters and numbers only.'; return; }
  btn.disabled = true; m.textContent = 'Creating…';
  try {
    const uid = await createLogin(email, pw);
    await createCollegeDocs({ cid, name: g('cgName'), short: g('cgShort'), city: g('cgCity'), type: g('cgType') }, { uid, name: g('caName'), emp, empId, email, role: 'College admin', dept: 'Administration', mustChange: true });
    const url = baseUrl() + '?c=' + encodeURIComponent(cid);
    const b = writeBatch(db); b.set(doc(collection(db, 'outbox')), { kind: 'welcome', toUid: uid, cid, data: { tempPw: pw, loginUrl: url, empId, email, name: g('caName'), college: g('cgName'), role: 'College admin' }, at: Date.now() }); await b.commit();
    const text = `Hi ${g('caName')},\n\nYour college "${g('cgName')}" is now set up on the ERP. You are its admin.\nLogin: ${url}\nEmployee ID: ${empId}  (or use ${email})\nOne-time password: ${pw}\n\nAt first login you'll set your own password. Then add your staff under People & accounts.`;
    creds = `<div class="creds"><b>${esc(g('cgName'))} is ready.</b> A welcome email is on its way to ${esc(email)}. You can also send this yourself:<pre>${esc(text)}</pre><button type="button" id="copyCg">Copy message</button></div>`;
    open = false; delete e.target.dataset.dirty; rr();
    setTimeout(() => { const c = document.getElementById('copyCg'); if (c) c.onclick = async () => { try { await navigator.clipboard.writeText(text); toast('Copied.'); } catch (_) { toast('Select the text and copy it.', true); } }; }, 50);
  } catch (x) { m.textContent = x?.code === 'auth/email-already-in-use' ? 'That email already has a login. Use a different email for this college admin.' : errMsg(x); btn.disabled = false; }
});
