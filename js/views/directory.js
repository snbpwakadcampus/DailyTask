// Directory — everyone at the institute, by level and department.
import { S, esc, activeStaff, lvlOf, lvlName, LEVELS, av, showId, realEmail } from '../core.js';

const F = { q: '', dept: 'all', lvl: 'all' };
export default {
  render(el) {
    const all = activeStaff(), depts = [...new Set(all.map(s => s.dept).filter(Boolean))].sort();
    const list = all.filter(s => (F.dept === 'all' || s.dept === F.dept) && (F.lvl === 'all' || lvlOf(s) === F.lvl)
      && (!F.q || [s.name, s.role, s.dept, showId(s), s.email].join(' ').toLowerCase().includes(F.q.toLowerCase())))
      .sort((a, b) => LEVELS.findIndex(l => l.k === lvlOf(a)) - LEVELS.findIndex(l => l.k === lvlOf(b)) || (a.name || '').localeCompare(b.name || ''));
    el.innerHTML = `<div class="vhead"><div><h1>Staff directory</h1><p class="mut">${all.length} people · ${depts.length} departments</p></div></div>
    <div class="ctl card"><div><label for="dirQ">Search</label><input id="dirQ" type="search" value="${esc(F.q)}" placeholder="Name, designation, ID…"></div>
      <div><label for="dirDept">Department</label><select id="dirDept"><option value="all">All</option>${depts.map(d => `<option${d === F.dept ? ' selected' : ''}>${esc(d)}</option>`).join('')}</select></div>
      <div><label for="dirLvl">Level</label><select id="dirLvl"><option value="all">All levels</option>${LEVELS.map(l => `<option value="${l.k}"${l.k === F.lvl ? ' selected' : ''}>${l.n}</option>`).join('')}</select></div></div>
    <div class="dir">${list.map(s => `<div class="card person">${av(s.emp, s.name, 52)}<div><b>${esc(s.name)}</b><span>${esc(s.role || '')}</span><span class="sm mut">${esc(s.dept || '')} · ${esc(lvlName(s))}</span>
      <span class="sm">${realEmail(s) ? `<a href="mailto:${esc(s.email)}">${esc(s.email)}</a>` : ''}${s.phone ? ` · <a href="tel:${esc(s.phone)}">${esc(s.phone)}</a>` : ''}</span></div></div>`).join('') || '<p class="mut">No one matches.</p>'}</div>`;
  }
};
const rr = () => window.__erpRender && window.__erpRender();
let qT;
document.addEventListener('input', e => { if (e.target.id === 'dirQ') { F.q = e.target.value.trim(); clearTimeout(qT); qT = setTimeout(() => { rr(); const i = document.getElementById('dirQ'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 250); } });
document.addEventListener('change', e => { if (e.target.id === 'dirDept') { F.dept = e.target.value; rr(); } if (e.target.id === 'dirLvl') { F.lvl = e.target.value; rr(); } });
