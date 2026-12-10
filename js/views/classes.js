// Classes & subjects — programs, years, semesters, divisions, class teachers and subject faculty.
import { addDoc, setDoc, deleteDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, S, esc, setting, isLead, isManager, activeStaff, byUid, toast, errMsg, av } from '../core.js';
import { className } from '../academics.js';

let editing = null, F = { q: '', ay: '' };
export default {
  keep: () => !!document.querySelector('#clsForm[data-dirty]'),
  render(el) {
    const lead = isLead(S.me), ays = [...new Set(S.classes.map(c => c.academicYear).filter(Boolean))].sort().reverse();
    if (!F.ay) F.ay = setting('academicYear');
    const list = S.classes.filter(c => (!F.ay || F.ay === 'all' || c.academicYear === F.ay) && (!F.q || className(c).toLowerCase().includes(F.q.toLowerCase())));
    el.innerHTML = `<div class="vhead"><div><h1>Classes & subjects</h1><p class="mut">${S.classes.length} classes. Each class has a class teacher and subjects with their faculty.</p></div>
      ${lead ? '<button class="pri" data-cls="new">+ New class</button>' : ''}</div>
    ${editing ? form(editing === 'new' ? null : S.classes.find(c => c.id === editing)) : ''}
    <div class="ctl card"><div><label for="clQ">Search</label><input id="clQ" type="search" value="${esc(F.q)}" placeholder="BBA, Sem 3…"></div>
      <div><label for="clAy">Academic year</label><select id="clAy"><option value="all">All years</option>${[...new Set([setting('academicYear'), ...ays])].map(a => `<option${a === F.ay ? ' selected' : ''}>${esc(a)}</option>`).join('')}</select></div></div>
    <div class="clsgrid">${list.map(c => { const ct = byUid(c.classTeacher); return `<article class="card cls"><div class="row" style="justify-content:space-between"><span class="tag">${esc(c.academicYear || '')}</span>${c.dept ? `<span class="sm mut">${esc(c.dept)}</span>` : ''}</div>
      <h3>${esc(className(c))}</h3>
      <p class="sm">${ct.name ? `${av(ct.emp, ct.name, 24)} Class teacher: <b>${esc(ct.name)}</b>` : '<span class="mut">No class teacher yet</span>'}</p>
      <ul class="subs">${(c.subjects || []).map(s => `<li><b>${esc(s.code)}</b> ${esc(s.name)} <span class="mut">· ${esc(byUid(s.faculty).name || 'unassigned')}</span></li>`).join('') || '<li class="mut">No subjects yet</li>'}</ul>
      <div class="row"><a class="btn" href="#students" data-goclass="${c.id}">Students</a><a class="btn" href="#attendance" data-goclass="${c.id}">Attendance</a>${lead ? `<button data-cls="${c.id}">Edit</button>` : ''}</div></article>`; }).join('') || `<p class="card mut">No classes${F.ay && F.ay !== 'all' ? ' for ' + esc(F.ay) : ''} yet.${lead ? ' Create the first one with “+ New class”.' : ''}</p>`}</div>`;
  }
};
const staffOpts = (sel, teachersOnly) => `<option value="">— choose —</option>` + activeStaff().filter(s => !teachersOnly || s.level !== 'staff').map(s => `<option value="${s.id}"${s.id === sel ? ' selected' : ''}>${esc(s.name)}${s.dept ? ' · ' + esc(s.dept) : ''}</option>`).join('');
const subRow = (s = {}) => `<div class="subrow"><input data-k="code" placeholder="Code" maxlength="12" value="${esc(s.code || '')}" aria-label="Subject code"><input data-k="name" placeholder="Subject name" maxlength="80" value="${esc(s.name || '')}" aria-label="Subject name"><select data-k="faculty" aria-label="Faculty">${staffOpts(s.faculty, true)}</select><input data-k="credits" type="number" min="0" max="10" placeholder="Cr" value="${esc(s.credits ?? '')}" aria-label="Credits"><button type="button" class="x" data-rmsub="1" aria-label="Remove subject">✕</button></div>`;
function form(c) {
  c = c || { academicYear: setting('academicYear'), subjects: [{}, {}, {}] };
  const depts = [...new Set([...(setting('departments') || []), ...S.staff.map(s => s.dept).filter(Boolean)])].sort();
  return `<form id="clsForm" class="card" data-id="${c.id || ''}" style="margin-bottom:18px"><div class="row" style="justify-content:space-between"><h2>${c.id ? 'Edit class' : 'New class'}</h2><button type="button" data-cls="">Close</button></div>
   <div class="fgrid">
    <div><label for="cProg">Program *</label><input id="cProg" required list="progList" maxlength="40" value="${esc(c.program || '')}" placeholder="e.g. BBA"><datalist id="progList">${(setting('programs') || []).map(p => `<option value="${esc(p)}">`).join('')}</datalist></div>
    <div><label for="cYear">Year *</label><select id="cYear">${[1, 2, 3, 4, 5].map(y => `<option${+c.year === y ? ' selected' : ''}>${y}</option>`).join('')}</select></div>
    <div><label for="cSem">Semester *</label><select id="cSem">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(y => `<option${+c.sem === y ? ' selected' : ''}>${y}</option>`).join('')}</select></div>
    <div><label for="cDiv">Division</label><input id="cDiv" maxlength="6" value="${esc(c.div || '')}" placeholder="A"></div>
    <div><label for="cAy">Academic year *</label><input id="cAy" required maxlength="9" value="${esc(c.academicYear || '')}" placeholder="2026-27"></div>
    <div><label for="cDept">Department</label><select id="cDept"><option value="">—</option>${depts.map(d => `<option${d === c.dept ? ' selected' : ''}>${esc(d)}</option>`).join('')}</select></div>
    <div><label for="cCt">Class teacher</label><select id="cCt">${staffOpts(c.classTeacher, true)}</select></div></div>
   <h3 style="margin-top:18px">Subjects</h3><p class="sm mut">Each subject's faculty can mark its attendance and enter its marks.</p>
   <div id="subRows">${(c.subjects || []).map(subRow).join('')}</div><button type="button" id="addSub">+ Add subject</button>
   <div class="save"><button class="pri">Save class</button>${c.id && isManager(S.me) ? `<button type="button" data-delcls="${c.id}">Delete class</button>` : ''}<span class="sm" id="clsMsg"></span></div></form>`;
}
const rr = () => window.__erpRender && window.__erpRender();
document.addEventListener('input', e => {
  if (S.view !== 'classes') return; const f = e.target.closest('#clsForm'); if (f) f.dataset.dirty = '1';
  if (e.target.id === 'clQ') { F.q = e.target.value; clearTimeout(rr.t); rr.t = setTimeout(() => { rr(); const i = document.getElementById('clQ'); i && (i.focus(), i.setSelectionRange(i.value.length, i.value.length)); }, 250); }
});
document.addEventListener('change', e => { if (e.target.id === 'clAy') { F.ay = e.target.value; rr(); } });
document.addEventListener('click', async e => {
  const g = e.target.closest('[data-goclass]'); if (g) { sessionStorage.setItem('snbp-class', g.dataset.goclass); return; }
  if (S.view !== 'classes') return; const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.cls !== undefined) { editing = b.dataset.cls || null; rr(); if (editing) window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
  if (b.id === 'addSub') { document.getElementById('subRows').insertAdjacentHTML('beforeend', subRow()); return; }
  if (b.dataset.rmsub) { b.closest('.subrow').remove(); return; }
  if (b.dataset.delcls) { if (b.dataset.ok !== '1') { b.dataset.ok = '1'; b.textContent = 'Tap again to delete'; return; } try { await deleteDoc(D('classes', b.dataset.delcls)); editing = null; toast('Class deleted.'); rr(); } catch (x) { toast(errMsg(x), true); } }
});
document.addEventListener('submit', async e => {
  if (e.target.id !== 'clsForm') return; e.preventDefault();
  const g = id => document.getElementById(id).value.trim();
  const subjects = [...document.querySelectorAll('#subRows .subrow')].map(r => ({ code: r.querySelector('[data-k=code]').value.trim().toUpperCase(), name: r.querySelector('[data-k=name]').value.trim(), faculty: r.querySelector('[data-k=faculty]').value, credits: +r.querySelector('[data-k=credits]').value || 0 })).filter(s => s.code && s.name);
  if (new Set(subjects.map(s => s.code)).size !== subjects.length) { document.getElementById('clsMsg').textContent = 'Each subject needs a different code.'; return; }
  const rec = { program: g('cProg'), year: +g('cYear'), sem: +g('cSem'), div: g('cDiv').toUpperCase(), academicYear: g('cAy'), dept: g('cDept'), classTeacher: g('cCt'), subjects, updatedAt: Date.now() };
  rec.name = className({ ...rec, name: '' });
  try {
    const id = e.target.dataset.id;
    if (id) await setDoc(D('classes', id), rec, { merge: true }); else await addDoc(C('classes'), { ...rec, createdAt: Date.now(), createdBy: S.uid });
    editing = null; toast('Class saved.'); rr();
  } catch (x) { document.getElementById('clsMsg').textContent = errMsg(x); }
});
