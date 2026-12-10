// Daily activity — the evening log. Built for speed: missed days one tap away, yesterday's tasks reusable.
import { doc, setDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, db, S, esc, today, addD, fmt, days, hrs, entry, workdaysBack, isHoliday, toast, errMsg } from '../core.js';

const CATS = ['Teaching / lectures', 'Lab / practicals', 'Student mentoring', 'Admissions & outreach', 'Exams & evaluation', 'Admin & documentation', 'Meetings', 'Research & publications', 'Events & activities', 'Training / learning', 'Field / site work', 'Other'];
const STAT = ['Done', 'In progress', 'Blocked'];
const MODES = ['On campus', 'Field / outside', 'Remote'];
const blank = () => ({ t: '', c: CATS[0], h: '', s: 'Done' });
const my = d => entry(S.me.emp, d);
let F = null, date = null, dirty = false;

function load(d) {
  const e = my(d); let draft = null;
  try { draft = JSON.parse(localStorage.getItem(`snbp-draft-${S.me.emp}-${d}`) || 'null'); } catch (_) {}
  F = e ? JSON.parse(JSON.stringify(e)) : (draft || { mode: MODES[0], tasks: [blank()], win: '', block: '', plan: '', energy: 3 });
  F.date = d; if (!F.tasks?.length) F.tasks = [blank()]; dirty = false;
}
const saveDraft = () => { dirty = true; try { localStorage.setItem(`snbp-draft-${S.me.emp}-${F.date}`, JSON.stringify(F)); } catch (_) {} };
export const missingDays = () => workdaysBack(7).filter(d => !my(d));

export default {
  keep: () => dirty,
  open(d) { date = d; F = null; },
  render(el) {
    if (!S.mineLoaded) { el.innerHTML = '<p class="mut">Opening your log…</p>'; return; }
    const T = today(); if (!date || date > T) date = T;
    if (!F || F.date !== date) load(date);
    const done = !!my(date), miss = missingDays(), prev = workdaysBack(2, addD(date, -1))[0], pe = prev && my(prev);
    const total = F.tasks.reduce((a, t) => a + (+t.h || 0), 0);
    el.innerHTML = `
    <div class="vhead"><div><h1>${date === T ? (done ? 'Today is filed ✓' : 'Close your day') : 'Log for ' + fmt(date)}</h1>
      <p class="mut">${date === T ? 'Two minutes every evening. Your HOD and Principal see this on the team dashboard.' : 'Filling in a missed day.'}</p></div>
      <div class="datebox"><label for="dDate">Date</label><input type="date" id="dDate" max="${T}" min="${addD(T, -14)}" value="${date}"></div></div>
    ${miss.length ? `<div class="alert"><b>${miss.length === 1 ? '1 day' : miss.length + ' days'} not filed this week:</b> ${miss.map(d => `<button class="chip${d === date ? ' on' : ''}" data-go="${d}">${fmt(d)}</button>`).join('')}</div>` : '<div class="alert ok">All of the last 7 working days are filed. Great consistency!</div>'}
    <div class="dgrid">
     <div class="card">
      <div class="row"><span class="lbl">Worked from</span><div class="chips" id="modes">${MODES.map(m => `<button type="button" aria-pressed="${F.mode === m}" data-m="${m}">${m}</button>`).join('')}</div></div>
      <div class="row" style="justify-content:space-between;margin-top:18px"><h2>What did you work on?</h2>
        ${pe && !done ? `<span class="quick"><button type="button" id="reuse" title="Copy the task names from ${fmt(prev)}">↻ Repeat ${fmt(prev, { weekday: 'short' })}'s tasks</button>${pe.plan ? `<button type="button" id="fromPlan" title="${esc(pe.plan)}">→ Use yesterday's plan</button>` : ''}</span>` : ''}</div>
      <div id="tasks">${F.tasks.map((t, i) => `<div class="task" data-i="${i}">
        <div class="tt"><label>Task ${i + 1}</label><input data-k="t" maxlength="200" value="${esc(t.t)}" placeholder="e.g. Took 2 lectures for SY B.Com"></div>
        <div><label>Type</label><select data-k="c">${(CATS.includes(t.c) ? CATS : [t.c, ...CATS]).map(c => `<option${c === t.c ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select></div>
        <div><label>Hours</label><input data-k="h" type="number" min="0" max="16" step="0.5" inputmode="decimal" value="${esc(t.h)}"></div>
        <div><label>Status</label><select data-k="s">${STAT.map(c => `<option${c === t.s ? ' selected' : ''}>${c}</option>`).join('')}</select></div>
        <button type="button" class="x" data-del="${i}" aria-label="Remove task ${i + 1}">✕</button></div>`).join('')}</div>
      <div class="row" style="margin-top:12px"><button type="button" id="addTask">+ Add task</button><span class="mut sm">Total <b id="tot">${total}</b> hours</span></div>
      <div class="fgrid one" style="margin-top:20px">
        <div><label for="fWin">Today's win — one thing you're proud of</label><textarea id="fWin" rows="2" maxlength="600">${esc(F.win)}</textarea></div>
        <div><label for="fBlock">Blockers — where do you need help?</label><textarea id="fBlock" rows="2" maxlength="600">${esc(F.block)}</textarea></div>
        <div><label for="fPlan">Plan for tomorrow</label><textarea id="fPlan" rows="2" maxlength="600">${esc(F.plan)}</textarea></div>
        <div><label>Energy at day's end</label><div class="energy" id="energy">${[1, 2, 3, 4, 5].map(n => `<button type="button" aria-pressed="${F.energy === n}" data-e="${n}">${['Drained', 'Low', 'Steady', 'Good', 'Charged'][n - 1]}</button>`).join('')}</div></div>
      </div>
      <div class="save"><button class="pri big" id="saveBtn">${done ? 'Update entry' : 'File my day'}</button><span class="sm" id="saveMsg">${done ? 'Filed ' + new Date(my(date).at || Date.now()).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : 'Draft is kept on this device until you file.'}</span></div>
     </div>
     <aside class="stk">${side()}</aside>
    </div>`;
  }
};

function side() {
  const T = today(); let st = 0, d = my(T) ? T : addD(T, -1);
  for (let i = 0; i < 120; i++) { if (isHoliday(d)) { d = addD(d, -1); continue; } if (my(d)) { st++; d = addD(d, -1); } else break; }
  const strip = days(addD(T, -13), T).map(x => { const e = my(x), h = e ? hrs(e) : 0, c = !e ? '' : h >= 8 ? 'var(--t4)' : h >= 6 ? 'var(--t3)' : h >= 4 ? 'var(--t2)' : 'var(--t1)'; return `<b title="${fmt(x)}${e ? ' · ' + h + 'h' : isHoliday(x) ? ' · holiday' : ' · not filed'}" style="${c ? `background:${c};border-color:${c}` : isHoliday(x) ? 'opacity:.35' : ''}${x === date ? ';outline:2px solid var(--cla)' : ''}"></b>`; }).join('');
  const x = new Date(), ms = days(`${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-01`, T).map(my).filter(Boolean);
  return `<div class="card"><span class="mut sm">Filing streak</span><div class="big">${st}<small> day${st === 1 ? '' : 's'}</small></div><p class="sm mut">Sundays and holidays don't break it.</p><div class="strip">${strip}</div><p class="sm mut">Last 14 days · darker = more hours</p></div>
   <div class="card"><span class="mut sm">This month</span><div class="big">${+ms.reduce((s, e) => s + hrs(e), 0).toFixed(1)}<small> h</small></div><p class="sm">${ms.length} days filed · ${ms.reduce((s, e) => s + (e.tasks || []).filter(t => t.s === 'Done').length, 0)} tasks done</p></div>
   <div class="card tip"><b>Tip</b><p class="sm">Fill it at the end of each day — it takes two minutes and you'll get an email reminder in the evening if you forget.</p></div>`;
}

// events (delegated once)
document.addEventListener('input', e => {
  if (!e.target.closest('#view .dgrid') || !F) return;
  const r = e.target.closest('.task');
  if (r && e.target.dataset.k) { F.tasks[+r.dataset.i][e.target.dataset.k] = e.target.value; const t = document.getElementById('tot'); if (t) t.textContent = F.tasks.reduce((a, x) => a + (+x.h || 0), 0); }
  else if (e.target.id === 'fWin') F.win = e.target.value; else if (e.target.id === 'fBlock') F.block = e.target.value; else if (e.target.id === 'fPlan') F.plan = e.target.value;
  saveDraft();
});
document.addEventListener('change', e => { if (e.target.id === 'dDate' && e.target.value) { date = e.target.value > today() ? today() : e.target.value; F = null; dirty = false; rerender(); } });
document.addEventListener('click', async e => {
  if (!e.target.closest('#view') || S.view !== 'daily' || !F) return;
  const t = e.target.closest('button'); if (!t) return;
  const rr = () => { dirty = true; rerender(); };
  if (t.dataset.go) { date = t.dataset.go; F = null; dirty = false; rerender(); }
  else if (t.dataset.m) { F.mode = t.dataset.m; saveDraft(); for (const b of document.querySelectorAll('#modes button')) b.setAttribute('aria-pressed', b === t); }
  else if (t.dataset.e) { F.energy = +t.dataset.e; saveDraft(); for (const b of document.querySelectorAll('#energy button')) b.setAttribute('aria-pressed', b === t); }
  else if (t.id === 'addTask') { if (F.tasks.length < 30) F.tasks.push(blank()); rr(); const ins = document.querySelectorAll('.task [data-k=t]'); ins[ins.length - 1]?.focus(); }
  else if (t.dataset.del != null) { F.tasks.splice(+t.dataset.del, 1); if (!F.tasks.length) F.tasks.push(blank()); saveDraft(); rr(); }
  else if (t.id === 'reuse' || t.id === 'fromPlan') {
    const prev = workdaysBack(2, addD(date, -1))[0], pe = my(prev); if (!pe) return;
    const add = t.id === 'reuse' ? (pe.tasks || []).map(x => ({ t: x.t, c: x.c, h: x.h, s: 'Done' })) : pe.plan.split(/\n|;|,(?=\s*[A-Z])/).map(s => s.trim()).filter(Boolean).slice(0, 10).map(s => ({ ...blank(), t: s.slice(0, 200) }));
    F.tasks = [...F.tasks.filter(x => String(x.t).trim()), ...add].slice(0, 30); saveDraft(); rr(); toast('Added — adjust hours and status, then file.');
  }
  else if (t.id === 'saveBtn') {
    const m = document.getElementById('saveMsg');
    const tasks = F.tasks.filter(x => String(x.t).trim()).map(x => ({ t: String(x.t).trim().slice(0, 200), c: x.c, h: Math.max(0, Math.min(16, +x.h || 0)), s: x.s }));
    if (!tasks.length) { m.textContent = 'Add at least one task first.'; return; }
    t.disabled = true; m.textContent = 'Filing…';
    const d = { emp: S.me.emp, uid: S.uid, date: F.date, mode: F.mode, tasks, win: String(F.win || '').trim().slice(0, 600), block: String(F.block || '').trim().slice(0, 600), plan: String(F.plan || '').trim().slice(0, 600), energy: +F.energy || 3, at: Date.now() };
    try {
      await setDoc(D('days', F.date), { [S.me.emp]: d }, { merge: true });
      try { localStorage.removeItem(`snbp-draft-${S.me.emp}-${F.date}`); } catch (_) {}
      (S.days[F.date] || (S.days[F.date] = {}))[S.me.emp] = d;
      const next = missingDays().find(x => x !== F.date);
      dirty = false; F = null; toast(next ? `Filed! You still have ${fmt(next)} to fill.` : 'Filed. Good work today!'); rerender();
    } catch (x) { t.disabled = false; m.textContent = 'Could not save: ' + errMsg(x); }
  }
});
let rerender = () => {};
export function bindRerender(fn) { rerender = fn; }
