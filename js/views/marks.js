// Marks & exams — enter marks per exam and subject; see the class result sheet with grades.
import { setDoc, getDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { D, S, esc, toast, errMsg, setting } from '../core.js';
import { className, classById, myClasses, mySubjects, studentsOf, examTypes, examName, pct, grade, bar } from '../academics.js';

const F = { cls: '', exam: '', sub: '', tab: 'enter' };
let roll = [], ex = null, loaded = '', dirty = false, draft = {};
const docId = () => { const c = classById(F.cls); return `${F.cls}_s${c ? c.sem : 0}`; };
async function load() {
  if (!F.cls) return;
  try { roll = await studentsOf(F.cls); const sn = await getDoc(D('exams', docId())); ex = sn.exists() ? sn.data() : null; } catch (x) { toast(errMsg(x), true); }
  loaded = F.cls; draft = {}; dirty = false; window.__erpRender && window.__erpRender();
}
const maxOf = (e, s) => (ex && ex.max && ex.max[e] && ex.max[e][s]) || (examTypes().find(x => x.code === e) || {}).max || 100;
const scoreOf = (e, s, sid) => ex && ex.m && ex.m[e] && ex.m[e][s] ? ex.m[e][s][sid] : undefined;
export default {
  keep: () => dirty,
  render(el) {
    const mine = myClasses();
    if (!F.cls || !mine.some(c => c.id === F.cls)) F.cls = (mine[0] || {}).id || '';
    const c = classById(F.cls), subs = mySubjects(c), types = examTypes();
    if (!subs.some(s => s.code === F.sub)) F.sub = (subs[0] || {}).code || '';
    if (!types.some(t => t.code === F.exam)) F.exam = (types[0] || {}).code || '';
    if (F.cls && loaded !== F.cls) { el.innerHTML = '<p class="mut">Loading…</p>'; load(); return; }
    const mx = maxOf(F.exam, F.sub);
    el.innerHTML = `<div class="vhead"><div><h1>Marks & exams</h1><p class="mut">${c ? esc(className(c)) + ' · Semester ' + c.sem : ''}</p></div>
      <div class="tabs">${[['enter', 'Enter marks'], ['result', 'Result sheet']].map(([k, t]) => `<button data-mtab="${k}" aria-selected="${F.tab === k}">${t}</button>`).join('')}</div></div>
    ${!mine.length ? '<p class="card">You have no classes yet.</p>' : `
    <div class="ctl card"><div><label for="mkCls">Class</label><select id="mkCls">${mine.map(x => `<option value="${x.id}"${x.id === F.cls ? ' selected' : ''}>${esc(className(x))}</option>`).join('')}</select></div>
      ${F.tab === 'enter' ? `<div><label for="mkExam">Exam</label><select id="mkExam">${types.map(t => `<option value="${esc(t.code)}"${t.code === F.exam ? ' selected' : ''}>${esc(t.name)}</option>`).join('')}</select></div>
      <div><label for="mkSub">Subject</label><select id="mkSub">${subs.map(s => `<option value="${esc(s.code)}"${s.code === F.sub ? ' selected' : ''}>${esc(s.code)} · ${esc(s.name)}</option>`).join('')}</select></div>
      <div style="flex:0 1 130px"><label for="mkMax">Out of</label><input id="mkMax" type="number" min="1" max="500" value="${mx}"></div>` : ''}</div>
    ${!roll.length ? '<p class="card mut">No students in this class yet.</p>' : F.tab === 'enter' ? enter(mx) : result(c)}`}`;
  }
};
function enter(mx) {
  if (!F.sub) return '<p class="card mut">No subjects assigned to you in this class.</p>';
  const vals = roll.map(s => { const v = draft[s.id] !== undefined ? draft[s.id] : scoreOf(F.exam, F.sub, s.id); return { s, v: v === undefined ? '' : v }; });
  const nums = vals.map(x => +x.v).filter((v, i) => vals[i].v !== '' && vals[i].v !== 'AB' && !isNaN(v));
  const avg = nums.length ? Math.round(nums.reduce((a, b) => a + b, 0) / nums.length * 10) / 10 : 0;
  return `<div class="dgrid"><div class="card"><div class="row" style="justify-content:space-between"><h2>${esc(examName(F.exam))} · ${esc(F.sub)}</h2><span class="sm mut">Type a mark, or AB for absent. Use Tab / Enter to move down.</span></div>
    <div class="mgrid">${vals.map(({ s, v }, i) => `<label class="mrow"><span><b>${esc(s.roll)}</b> ${esc(s.name)}</span><input data-mk="${s.id}" data-i="${i}" value="${esc(v)}" inputmode="decimal" maxlength="5" aria-label="Marks for ${esc(s.name)}" class="${v !== '' && v !== 'AB' && (+v > mx || +v < 0 || isNaN(+v)) ? 'bad' : ''}"><small>/ ${mx}</small></label>`).join('')}</div>
    <div class="save"><button class="pri big" id="mkSave">Save marks</button><span class="sm" id="mkMsg">${dirty ? 'Unsaved changes' : ''}</span></div></div>
    <aside class="stk"><div class="card"><span class="sm mut">Class average</span><div class="big">${avg}<small> / ${mx}</small></div><p class="sm">${nums.length} of ${roll.length} entered · highest ${nums.length ? Math.max(...nums) : '—'} · lowest ${nums.length ? Math.min(...nums) : '—'}</p></div>
    <div class="card tip"><b>Tip</b><p class="sm">Marks save for the whole class at once. Reports for parents pick them up straight away.</p></div></aside></div>`;
}
function result(c) {
  const types = examTypes(), subs = c.subjects || [];
  const rows = roll.map(s => { let got = 0, max = 0; const per = subs.map(sub => { let g = 0, m = 0; for (const t of types) { const v = scoreOf(t.code, sub.code, s.id); if (v !== undefined && v !== '') { m += +maxOf(t.code, sub.code); g += v === 'AB' ? 0 : +v || 0; } } got += g; max += m; return m ? pct(g, m) : null; }); const p = pct(got, max); return { s, per, p, has: max > 0 }; });
  const ranked = rows.filter(r => r.has).sort((a, b) => b.p - a.p);
  return `<div class="card"><div class="row" style="justify-content:space-between"><h2>Result sheet · Semester ${c.sem}</h2><button id="mkPrint">Print</button></div>
  <p class="sm mut">Percentage across all exams entered so far. Grades: ${['O 90+', 'A+ 80+', 'A 70+', 'B+ 60+', 'B 50+', 'C 40+', 'F below 40'].join(' · ')}</p>
  <div class="scroll"><table class="res"><thead><tr><th>Rank</th><th>Roll</th><th>Name</th>${subs.map(s => `<th class="n">${esc(s.code)}</th>`).join('')}<th class="n">Overall</th><th>Grade</th></tr></thead><tbody>
  ${rows.map(r => `<tr><td>${r.has ? ranked.indexOf(r) + 1 : '—'}</td><td>${esc(r.s.roll)}</td><td>${esc(r.s.name)}</td>${r.per.map(p => `<td class="n${p !== null && p < 40 ? ' low' : ''}">${p === null ? '—' : p + '%'}</td>`).join('')}<td class="n"><b>${r.has ? r.p + '%' : '—'}</b></td><td>${r.has ? `<span class="tag ${grade(r.p)[1] === 'F' ? 'cl' : grade(r.p)[0] >= 70 ? 'tl' : ''}">${grade(r.p)[1]}</span>` : ''}</td></tr>`).join('')}
  </tbody></table></div></div>`;
}
const rr = () => window.__erpRender && window.__erpRender();
document.addEventListener('change', e => {
  if (S.view !== 'marks') return;
  if (e.target.id === 'mkCls') { F.cls = e.target.value; loaded = ''; rr(); }
  if (e.target.id === 'mkExam') { F.exam = e.target.value; draft = {}; dirty = false; rr(); }
  if (e.target.id === 'mkSub') { F.sub = e.target.value; draft = {}; dirty = false; rr(); }
  if (e.target.id === 'mkMax') { dirty = true; }
});
document.addEventListener('input', e => { if (S.view === 'marks' && e.target.dataset.mk) { const v = e.target.value.trim().toUpperCase(); draft[e.target.dataset.mk] = v; dirty = true; const mx = +document.getElementById('mkMax').value || 100; e.target.classList.toggle('bad', v !== '' && v !== 'AB' && (isNaN(+v) || +v < 0 || +v > mx)); const m = document.getElementById('mkMsg'); if (m) m.textContent = 'Unsaved changes'; } });
document.addEventListener('keydown', e => { if (S.view === 'marks' && e.target.dataset.mk && e.key === 'Enter') { e.preventDefault(); const n = document.querySelector(`[data-mk][data-i="${+e.target.dataset.i + 1}"]`); n ? n.focus() : document.getElementById('mkSave').focus(); } });
document.addEventListener('click', async e => {
  if (S.view !== 'marks') return; const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.mtab) { F.tab = b.dataset.mtab; rr(); return; }
  if (b.id === 'mkPrint') { window.print(); return; }
  if (b.id === 'mkSave') {
    const mx = +document.getElementById('mkMax').value || 100, scores = {};
    for (const s of roll) { const v = draft[s.id] !== undefined ? draft[s.id] : scoreOf(F.exam, F.sub, s.id); if (v === undefined || v === '') continue; if (v === 'AB') { scores[s.id] = 'AB'; continue; } const n = +v; if (isNaN(n) || n < 0 || n > mx) { toast(`Check ${s.name}'s mark (${v}): it must be 0–${mx} or AB.`, true); return; } scores[s.id] = n; }
    const c = classById(F.cls); b.disabled = true;
    try {
      await setDoc(D('exams', docId()), { classId: F.cls, sem: c.sem, max: { [F.exam]: { [F.sub]: mx } }, m: { [F.exam]: { [F.sub]: scores } }, updatedAt: Date.now() }, { merge: true });
      ex = ex || { m: {}, max: {} }; ex.m = ex.m || {}; ex.m[F.exam] = { ...(ex.m[F.exam] || {}), [F.sub]: scores }; ex.max = ex.max || {}; ex.max[F.exam] = { ...(ex.max[F.exam] || {}), [F.sub]: mx };
      draft = {}; dirty = false; toast(`Saved ${Object.keys(scores).length} marks.`); rr();
    } catch (x) { toast(errMsg(x), true); b.disabled = false; }
  }
});
