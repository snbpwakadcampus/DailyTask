// Attendance — mark a lecture in seconds: everyone present by default, tap the absentees.
import { setDoc, getDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { D, S, esc, today, fmt, setting, toast, errMsg, byUid } from '../core.js';
import { className, classById, myClasses, mySubjects, studentsOf, sessions, pct, bar } from '../academics.js';

const F = { cls: '', date: today(), sub: '', lec: '1' };
let roll = [], monthDoc = null, absent = new Set(), loadedKey = '', dirty = false, busy = false;
const key = () => `${F.date}|${F.sub}|L${F.lec}`;
async function load() {
  const k = F.cls + F.date.slice(0, 7); if (!F.cls) return;
  try {
    roll = await studentsOf(F.cls);
    const sn = await getDoc(D('attendance', `${F.cls}_${F.date.slice(0, 7)}`)); monthDoc = sn.exists() ? sn.data() : null;
  } catch (x) { toast(errMsg(x), true); }
  loadedKey = k; pickSession(); window.__erpRender && window.__erpRender();
}
function pickSession() { const s = monthDoc && monthDoc.s && monthDoc.s[key()]; absent = new Set(s ? s.a : []); dirty = false; }
export default {
  keep: () => dirty,
  render(el) {
    const mine = myClasses();
    const pre = sessionStorage.getItem('snbp-class'); if (pre && mine.some(c => c.id === pre)) { sessionStorage.removeItem('snbp-class'); F.cls = pre; }
    if (!F.cls || !mine.some(c => c.id === F.cls)) F.cls = (mine[0] || {}).id || '';
    const c = classById(F.cls), subs = mySubjects(c);
    if (!subs.some(s => s.code === F.sub)) F.sub = (subs[0] || {}).code || '';
    if (F.cls && loadedKey !== F.cls + F.date.slice(0, 7)) { el.innerHTML = '<p class="mut">Loading class…</p>'; load(); return; }
    const done = !!(monthDoc && monthDoc.s && monthDoc.s[key()]);
    const ses = sessions(monthDoc ? [{ ...monthDoc, classId: F.cls }] : []), subSes = ses.filter(s => s.sub === F.sub);
    const stat = roll.map(s => { const n = subSes.length, a = subSes.filter(x => x.absent.has(s.id)).length; return { s, p: pct(n - a, n), n }; });
    const low = stat.filter(x => x.n && x.p < (+setting('attendanceTarget') || 75));
    el.innerHTML = `<div class="vhead"><div><h1>Attendance</h1><p class="mut">Everyone starts as present — tap only the students who are absent.</p></div></div>
    ${!mine.length ? '<p class="card">You have no classes yet. Your HOD assigns subjects under <b>Classes & subjects</b>.</p>' : `
    <div class="ctl card">
      <div><label for="atCls">Class</label><select id="atCls">${mine.map(x => `<option value="${x.id}"${x.id === F.cls ? ' selected' : ''}>${esc(className(x))}</option>`).join('')}</select></div>
      <div><label for="atDate">Date</label><input type="date" id="atDate" max="${today()}" value="${F.date}"></div>
      <div><label for="atSub">Subject</label><select id="atSub">${subs.map(s => `<option value="${esc(s.code)}"${s.code === F.sub ? ' selected' : ''}>${esc(s.code)} · ${esc(s.name)}</option>`).join('') || '<option value="">No subjects assigned</option>'}</select></div>
      <div style="flex:0 1 120px"><label for="atLec">Lecture</label><select id="atLec">${[1, 2, 3, 4, 5, 6, 7, 8].map(n => `<option${String(n) === F.lec ? ' selected' : ''}>${n}</option>`).join('')}</select></div></div>
    ${!F.sub ? '' : !roll.length ? '<p class="card mut">No students in this class yet.</p>' : `
    <div class="dgrid"><div class="card">
      <div class="row" style="justify-content:space-between"><h2>${fmt(F.date)} · ${esc(F.sub)} · Lecture ${F.lec}</h2>${done ? '<span class="tag tl">Saved</span>' : ''}</div>
      <div class="attsum"><b class="pres">${roll.length - absent.size}</b> present · <b class="abs">${absent.size}</b> absent · ${roll.length} total</div>
      <div class="row" style="margin:10px 0"><button type="button" id="atAll">Everyone present</button><input id="atRolls" placeholder="Absent roll numbers, e.g. 3, 7, 12" style="flex:1;min-width:200px"><button type="button" id="atApply">Mark these absent</button></div>
      <div class="roll">${roll.map(s => `<button type="button" class="rs${absent.has(s.id) ? ' ab' : ''}" data-sid="${s.id}" aria-pressed="${absent.has(s.id)}"><b>${esc(s.roll)}</b><span>${esc(s.name)}</span><i>${absent.has(s.id) ? 'Absent' : 'Present'}</i></button>`).join('')}</div>
      <div class="save"><button class="pri big" id="atSave">${done ? 'Update attendance' : 'Save attendance'}</button><span class="sm mut">${done ? 'Saved by ' + esc(byUid(monthDoc.s[key()].by).name || 'staff') : ''}</span></div>
    </div>
    <aside class="stk"><div class="card"><span class="sm mut">${esc(F.sub)} this month</span><div class="big">${subSes.length}<small> lectures</small></div>
      <p class="sm">Average attendance: <b>${subSes.length ? pct(subSes.reduce((a, x) => a + (x.n - x.absent.size), 0), subSes.reduce((a, x) => a + x.n, 0)) : 0}%</b></p></div>
      <div class="card"><h3>Below ${+setting('attendanceTarget') || 75}% this month</h3>${low.length ? low.slice(0, 12).map(x => `<div class="lowrow"><span>${esc(x.s.roll)} · ${esc(x.s.name)}</span>${bar(x.p, true)}<b>${x.p}%</b></div>`).join('') : '<p class="sm mut">Nobody — well done.</p>'}</div></aside></div>`}`}`;
  }
};
const rr = () => window.__erpRender && window.__erpRender();
document.addEventListener('change', e => {
  if (S.view !== 'attendance') return;
  if (e.target.id === 'atCls') { F.cls = e.target.value; loadedKey = ''; rr(); }
  if (e.target.id === 'atDate' && e.target.value) { F.date = e.target.value > today() ? today() : e.target.value; if (loadedKey !== F.cls + F.date.slice(0, 7)) loadedKey = ''; else pickSession(); rr(); }
  if (e.target.id === 'atSub') { F.sub = e.target.value; pickSession(); rr(); }
  if (e.target.id === 'atLec') { F.lec = e.target.value; pickSession(); rr(); }
});
document.addEventListener('click', async e => {
  if (S.view !== 'attendance') return; const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.sid) { const id = b.dataset.sid; absent.has(id) ? absent.delete(id) : absent.add(id); dirty = true; b.classList.toggle('ab'); b.setAttribute('aria-pressed', absent.has(id)); b.querySelector('i').textContent = absent.has(id) ? 'Absent' : 'Present'; const s = document.querySelector('.attsum'); if (s) s.innerHTML = `<b class="pres">${roll.length - absent.size}</b> present · <b class="abs">${absent.size}</b> absent · ${roll.length} total`; return; }
  if (b.id === 'atAll') { absent.clear(); dirty = true; rr(); return; }
  if (b.id === 'atApply') { const want = document.getElementById('atRolls').value.split(/[\s,;]+/).filter(Boolean); let n = 0; for (const r of want) { const s = roll.find(x => String(x.roll) === r); if (s) { absent.add(s.id); n++; } } dirty = true; toast(`${n} marked absent.`); rr(); return; }
  if (b.id === 'atSave' && !busy) {
    busy = true; b.disabled = true;
    const rec = { a: [...absent], n: roll.length, by: S.uid, at: Date.now() };
    try {
      await setDoc(D('attendance', `${F.cls}_${F.date.slice(0, 7)}`), { classId: F.cls, month: F.date.slice(0, 7), s: { [key()]: rec } }, { merge: true });
      monthDoc = monthDoc || { s: {} }; monthDoc.s = { ...(monthDoc.s || {}), [key()]: rec }; dirty = false; toast(`Attendance saved: ${roll.length - absent.size} present, ${absent.size} absent.`); rr();
    } catch (x) { toast(errMsg(x), true); b.disabled = false; }
    busy = false;
  }
});
