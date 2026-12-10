// Team activity — the dashboard by date, person and department. HODs start on their department.
import { S, esc, today, addD, parse, fmt, days, hrs, hasBlock, entry, activeStaff, byEmp, nameOf, av, isHoliday, lvlShort, isHod, isApprover, setting, showId } from '../core.js';
import { ensureDays } from '../data.js';

const F = { period: 'day', date: null, dept: null, person: 'all', q: '' };
let lastEnts = [];
const range = () => { const d = F.date; if (F.period === 'day') return [d, d]; if (F.period === 'week') return [addD(d, -6), d]; const x = parse(d); const y = x.getFullYear(), m = x.getMonth(); const p = n => String(n).padStart(2, '0'); return [`${y}-${p(m + 1)}-01`, `${y}-${p(m + 1)}-${p(new Date(y, m + 1, 0).getDate())}`]; };
const matches = e => { if (!F.q) return true; const q = F.q.toLowerCase(); return [e.win, e.block, e.plan, ...(e.tasks || []).map(t => t.t + ' ' + t.c)].join(' ').toLowerCase().includes(q); };

export default {
  render(el) {
    const T = today(); if (!F.date) F.date = T; if (F.dept === null) F.dept = isHod(S.me) && !isApprover(S.me) && S.me.dept ? S.me.dept : 'all';
    const [a, z] = range(); ensureDays([a, addD(F.date, -27)].sort()[0], [z, F.date].sort()[1]);
    const act = activeStaff(), depts = [...new Set(act.map(s => s.dept).filter(Boolean))].sort();
    if (F.dept !== 'all' && !depts.includes(F.dept)) F.dept = 'all';
    const inDept = act.filter(s => F.dept === 'all' || s.dept === F.dept);
    if (F.person !== 'all' && !inDept.some(s => s.emp === F.person)) F.person = 'all';
    const ids = inDept.filter(s => F.person === 'all' || s.emp === F.person).map(s => s.emp);
    const ds = days(a, z).filter(d => d <= T);
    const ents = []; for (const id of ids) for (const d of ds) { const e = entry(id, d); if (e && matches(e)) ents.push({ id, ...e }); }
    lastEnts = ents;
    const H = ents.reduce((s, e) => s + hrs(e), 0), done = ents.reduce((s, e) => s + (e.tasks || []).filter(t => t.s === 'Done').length, 0), bl = ents.filter(hasBlock), en = ents.length ? ents.reduce((s, e) => s + (+e.energy || 0), 0) / ents.length : 0;
    const slots = ids.length * ds.filter(d => !isHoliday(d)).length, miss = F.period === 'day' ? ids.filter(id => !entry(id, F.date)) : [];
    const head = !ids.length ? 'No one in this view yet.' : F.period === 'day'
      ? `${ids.length - miss.length} of ${ids.length} ${ids.length === 1 ? 'person' : 'people'} filed — ${+H.toFixed(1)} hours logged, ${bl.length} blocker${bl.length === 1 ? '' : 's'} raised.`
      : `${slots ? Math.round(ents.length / slots * 100) : 0}% of working days filed — ${+H.toFixed(1)} hours across ${ents.length} entries.`;
    const gd = days(addD(F.date, -27), F.date);
    const maxH = Math.max(8, ...ids.map(id => ds.reduce((s, d) => s + (entry(id, d) ? hrs(entry(id, d)) : 0), 0)));
    const cat = {}; for (const e of ents) for (const t of e.tasks || []) cat[t.c] = (cat[t.c] || 0) + (+t.h || 0); const cm = Math.max(1, ...Object.values(cat));
    const by = {}; for (const e of ents) { const o = by[e.id] || (by[e.id] = { h: 0, d: 0 }); o.h += hrs(e); o.d += (e.tasks || []).filter(t => t.s === 'Done').length; }
    const top = k => Object.entries(by).sort((x, y) => y[1][k] - x[1][k])[0]; const th = top('h'), td = top('d');
    const q = (e, txt, c) => `<blockquote class="${c}">${esc(txt)}<cite>${esc(nameOf(e.id))} · ${fmt(e.date)}</cite></blockquote>`;
    const W = ents.filter(e => e.win).sort((x, y) => y.date.localeCompare(x.date)).slice(0, 6);
    const B = bl.slice().sort((x, y) => y.date.localeCompare(x.date)).slice(0, 6);
    const FE = ents.slice().sort((x, y) => y.date.localeCompare(x.date) || nameOf(x.id).localeCompare(nameOf(y.id)));
    el.innerHTML = `
    <div class="vhead"><div><h1>Team activity</h1><p class="mut">${F.period === 'day' ? fmt(a, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : fmt(a) + ' – ' + fmt(z)}${F.dept !== 'all' ? ' · ' + esc(F.dept) : ''}</p></div>
      <div class="row"><button id="csvBtn">Download CSV</button><button id="printBtn">Print</button></div></div>
    <div class="ctl card">
      <div><label>Period</label><div class="seg" id="per">${['day', 'week', 'month'].map(p => `<button data-p="${p}" aria-pressed="${F.period === p}">${p[0].toUpperCase() + p.slice(1)}</button>`).join('')}</div></div>
      <div><label for="tDate">Date</label><input type="date" id="tDate" max="${T}" value="${F.date}"></div>
      <div><label for="tDept">Department</label><select id="tDept"><option value="all">All departments</option>${depts.map(d => `<option${d === F.dept ? ' selected' : ''}>${esc(d)}</option>`).join('')}</select></div>
      <div><label for="tPerson">Person</label><select id="tPerson"><option value="all">Everyone</option>${inDept.map(s => `<option value="${esc(s.emp)}"${s.emp === F.person ? ' selected' : ''}>${esc(s.name)}</option>`).join('')}</select></div>
      <div><label for="tQ">Search work</label><input id="tQ" type="search" value="${esc(F.q)}" placeholder="Lecture, admission, blocker…"></div>
    </div>
    <h2 class="headline">${esc(head)}</h2>
    ${miss.length ? `<p class="miss"><b>Still to file:</b> ${miss.map(id => esc(nameOf(id))).join(', ')}</p>` : F.period === 'day' && ids.length ? '<p class="miss ok">Everyone has filed.</p>' : ''}
    <div class="kpis">${[[`${ents.length}${F.period === 'day' ? ' / ' + ids.length : ''}`, 'Entries filed'], [+H.toFixed(1) + ' h', 'Hours logged'], [done, 'Tasks done'], [bl.length, 'Blockers raised'], [en ? en.toFixed(1) + ' / 5' : '—', 'Average energy']].map(k => `<div><b>${esc(k[0])}</b><span>${k[1]}</span></div>`).join('')}</div>
    <div class="card" style="margin-top:20px"><div class="row" style="justify-content:space-between"><h2>Rhythm of the last 28 days</h2><span class="sm mut">Tap a cell to open that day</span></div>
      <div class="scroll"><div class="rg" style="grid-template-columns:minmax(110px,170px) repeat(28,minmax(18px,1fr))">
      <span></span>${gd.map(d => `<span class="dh${isHoliday(d) ? ' we' : ''}">${parse(d).getDate()}</span>`).join('')}
      ${ids.map(id => `<span class="nm" title="${esc(nameOf(id))}">${esc(nameOf(id))}</span>` + gd.map(d => { const e = entry(id, d), h = e ? hrs(e) : 0, c = e ? (h >= 8 ? 'h4' : h >= 6 ? 'h3' : h >= 4 ? 'h2' : 'h1') : ''; return `<button class="${c}${e && hasBlock(e) ? ' bl' : ''}${d === F.date ? ' sel' : ''}" data-id="${esc(id)}" data-d="${d}" title="${esc(nameOf(id))} · ${fmt(d)} · ${e ? h + 'h' : 'not filed'}" aria-label="${esc(nameOf(id))}, ${fmt(d)}: ${e ? h + ' hours' : 'not filed'}"></button>`; }).join('')).join('')}
      </div></div></div>
    <div class="two">
      <div><h2>${F.period === 'day' ? 'Who filed' : 'Each person'}</h2><div class="ppl">${ids.map(id => { const st = byEmp(id), es = ds.map(d => entry(id, d)).filter(Boolean), h = es.reduce((s, e) => s + hrs(e), 0), e1 = F.period === 'day' ? es[0] : null;
        return `<div class="pc${es.length ? '' : ' no'}"><div class="ph">${av(id, nameOf(id))}<div><b>${esc(nameOf(id))}</b><span class="sm mut">${esc(st.role || lvlShort(st))}</span></div></div>
        ${es.length ? `<div class="bar"><i style="width:${Math.min(100, h / maxH * 100)}%"></i></div><div class="sm"><b>${+h.toFixed(1)} h</b> · ${es.reduce((s, x) => s + (x.tasks || []).length, 0)} tasks${F.period !== 'day' ? ` · ${es.length} days` : ''}</div>${e1 ? `<div class="sm mut">${esc((e1.tasks || []).map(t => t.t).slice(0, 2).join(' · '))}</div>` : ''}${es.some(hasBlock) ? '<span class="tag cl">Blocker</span>' : ''}` : `<div class="sm" style="color:var(--cla);font-weight:600">${F.period === 'day' ? 'Not filed yet' : 'Nothing filed'}</div>`}</div>`; }).join('')}</div></div>
      <div class="stk"><div class="card"><h2>Where the hours went</h2>${Object.keys(cat).length ? Object.entries(cat).sort((x, y) => y[1] - x[1]).map(([c, h]) => `<div class="hb"><span>${esc(c)}</span><div class="bar"><i style="width:${h / cm * 100}%"></i></div><span>${+h.toFixed(1)} h</span></div>`).join('') : '<p class="mut sm">No hours in this period.</p>'}</div>
        <div class="card"><h2>Stars of the period</h2>${th ? `<div class="ph" style="margin-top:12px">${av(th[0], nameOf(th[0]))}<div><span class="sm mut">Most hours</span><b>${esc(nameOf(th[0]))} · ${+th[1].h.toFixed(1)} h</b></div></div><div class="ph" style="margin-top:12px">${av(td[0], nameOf(td[0]))}<div><span class="sm mut">Most tasks done</span><b>${esc(nameOf(td[0]))} · ${td[1].d}</b></div></div>` : '<p class="mut sm">Stars appear once entries come in.</p>'}</div></div>
    </div>
    <div class="two"><div class="wins"><h2>Highlights</h2>${W.length ? W.map(e => q(e, e.win, '')).join('') : '<p class="mut sm">No wins written in this period.</p>'}</div>
      <div class="wins"><h2>Blockers needing help</h2>${B.length ? B.map(e => q(e, e.block || 'Blocked: ' + (e.tasks || []).filter(t => t.s === 'Blocked').map(t => t.t).join(', '), 'b')).join('') : '<p class="mut sm">Nothing blocked. Clear road.</p>'}</div></div>
    <h2 style="margin-top:32px">Full entries (${FE.length})</h2>
    ${FE.length ? FE.slice(0, 60).map(e => `<div class="ent card"><div class="ph">${av(e.id, nameOf(e.id))}<div><b>${esc(nameOf(e.id))}</b><span class="sm mut">${fmt(e.date)} · ${esc(e.mode || '')} · ${+hrs(e).toFixed(1)} h · energy ${esc(e.energy)}/5</span></div></div>
      <table class="stack"><thead><tr><th>Task</th><th>Type</th><th>Status</th><th class="n">Hours</th></tr></thead><tbody>${(e.tasks || []).map(t => `<tr><td>${esc(t.t)}</td><td>${esc(t.c)}</td><td>${t.s === 'Blocked' ? '<span class="tag cl">Blocked</span>' : t.s === 'Done' ? '<span class="tag tl">Done</span>' : '<span class="tag">In progress</span>'}</td><td class="n">${esc(t.h)}</td></tr>`).join('')}</tbody></table>
      <div class="meta"><div><b>Win</b>${esc(e.win || '—')}</div><div><b>Blockers</b>${esc(e.block || '—')}</div><div><b>Tomorrow</b>${esc(e.plan || '—')}</div></div></div>`).join('') + (FE.length > 60 ? '<p class="mut sm">Showing the latest 60. Narrow the filters or download the CSV for all.</p>' : '') : '<p class="mut">No entries match these filters.</p>'}`;
  }
};
const rr = () => { const m = window.__erpRender; m && m(); };
document.addEventListener('click', e => {
  if (S.view !== 'team' || !e.target.closest('#view')) return;
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.p) { F.period = b.dataset.p; rr(); }
  else if (b.dataset.d && b.dataset.id) { F.date = b.dataset.d; F.person = b.dataset.id; F.period = 'day'; rr(); }
  else if (b.id === 'printBtn') window.print();
  else if (b.id === 'csvBtn') csv();
});
document.addEventListener('change', e => {
  if (S.view !== 'team') return;
  if (e.target.id === 'tDate' && e.target.value) { F.date = e.target.value > today() ? today() : e.target.value; rr(); }
  if (e.target.id === 'tDept') { F.dept = e.target.value; F.person = 'all'; rr(); }
  if (e.target.id === 'tPerson') { F.person = e.target.value; rr(); }
});
let qT; document.addEventListener('input', e => { if (S.view === 'team' && e.target.id === 'tQ') { F.q = e.target.value.trim(); clearTimeout(qT); qT = setTimeout(() => { rr(); const i = document.getElementById('tQ'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 300); } });
function csv() {
  const cq = v => { v = String(v ?? ''); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  const rows = [['Date', 'Name', 'Employee ID', 'Designation', 'Department', 'Worked from', 'Task', 'Type', 'Status', 'Hours', 'Energy (1-5)', 'Win', 'Blockers', 'Plan for tomorrow']];
  for (const e of lastEnts.slice().sort((x, y) => x.date.localeCompare(y.date))) { const st = byEmp(e.id); for (const t of e.tasks || []) rows.push([e.date, nameOf(e.id), showId(st), st.role, st.dept, e.mode, t.t, t.c, t.s, t.h, e.energy, e.win, e.block, e.plan]); }
  const [a, z] = range(), blob = new Blob(['﻿' + rows.map(r => r.map(cq).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const l = document.createElement('a'); l.href = URL.createObjectURL(blob); l.download = `${setting('orgName')}-daily-activity_${a}_to_${z}.csv`; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(l.href), 5000);
}
