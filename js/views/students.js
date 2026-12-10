// Students — records per class, CSV import, promotion, quick view.
import { addDoc, setDoc, writeBatch, doc, collection } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, db, S, esc, isLead, isManager, toast, errMsg, av, fmt } from '../core.js';
import { className, classById, myClasses, studentsOf, forget } from '../academics.js';

const FIELDS = [['name', 'Full name', 'text', 1], ['roll', 'Roll no.', 'text', 1], ['prn', 'PRN / enrolment no.', 'text'], ['dob', 'Date of birth', 'date'], ['gender', 'Gender', ['Female', 'Male', 'Other']], ['category', 'Category', ['General', 'OBC', 'SC', 'ST', 'NT', 'EWS', 'Other']], ['blood', 'Blood group', ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']], ['phone', 'Student mobile', 'tel'], ['email', 'Student email', 'email'], ['address', 'Address', 'text'], ['admYear', 'Admission year', 'number'], ['guardian', 'Parent / guardian name', 'text'], ['relation', 'Relation', ['Father', 'Mother', 'Guardian']], ['gPhone', 'Parent mobile', 'tel'], ['gEmail', 'Parent email', 'email'], ['notes', 'Notes', 'text']];
let cls = '', list = [], loading = false, panel = '', q = '';
async function load(fresh) { if (!cls) { list = []; return; } loading = true; try { list = await studentsOf(cls, fresh); } catch (x) { toast(errMsg(x), true); list = []; } loading = false; window.__erpRender && window.__erpRender(); }
export default {
  keep: () => !!document.querySelector('#stForm[data-dirty],#csvForm[data-dirty]'),
  render(el) {
    const lead = isLead(S.me), mine = myClasses(), all = S.classes;
    const pre = sessionStorage.getItem('snbp-class'); if (pre) { sessionStorage.removeItem('snbp-class'); if (pre !== cls) { cls = pre; list = []; load(); } }
    if (!cls && (mine[0] || all[0])) { cls = (mine[0] || all[0]).id; load(); }
    const c = classById(cls), shown = list.filter(s => !q || [s.name, s.roll, s.prn, s.guardian].join(' ').toLowerCase().includes(q.toLowerCase()));
    el.innerHTML = `<div class="vhead"><div><h1>Students</h1><p class="mut">${c ? esc(className(c)) + ' · ' + list.length + ' students' : 'Choose a class'}</p></div>
      ${lead && c ? '<div class="row"><button class="pri" data-st="new">+ Add student</button><button data-st="csv">Import from Excel / CSV</button>' + (isManager(S.me) || lead ? '<button data-st="promote">Promote class</button>' : '') + '</div>' : ''}</div>
    ${!all.length ? `<p class="card">No classes yet. ${lead ? '<a href="#classes">Create a class first</a>, then add its students.' : 'Ask your HOD to set up classes.'}</p>` : `
    <div class="ctl card"><div><label for="stCls">Class</label><select id="stCls">${all.map(x => `<option value="${x.id}"${x.id === cls ? ' selected' : ''}>${esc(className(x))} (${esc(x.academicYear || '')})</option>`).join('')}</select></div>
      <div><label for="stQ">Search</label><input id="stQ" type="search" value="${esc(q)}" placeholder="Name, roll, PRN, parent…"></div></div>
    ${panel === 'new' || panel.startsWith('edit:') ? stForm(panel === 'new' ? null : list.find(s => s.id === panel.slice(5))) : panel === 'csv' ? csvForm() : panel === 'promote' ? promoteForm(c) : panel.startsWith('view:') ? viewCard(list.find(s => s.id === panel.slice(5))) : ''}
    ${loading ? '<p class="mut">Loading students…</p>' : shown.length ? `<div class="scroll"><table class="staff stack"><thead><tr><th>Roll</th><th>Name</th><th>PRN</th><th>Parent</th><th>Parent mobile</th><th></th></tr></thead><tbody>
      ${shown.map(s => `<tr><td><b>${esc(s.roll)}</b></td><td><span class="ph">${av(s.id, s.name, 30)}<span>${esc(s.name)}</span></span></td><td>${esc(s.prn || '')}</td><td>${esc(s.guardian || '')}</td><td>${esc(s.gPhone || '')}</td>
      <td><div class="acts"><button data-st="view:${s.id}">View</button><a class="btn" href="#reports" data-report="${s.id}">Report</a>${lead ? `<button data-st="edit:${s.id}">Edit</button>` : ''}</div></td></tr>`).join('')}</tbody></table></div>` : `<p class="card mut">${c ? 'No students in this class yet.' + (lead ? ' Add them one by one or import a list.' : '') : ''}</p>`}`}`;
  }
};
function inputs(s) {
  return `<div class="fgrid">${FIELDS.map(([k, l, t, req]) => { const v = s && s[k] != null ? s[k] : ''; const id = 'sf_' + k;
    return `<div><label for="${id}">${l}${req ? ' *' : ''}</label>${Array.isArray(t) ? `<select id="${id}" data-k="${k}"><option value="">—</option>${t.map(o => `<option${o === v ? ' selected' : ''}>${o}</option>`).join('')}</select>` : `<input id="${id}" data-k="${k}" type="${t}" value="${esc(v)}" maxlength="120"${req ? ' required' : ''}>`}</div>`; }).join('')}</div>`;
}
const stForm = s => `<form id="stForm" class="card" data-id="${s ? s.id : ''}" style="margin-bottom:16px"><div class="row" style="justify-content:space-between"><h2>${s ? 'Edit ' + esc(s.name) : 'New student'}</h2><button type="button" data-st="">Close</button></div>${inputs(s)}
  <div class="save"><button class="pri">Save student</button>${s ? `<button type="button" data-left="${s.id}">Mark as left / transferred</button>` : ''}<span class="sm" id="stMsg"></span></div></form>`;
const csvForm = () => `<form id="csvForm" class="card" style="margin-bottom:16px"><div class="row" style="justify-content:space-between"><h2>Import students</h2><button type="button" data-st="">Close</button></div>
  <p class="sm">Copy the rows from Excel (or a CSV file) and paste them below. The first row must be the column names. Recognised columns: <code>${FIELDS.map(f => f[0]).join(', ')}</code>. Only <b>name</b> and <b>roll</b> are required.</p>
  <textarea id="csvText" rows="8" placeholder="name	roll	prn	guardian	gPhone&#10;Aarav Shah	1	PRN2026001	Rakesh Shah	9876500001"></textarea>
  <div class="save"><button class="pri">Import into this class</button><span class="sm" id="csvMsg"></span></div></form>`;
const promoteForm = c => `<form id="promForm" class="card" style="margin-bottom:16px"><div class="row" style="justify-content:space-between"><h2>Promote ${esc(className(c))}</h2><button type="button" data-st="">Close</button></div>
  <p class="sm">Moves all active students to the next class. Their past attendance and marks stay with them and appear in reports.</p>
  <div class="fgrid"><div><label for="promTo">Move students to</label><select id="promTo">${S.classes.filter(x => x.id !== c.id).map(x => `<option value="${x.id}">${esc(className(x))} (${esc(x.academicYear || '')})</option>`).join('')}</select></div></div>
  <div class="save"><button class="pri">Promote ${list.length} students</button><span class="sm" id="promMsg"></span></div></form>`;
const viewCard = s => !s ? '' : `<div class="card stview" style="margin-bottom:16px"><div class="row" style="justify-content:space-between"><div class="ph">${av(s.id, s.name, 56)}<div><h2>${esc(s.name)}</h2><span class="mut">Roll ${esc(s.roll)} · ${esc(className(classById(s.classId)))}</span></div></div><div class="row"><a class="btn pri" href="#reports" data-report="${s.id}">Full report →</a><button data-st="">Close</button></div></div>
  <dl class="dl">${FIELDS.filter(f => s[f[0]]).map(f => `<div><dt>${f[1]}</dt><dd>${esc(f[0] === 'dob' ? fmt(s.dob, { day: 'numeric', month: 'short', year: 'numeric' }) : s[f[0]])}</dd></div>`).join('')}</dl></div>`;

const rr = () => window.__erpRender && window.__erpRender();
document.addEventListener('input', e => {
  if (S.view !== 'students') return; const f = e.target.closest('#stForm,#csvForm'); if (f) f.dataset.dirty = '1';
  if (e.target.id === 'stQ') { q = e.target.value; clearTimeout(rr.t); rr.t = setTimeout(() => { rr(); const i = document.getElementById('stQ'); i && (i.focus(), i.setSelectionRange(i.value.length, i.value.length)); }, 200); }
});
document.addEventListener('change', e => { if (e.target.id === 'stCls') { cls = e.target.value; list = []; panel = ''; load(); rr(); } });
document.addEventListener('click', async e => {
  const rp = e.target.closest('[data-report]'); if (rp) { sessionStorage.setItem('snbp-report-student', JSON.stringify({ id: rp.dataset.report, classId: cls })); return; }
  if (S.view !== 'students') return; const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.st !== undefined) { panel = b.dataset.st; rr(); window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
  if (b.dataset.left) { if (b.dataset.ok !== '1') { b.dataset.ok = '1'; b.textContent = 'Tap again to confirm'; return; } try { await setDoc(D('students', b.dataset.left), { status: 'left', leftAt: Date.now() }, { merge: true }); panel = ''; forget('students', cls); await load(true); toast('Marked as left. Their records are kept.'); } catch (x) { toast(errMsg(x), true); } }
});
document.addEventListener('submit', async e => {
  if (S.view !== 'students') return;
  if (e.target.id === 'stForm') {
    e.preventDefault(); const rec = {}; for (const [k] of FIELDS) { const v = e.target.querySelector(`[data-k="${k}"]`).value.trim(); rec[k] = k === 'admYear' ? (+v || '') : v.slice(0, 200); }
    const id = e.target.dataset.id, c = classById(cls);
    if (!id && list.some(s => String(s.roll) === rec.roll)) { document.getElementById('stMsg').textContent = 'That roll number is already used in this class.'; return; }
    try {
      if (id) await setDoc(D('students', id), { ...rec, updatedAt: Date.now() }, { merge: true });
      else await addDoc(C('students'), { ...rec, classId: cls, classes: [cls], program: c.program || '', status: 'active', createdAt: Date.now(), createdBy: S.uid });
      panel = ''; forget('students', cls); await load(true); toast('Student saved.');
    } catch (x) { document.getElementById('stMsg').textContent = errMsg(x); }
  }
  if (e.target.id === 'csvForm') {
    e.preventDefault(); const m = document.getElementById('csvMsg'), text = document.getElementById('csvText').value.trim();
    const rows = text.split(/\r?\n/).filter(r => r.trim()); if (rows.length < 2) { m.textContent = 'Paste a header row and at least one student.'; return; }
    const sep = rows[0].includes('\t') ? '\t' : ',', split = r => r.split(sep).map(x => x.trim().replace(/^"|"$/g, ''));
    const keys = split(rows[0]).map(h => { const k = h.toLowerCase().replace(/[^a-z]/g, ''); return (FIELDS.find(f => f[0].toLowerCase() === k || f[1].toLowerCase().replace(/[^a-z]/g, '') === k) || [])[0] || null; });
    if (!keys.includes('name') || !keys.includes('roll')) { m.textContent = 'The first row needs columns called "name" and "roll".'; return; }
    const c = classById(cls), have = new Set(list.map(s => String(s.roll))), recs = [];
    for (const r of rows.slice(1)) { const v = split(r), o = {}; keys.forEach((k, i) => { if (k && v[i]) o[k] = v[i].slice(0, 200); }); if (o.name && o.roll && !have.has(String(o.roll))) { have.add(String(o.roll)); recs.push(o); } }
    if (!recs.length) { m.textContent = 'Nothing new to import (roll numbers already exist?).'; return; }
    m.textContent = `Importing ${recs.length}…`;
    try {
      for (let i = 0; i < recs.length; i += 400) { const b = writeBatch(db); for (const o of recs.slice(i, i + 400)) b.set(doc(C('students')), { ...o, admYear: +o.admYear || '', classId: cls, classes: [cls], program: c.program || '', status: 'active', createdAt: Date.now(), createdBy: S.uid }); await b.commit(); }
      panel = ''; forget('students', cls); await load(true); toast(`${recs.length} students imported.`);
    } catch (x) { m.textContent = errMsg(x); }
  }
  if (e.target.id === 'promForm') {
    e.preventDefault(); const to = document.getElementById('promTo').value, m = document.getElementById('promMsg'), dest = classById(to);
    try {
      for (let i = 0; i < list.length; i += 400) { const b = writeBatch(db); for (const s of list.slice(i, i + 400)) b.set(D('students', s.id), { classId: to, classes: [...new Set([...(s.classes || [s.classId]), to])], program: dest.program || s.program || '', updatedAt: Date.now() }, { merge: true }); await b.commit(); }
      forget('students'); toast(`${list.length} students moved to ${className(dest)}.`); cls = to; panel = ''; await load(true);
    } catch (x) { m.textContent = errMsg(x); }
  }
});
