// Institute settings — name, departments, leave types, holidays, timings.
import { doc, setDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { db, S, esc, setting, isManager, toast, errMsg, appUrl } from '../core.js';

let dirty = false;
export default {
  keep: () => dirty,
  render(el) {
    if (!isManager(S.me)) { el.innerHTML = '<p>Only admins can change settings.</p>'; return; }
    const lt = setting('leaveTypes') || [];
    el.innerHTML = `<div class="vhead"><div><h1>Institute settings</h1><p class="mut">These apply to everyone. Changes save instantly for all users.</p></div></div>
    <form id="setForm" class="card">
      <fieldset><legend>Institute</legend><div class="fgrid">
        <div><label for="sOrg">Institute short name</label><input id="sOrg" maxlength="40" value="${esc(setting('orgName'))}"></div>
        <div class="wide"><label for="sUrl">ERP login link (used in emails)</label><input id="sUrl" type="url" value="${esc(setting('appUrl') || appUrl())}"></div></div></fieldset>
      <fieldset><legend>Departments</legend><label for="sDepts">One per line</label><textarea id="sDepts" rows="6">${esc((setting('departments') || []).join('\n'))}</textarea></fieldset>
      <fieldset><legend>Leave types and yearly quota</legend><p class="sm mut">Quota 0 means unlimited / not tracked (e.g. On duty).</p>
        <div id="ltRows">${lt.map((t, i) => row(t, i)).join('')}</div><button type="button" id="ltAdd">+ Add leave type</button></fieldset>
      <fieldset><legend>Daily activity and reminders</legend><div class="fgrid">
        <div><label for="sClose">Daily log closes at (hour, 24h)</label><input id="sClose" type="number" min="12" max="23" value="${+setting('closeHour')}"></div>
        <div><label for="sRem">Email reminder at (hour, 24h)</label><input id="sRem" type="number" min="12" max="23" value="${+setting('reminderHour')}"></div></div>
        <p class="sm mut">At the reminder hour, everyone who hasn't filed today gets an email listing their missing days and missing profile details. Sundays and holidays are skipped.</p></fieldset>
      <fieldset><legend>Holidays</legend><label for="sHol">One date per line (YYYY-MM-DD). These don't count as missing days or leave days.</label><textarea id="sHol" rows="5" placeholder="2026-12-25">${esc((setting('holidays') || []).join('\n'))}</textarea></fieldset>
      <div class="save sticky"><button class="pri">Save settings</button><span class="sm" id="sMsg"></span></div>
    </form>`;
  }
};
const row = (t, i) => `<div class="ltrow" data-i="${i}"><input data-k="code" value="${esc(t.code)}" maxlength="6" placeholder="Code" aria-label="Code"><input data-k="name" value="${esc(t.name)}" maxlength="40" placeholder="Name" aria-label="Name"><input data-k="quota" type="number" min="0" max="365" value="${+t.quota || 0}" aria-label="Days per year"><button type="button" class="x" data-rm="${i}" aria-label="Remove">✕</button></div>`;
document.addEventListener('input', e => { if (e.target.closest('#setForm')) dirty = true; });
document.addEventListener('click', e => {
  if (!e.target.closest('#setForm')) return;
  if (e.target.id === 'ltAdd') { const box = document.getElementById('ltRows'); box.insertAdjacentHTML('beforeend', row({ code: '', name: '', quota: 0 }, box.children.length)); dirty = true; }
  if (e.target.dataset.rm) { e.target.closest('.ltrow').remove(); dirty = true; }
});
document.addEventListener('submit', async e => {
  if (e.target.id !== 'setForm') return; e.preventDefault();
  const g = id => document.getElementById(id);
  const leaveTypes = [...document.querySelectorAll('.ltrow')].map(r => ({ code: r.querySelector('[data-k=code]').value.trim().toUpperCase(), name: r.querySelector('[data-k=name]').value.trim(), quota: Math.max(0, +r.querySelector('[data-k=quota]').value || 0) })).filter(t => t.code && t.name);
  const holidays = g('sHol').value.split(/\s+/).map(s => s.trim()).filter(s => /^\d{4}-\d{2}-\d{2}$/.test(s)).sort();
  const data = { orgName: g('sOrg').value.trim().slice(0, 40) || 'SNBP', appUrl: g('sUrl').value.trim(), departments: [...new Set(g('sDepts').value.split('\n').map(s => s.trim()).filter(Boolean))], leaveTypes, closeHour: Math.min(23, Math.max(12, +g('sClose').value || 21)), reminderHour: Math.min(23, Math.max(12, +g('sRem').value || 19)), holidays, updatedAt: Date.now() };
  try { await setDoc(doc(db, 'settings', 'main'), data, { merge: true }); dirty = false; toast('Settings saved.'); }
  catch (x) { g('sMsg').textContent = errMsg(x); }
});
