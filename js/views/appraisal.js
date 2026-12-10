// Performance appraisal — staff self-appraisal → HOD review → Principal final, with figures pulled from the ERP.
import { getDoc, getDocs, setDoc, query, where, documentId, collection, addDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, db, S, esc, setting, today, days, isHoliday, hrs, lvlOf, lvlName, isApprover, isHod, isLead, activeStaff, byUid, av, toast, errMsg, virtual } from '../core.js';
import { attendanceOf, sessions } from '../academics.js';

const CRIT = [['punctuality', 'Punctuality & discipline'], ['quality', 'Teaching / work quality'], ['students', 'Student engagement & service'], ['team', 'Teamwork & communication'], ['initiative', 'Initiative & innovation'], ['admin', 'Administrative contribution']];
const SELF = [
  ['Teaching', [['planned', 'Lectures planned', 'number'], ['conducted', 'Lectures conducted', 'number'], ['resultPct', 'Result % in your subjects', 'number'], ['methods', 'Innovative teaching methods used', 'textarea']]],
  ['Research & development', [['papers', 'Papers published (list)', 'textarea'], ['conferences', 'Conferences / seminars presented', 'textarea'], ['fdps', 'FDPs / workshops / courses attended', 'textarea'], ['books', 'Books, patents, projects, grants', 'textarea']]],
  ['Institutional contribution', [['committees', 'Committees and responsibilities', 'textarea'], ['events', 'Events organised / coordinated', 'textarea'], ['mentoring', 'Student mentoring and support', 'textarea'], ['achieve', 'Key achievements this year', 'textarea']]]
];
const GR = [[4.5, 'Outstanding'], [3.75, 'Very good'], [3, 'Good'], [2, 'Satisfactory'], [0, 'Needs improvement']];
const gradeOf = s => (GR.find(g => s >= g[0]) || GR[GR.length - 1])[1];
const STATUS = { draft: ['Draft', ''], submitted: ['With HOD', 'wip'], reviewed: ['With Principal', 'wip'], final: ['Finalised', 'tl'] };
const ayRange = ay => { const y = +String(ay).slice(0, 4); return [`${y}-06-01`, `${y + 1}-05-31`]; };
const F = { tab: '', ay: '', open: '' };
let mine = null, mineKey = '', list = [], listKey = '', metrics = null, metricsKey = '', dirty = false, busy = false;

async function loadMine() { const k = S.uid + F.ay; if (mineKey === k) return; mineKey = k; try { const s = await getDoc(D('appraisals', `${S.uid}_${F.ay}`)); mine = s.exists() ? s.data() : null; } catch (_) { mine = null; } rr(); }
async function loadList() {
  const k = F.ay + S.cid; if (listKey === k) return; listKey = k;
  try { const q = isApprover(S.me) ? query(C('appraisals'), where('ay', '==', F.ay)) : query(C('appraisals'), where('dept', '==', S.me.dept || '')); list = (await getDocs(q)).docs.map(d => ({ id: d.id, ...d.data() })).filter(a => a.ay === F.ay); } catch (_) { list = []; }
  rr();
}
async function loadMetrics(uid) {
  const s = byUid(uid), k = uid + F.ay; if (metricsKey === k) return metrics; metricsKey = k;
  const [lo, hi0] = ayRange(F.ay), hi = hi0 > today() ? today() : hi0;
  try {
    const [dsn, att] = await Promise.all([getDocs(query(C('days'), where(documentId(), '>=', lo), where(documentId(), '<=', hi))), attendanceOf(S.classes.filter(c => (c.subjects || []).some(x => x.faculty === uid)).map(c => c.id)).catch(() => [])]);
    const ents = dsn.docs.map(d => d.data()[s.emp]).filter(Boolean);
    const lv = S.leaves.filter(l => l.uid === uid && l.status === 'approved' && l.from <= hi0 && l.to >= lo);
    metrics = { daysFiled: ents.length, workDays: days(lo, hi).filter(d => !isHoliday(d)).length, hours: Math.round(ents.reduce((a, e) => a + hrs(e), 0)), leaveDays: lv.reduce((a, l) => a + (+l.days || 0), 0), lectures: sessions(att).filter(x => x.by === uid && x.date >= lo && x.date <= hi).length, at: Date.now() };
  } catch (_) { metrics = null; }
  rr(); return metrics;
}
const rr = () => window.__erpRender && window.__erpRender();
const stars = (name, val, dis) => `<div class="stars" role="radiogroup" aria-label="${esc(name)}">${[1, 2, 3, 4, 5].map(n => `<button type="button" role="radio" aria-checked="${+val === n}" data-star="${esc(name)}" data-n="${n}" class="${+val >= n ? 'on' : ''}"${dis ? ' disabled' : ''} aria-label="${n} of 5">★</button>`).join('')}</div>`;
const avg = r => { const v = CRIT.map(c => +((r || {})[c[0]] || 0)).filter(Boolean); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length * 100) / 100 : 0; };
const metricsHtml = m => m ? `<div class="rtiles">${[[`${m.daysFiled}/${m.workDays}`, 'Days activity filed'], [m.hours + ' h', 'Hours logged'], [m.lectures, 'Lectures recorded'], [m.leaveDays, 'Leave days']].map(([v, l]) => `<div class="rt"><b>${v}</b><span>${l}</span></div>`).join('')}</div><p class="sm mut">Pulled automatically from the ERP for ${esc(F.ay)}.</p>` : '<p class="sm mut">Collecting figures from the ERP…</p>';

export default {
  keep: () => dirty || busy,
  render(el) {
    if (!F.ay) F.ay = setting('academicYear');
    const reviewer = isApprover(S.me) || isHod(S.me);
    if (!F.tab) F.tab = virtual() ? 'review' : 'mine';
    if (F.tab === 'mine') { loadMine(); loadMetrics(S.uid); }
    if (F.tab !== 'mine' && reviewer) loadList();
    const todo = list.filter(a => a.uid !== S.uid && ((isHod(S.me) && !isApprover(S.me) && a.status === 'submitted') || (isApprover(S.me) && ['submitted', 'reviewed'].includes(a.status))));
    el.innerHTML = `<div class="vhead"><div><h1>Performance appraisal</h1><p class="mut">Yearly appraisal: self-assessment → HOD review → Principal's final rating.</p></div>
      <div class="row"><label for="apAy" class="sm" style="margin:0">Year</label><input id="apAy" value="${esc(F.ay)}" style="width:110px" maxlength="9"></div></div>
    <div class="tabs">${[...(virtual() ? [] : [['mine', 'My appraisal']]), ...(reviewer ? [['review', `To review${todo.length ? ` <b class="nb">${todo.length}</b>` : ''}`], ['all', 'Overview']] : [])].map(([k, t]) => `<button data-aptab="${k}" aria-selected="${F.tab === k}">${t}</button>`).join('')}</div>
    ${F.tab === 'mine' ? myForm() : F.open ? reviewForm(list.find(a => a.id === F.open)) : F.tab === 'review' ? listHtml(todo, true) : overview()}`;
  }
};
function myForm() {
  const a = mine || { status: 'draft', self: { ratings: {} } }, ro = a.status !== 'draft', sf = a.self || {};
  return `<div class="card aphead"><div class="ph">${av(S.me.emp, S.me.name, 48)}<div><b>${esc(S.me.name)}</b><span class="sm mut">${esc(S.me.role || '')} · ${esc(S.me.dept || '')}</span></div></div><span class="tag ${STATUS[a.status][1]}">${STATUS[a.status][0]}</span></div>
   <div class="card"><h2>From the ERP</h2>${metricsHtml(metrics)}</div>
   <form id="apForm" class="card">
    ${SELF.map(([sec, fs]) => `<fieldset><legend>${sec}</legend><div class="fgrid">${fs.map(([k, l, t]) => `<div class="${t === 'textarea' ? 'wide' : ''}"><label for="ap_${k}">${l}</label>${t === 'textarea' ? `<textarea id="ap_${k}" data-ap="${k}" rows="2" maxlength="1000"${ro ? ' disabled' : ''}>${esc(sf[k] || '')}</textarea>` : `<input id="ap_${k}" data-ap="${k}" type="${t}" min="0" value="${esc(sf[k] ?? '')}"${ro ? ' disabled' : ''}>`}</div>`).join('')}</div></fieldset>`).join('')}
    <fieldset><legend>Rate yourself (1–5)</legend><div class="crit">${CRIT.map(([k, l]) => `<div class="critrow"><span>${l}</span>${stars('self.' + k, (sf.ratings || {})[k], ro)}</div>`).join('')}</div></fieldset>
    <fieldset><legend>Summary</legend><textarea data-ap="summary" rows="3" maxlength="1000" placeholder="Your year in a few lines: strengths, what you'd like to improve, support you need."${ro ? ' disabled' : ''}>${esc(sf.summary || '')}</textarea></fieldset>
    ${a.hod ? `<fieldset><legend>HOD review · ${esc(a.hod.byName)}</legend><p>Average <b>${avg(a.hod.ratings)}/5</b></p><p class="remark">${esc(a.hod.remarks || '')}</p></fieldset>` : ''}
    ${a.final ? `<fieldset><legend>Final rating · ${esc(a.final.byName)}</legend><p class="verdict"><b>${a.final.score}/5 · ${esc(a.final.grade)}</b><span>${esc(a.final.remarks || '')}</span></p></fieldset>` : ''}
    ${ro ? '' : '<div class="save sticky"><button type="button" class="pri" data-apsave="submit">Submit for review</button><button type="button" data-apsave="draft">Save draft</button><span class="sm mut">After submitting you can\'t edit it.</span></div>'}
   </form>`;
}
function listHtml(arr, todo) {
  if (!arr.length) return `<p class="card mut">${todo ? 'Nothing waiting for your review.' : 'No appraisals yet for ' + esc(F.ay) + '.'}</p>`;
  return `<div class="lvl">${arr.map(a => `<button class="card apcard" data-apopen="${a.id}"><div class="ph">${av(a.emp, a.name, 40)}<div><b>${esc(a.name)}</b><span class="sm mut">${esc(a.dept || '')} · ${esc(lvlName({ level: a.level }))}</span></div></div><span class="tag ${STATUS[a.status][1]}">${STATUS[a.status][0]}</span>${a.final ? `<b class="score">${a.final.score}<small>/5</small></b>` : ''}</button>`).join('')}</div>`;
}
function overview() {
  const scope = activeStaff().filter(s => isApprover(S.me) || s.dept === S.me.dept);
  const by = Object.fromEntries(list.map(a => [a.uid, a]));
  const counts = Object.fromEntries(Object.keys(STATUS).map(k => [k, list.filter(a => a.status === k).length]));
  return `<div class="rtiles" style="margin-bottom:14px"><div class="rt"><b>${scope.length}</b><span>Staff</span></div>${Object.entries(STATUS).map(([k, [t]]) => `<div class="rt"><b>${counts[k] || 0}</b><span>${t}</span></div>`).join('')}<div class="rt"><b>${scope.length - list.length}</b><span>Not started</span></div></div>
   <div class="scroll"><table class="staff"><thead><tr><th>Name</th><th>Department</th><th>Status</th><th class="n">Self</th><th class="n">HOD</th><th class="n">Final</th><th></th></tr></thead><tbody>
   ${scope.map(s => { const a = by[s.id]; return `<tr><td><span class="ph">${av(s.emp, s.name, 30)}${esc(s.name)}</span></td><td>${esc(s.dept || '')}</td><td>${a ? `<span class="tag ${STATUS[a.status][1]}">${STATUS[a.status][0]}</span>` : '<span class="mut">Not started</span>'}</td><td class="n">${a ? avg((a.self || {}).ratings) || '—' : '—'}</td><td class="n">${a && a.hod ? avg(a.hod.ratings) : '—'}</td><td class="n"><b>${a && a.final ? a.final.score + ' · ' + esc(a.final.grade) : '—'}</b></td><td>${a ? `<button data-apopen="${a.id}">Open</button>` : ''}</td></tr>`; }).join('')}
   </tbody></table></div>`;
}
function reviewForm(a) {
  if (!a) return '';
  if (metricsKey !== a.uid + F.ay) loadMetrics(a.uid);
  const sf = a.self || {}, canHod = isHod(S.me) && !isApprover(S.me) && a.status === 'submitted' && a.uid !== S.uid, canFinal = isApprover(S.me) && ['submitted', 'reviewed'].includes(a.status) && a.uid !== S.uid;
  const sug = Math.round(((avg(sf.ratings) || 0) * 0.3 + (avg((a.hod || {}).ratings) || avg(sf.ratings) || 0) * 0.7) * 10) / 10;
  return `<button data-apopen="" class="link">← Back</button>
   <div class="card aphead"><div class="ph">${av(a.emp, a.name, 52)}<div><h2>${esc(a.name)}</h2><span class="sm mut">${esc(a.dept || '')} · ${esc(F.ay)}</span></div></div><span class="tag ${STATUS[a.status][1]}">${STATUS[a.status][0]}</span></div>
   <div class="card"><h2>From the ERP</h2>${metricsHtml(metrics)}</div>
   <div class="card">${SELF.map(([sec, fs]) => `<h3>${sec}</h3><dl class="dl">${fs.map(([k, l]) => `<div><dt>${l}</dt><dd>${esc(sf[k] || '—')}</dd></div>`).join('')}</dl>`).join('')}
    <h3>Self-rating · ${avg(sf.ratings)}/5</h3><div class="crit">${CRIT.map(([k, l]) => `<div class="critrow"><span>${l}</span>${stars('x', (sf.ratings || {})[k], true)}</div>`).join('')}</div>
    ${sf.summary ? `<h3>Summary</h3><p class="remark">${esc(sf.summary)}</p>` : ''}</div>
   ${a.hod ? `<div class="card"><h3>HOD review · ${esc(a.hod.byName)} · ${avg(a.hod.ratings)}/5</h3><div class="crit">${CRIT.map(([k, l]) => `<div class="critrow"><span>${l}</span>${stars('x', (a.hod.ratings || {})[k], true)}</div>`).join('')}</div><p class="remark">${esc(a.hod.remarks || '')}</p></div>` : ''}
   ${a.final ? `<div class="card verdict"><b>${a.final.score}/5 · ${esc(a.final.grade)}</b><span>${esc(a.final.remarks || '')}${a.final.increment ? ' · Recommendation: ' + esc(a.final.increment) : ''}</span></div>` : ''}
   ${canHod ? `<form id="apHod" class="card" data-id="${a.id}"><h2>Your review (HOD)</h2><div class="crit">${CRIT.map(([k, l]) => `<div class="critrow"><span>${l}</span>${stars('hod.' + k, '', false)}</div>`).join('')}</div>
     <label for="apHodRem">Remarks</label><textarea id="apHodRem" rows="3" maxlength="1000" required></textarea><div class="save"><button class="pri">Send to Principal</button></div></form>` : ''}
   ${canFinal ? `<form id="apFinal" class="card" data-id="${a.id}"><h2>Final rating</h2><div class="fgrid"><div><label for="apScore">Final score (1–5)</label><input id="apScore" type="number" min="1" max="5" step="0.1" value="${sug || 3}" required></div>
     <div><label for="apInc">Recommendation</label><select id="apInc"><option>Regular increment</option><option>Special increment</option><option>Promotion recommended</option><option>No increment</option><option>Training needed</option></select></div>
     <div class="wide"><label for="apFinRem">Remarks</label><textarea id="apFinRem" rows="3" maxlength="1000" required></textarea></div></div>
     <p class="sm mut">Suggested score ${sug || '—'} = 30% self-rating + 70% ${a.hod ? 'HOD' : 'self'} rating. Grade follows the score: ${GR.map(g => g[1] + ' ' + g[0] + '+').join(' · ')}.</p><div class="save"><button class="pri">Finalise appraisal</button></div></form>` : ''}`;
}

let ratings = {};
document.addEventListener('click', async e => {
  if (S.view !== 'appraisal') return; const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.aptab) { F.tab = b.dataset.aptab; F.open = ''; rr(); return; }
  if (b.dataset.apopen !== undefined) { F.open = b.dataset.apopen; if (F.open && F.tab === 'mine') F.tab = 'review'; ratings = {}; rr(); window.scrollTo({ top: 0 }); return; }
  if (b.dataset.star) { const [who, k] = b.dataset.star.split('.'); (ratings[who] || (ratings[who] = {}))[k] = +b.dataset.n; dirty = true; for (const x of b.parentElement.children) { x.classList.toggle('on', +x.dataset.n <= +b.dataset.n); x.setAttribute('aria-checked', x === b); } return; }
  if (b.dataset.apsave) {
    const submit = b.dataset.apsave === 'submit', self = { ...(mine?.self || {}), ratings: { ...((mine?.self || {}).ratings || {}), ...(ratings.self || {}) } };
    for (const el of document.querySelectorAll('#apForm [data-ap]')) self[el.dataset.ap] = el.type === 'number' ? (el.value === '' ? '' : +el.value) : el.value.trim();
    if (submit && CRIT.some(c => !self.ratings[c[0]])) { toast('Rate yourself on every point before submitting.', true); return; }
    busy = true; b.disabled = true;
    try {
      const m = metrics || await loadMetrics(S.uid);
      const rec = { uid: S.uid, emp: S.me.emp, name: S.me.name, dept: S.me.dept || '', level: lvlOf(S.me), ay: F.ay, status: submit ? 'submitted' : 'draft', self, metrics: m || null, updatedAt: Date.now(), ...(mine ? {} : { createdAt: Date.now() }) };
      if (!mine) await setDoc(D('appraisals', `${S.uid}_${F.ay}`), { ...rec, status: 'draft' });
      await setDoc(D('appraisals', `${S.uid}_${F.ay}`), rec, { merge: true });
      if (submit) { const hods = activeStaff().filter(s => (lvlOf(s) === 'hod' && s.dept === S.me.dept) || (!activeStaff().some(h => lvlOf(h) === 'hod' && h.dept === S.me.dept) && lvlOf(s) === 'principal')).map(s => s.id).filter(id => id !== S.uid); for (const u of hods.slice(0, 5)) await addDoc(collection(db, 'outbox'), { kind: 'appraisal', toUid: u, cid: S.cid, data: { name: S.me.name, ay: F.ay }, at: Date.now() }).catch(() => {}); }
      mineKey = ''; dirty = false; ratings = {}; toast(submit ? 'Appraisal submitted to your HOD.' : 'Draft saved.');
    } catch (x) { toast(errMsg(x), true); }
    busy = false; b.disabled = false; rr();
  }
});
document.addEventListener('change', e => { if (S.view === 'appraisal' && e.target.id === 'apAy') { F.ay = e.target.value.trim(); mineKey = listKey = metricsKey = ''; F.open = ''; rr(); } });
document.addEventListener('input', e => { if (S.view === 'appraisal' && e.target.closest('#apForm,#apHod,#apFinal')) dirty = true; });
document.addEventListener('submit', async e => {
  if (S.view !== 'appraisal' || !['apHod', 'apFinal'].includes(e.target.id)) return; e.preventDefault();
  const id = e.target.dataset.id, a = list.find(x => x.id === id); if (!a) return;
  busy = true;
  try {
    if (e.target.id === 'apHod') {
      const r = ratings.hod || {}; if (CRIT.some(c => !r[c[0]])) { toast('Rate every point.', true); busy = false; return; }
      await setDoc(D('appraisals', id), { status: 'reviewed', hod: { ratings: r, remarks: document.getElementById('apHodRem').value.trim(), by: S.uid, byName: S.me.name, at: Date.now() }, updatedAt: Date.now() }, { merge: true });
      toast('Review sent to the Principal.');
    } else {
      const score = Math.min(5, Math.max(1, Math.round(+document.getElementById('apScore').value * 10) / 10));
      await setDoc(D('appraisals', id), { status: 'final', final: { score, grade: gradeOf(score), remarks: document.getElementById('apFinRem').value.trim(), increment: document.getElementById('apInc').value, by: S.uid, byName: S.me.name, at: Date.now() }, updatedAt: Date.now() }, { merge: true });
      await addDoc(collection(db, 'outbox'), { kind: 'appraisal', toUid: a.uid, cid: S.cid, data: { name: a.name, ay: F.ay, final: true, score, grade: gradeOf(score) }, at: Date.now() }).catch(() => {});
      toast(`Appraisal finalised: ${score}/5 · ${gradeOf(score)}.`);
    }
    listKey = ''; F.open = ''; dirty = false; ratings = {};
  } catch (x) { toast(errMsg(x), true); }
  busy = false; rr();
});
