// Reports — build a printable student report for parents, or a staff performance report, by ticking what to include.
import { getDocs, getDoc, query, where, documentId } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, D, S, esc, fmt, today, addD, setting, activeStaff, byUid, lvlName, lvlOf, isApprover, isHod, isLead, hrs, hasBlock, isHoliday, days, av, toast, errMsg, showId } from '../core.js';
import { className, classById, studentsOf, attendanceOf, examsOf, sessions, pct, grade, examTypes, examName, bar } from '../academics.js';

const SINC = [['details', 'Student details', 1], ['parent', 'Parent / guardian details', 1], ['attSum', 'Attendance summary', 1], ['attSub', 'Attendance by subject', 1], ['attMonth', 'Attendance by month', 1], ['marks', 'Marks by exam', 1], ['result', 'Overall result & grade', 1], ['remarks', "Teacher's remarks", 0], ['sign', 'Signature lines', 1]];
const TINC = [['profile', 'Staff details', 1], ['activity', 'Daily activity summary', 1], ['leave', 'Leave taken', 1], ['teaching', 'Teaching load', 1], ['attRec', 'Lectures recorded (attendance)', 1], ['appraisal', 'Performance appraisal', 1], ['remarks', 'Remarks', 0], ['sign', 'Signature lines', 1]];
const F = { tab: 'student', cls: '', sid: '', mode: 'year', sems: [], ay: '', from: '', to: '', inc: Object.fromEntries(SINC.map(x => [x[0], !!x[2]])), tinc: Object.fromEntries(TINC.map(x => [x[0], !!x[2]])), uid: '', tmode: 'months', remarks: '' };
let roll = [], rollFor = '', out = '', busy = false;
const ym = d => d.slice(0, 7);
const monthName = m => new Date(m + '-15').toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
const ayRange = ay => { const y = +String(ay).slice(0, 4); return y ? [`${y}-06-01`, `${y + 1}-05-31`] : ['0000', '9999']; };

export default {
  keep: () => busy,
  render(el) {
    const pre = sessionStorage.getItem('snbp-report-student');
    if (pre) { sessionStorage.removeItem('snbp-report-student'); try { const p = JSON.parse(pre); F.tab = 'student'; F.cls = p.classId; F.sid = p.id; rollFor = ''; out = ''; } catch (_) {} }
    if (!F.cls) F.cls = (S.classes[0] || {}).id || '';
    if (F.cls && rollFor !== F.cls) { rollFor = F.cls; studentsOf(F.cls).then(r => { roll = r; if (!r.some(s => s.id === F.sid)) F.sid = (r[0] || {}).id || ''; window.__erpRender && window.__erpRender(); }).catch(() => {}); }
    if (!F.from) { F.to = ym(today()); F.from = ym(addD(today(), -150)); }
    if (!F.ay) F.ay = setting('academicYear');
    if (!F.uid) F.uid = S.me.virtual ? (activeStaff()[0] || {}).id || '' : S.uid;
    el.innerHTML = `<div class="vhead noprint"><div><h1>Reports</h1><p class="mut">Tick what to include, choose the period, and generate a report you can show or print for parents and management.</p></div>
      <div class="tabs">${[['student', 'Student report'], ['staff', 'Staff report']].map(([k, t]) => `<button data-rtab="${k}" aria-selected="${F.tab === k}">${t}</button>`).join('')}</div></div>
    <div class="rgrid"><form id="rpForm" class="card noprint builder">${F.tab === 'student' ? sBuilder() : tBuilder()}</form>
    <div id="rpOut">${out || `<div class="card empty"><div class="emptyart" aria-hidden="true"><i></i><i></i><i></i></div><p>Your report appears here.</p><p class="sm mut">Pick ${F.tab === 'student' ? 'a student' : 'a staff member'}, tick the sections, then press <b>Generate report</b>.</p></div>`}</div></div>`;
  }
};
function sBuilder() {
  const st = roll.find(s => s.id === F.sid), cls = st ? (st.classes || [st.classId]).map(classById).filter(Boolean) : [];
  const sems = [...new Set(cls.map(c => c.sem))].sort((a, b) => a - b), ays = [...new Set(cls.map(c => c.academicYear).filter(Boolean))].sort().reverse();
  if (ays.length && !ays.includes(F.ay)) F.ay = ays[0];
  return `<h2>1 · Student</h2>
   <div class="fgrid one"><div><label for="rpCls">Class</label><select id="rpCls">${S.classes.map(c => `<option value="${c.id}"${c.id === F.cls ? ' selected' : ''}>${esc(className(c))} (${esc(c.academicYear || '')})</option>`).join('')}</select></div>
   <div><label for="rpSid">Student</label><select id="rpSid">${roll.map(s => `<option value="${s.id}"${s.id === F.sid ? ' selected' : ''}>${esc(s.roll)} · ${esc(s.name)}</option>`).join('') || '<option value="">No students</option>'}</select></div></div>
   <h2>2 · Period</h2>
   <div class="radios">${[['year', 'Academic year'], ['sem', 'Semester(s)'], ['months', 'Month range']].map(([k, t]) => `<label class="chk"><input type="radio" name="rpMode" value="${k}"${F.mode === k ? ' checked' : ''}> ${t}</label>`).join('')}</div>
   ${F.mode === 'year' ? `<select id="rpAy">${(ays.length ? ays : [F.ay]).map(a => `<option${a === F.ay ? ' selected' : ''}>${esc(a)}</option>`).join('')}</select>` : ''}
   ${F.mode === 'sem' ? `<div class="checks">${(sems.length ? sems : [1]).map(n => `<label class="chk"><input type="checkbox" data-sem="${n}"${F.sems.includes(n) || !F.sems.length ? ' checked' : ''}> Sem ${n}</label>`).join('')}</div>` : ''}
   ${F.mode === 'months' ? `<div class="fgrid"><div><label for="rpFrom">From</label><input type="month" id="rpFrom" value="${F.from}"></div><div><label for="rpTo">To</label><input type="month" id="rpTo" value="${F.to}"></div></div>` : ''}
   <h2>3 · Include</h2><div class="checks col">${SINC.map(([k, t]) => `<label class="chk"><input type="checkbox" data-inc="${k}"${F.inc[k] ? ' checked' : ''}> ${t}</label>`).join('')}</div>
   ${F.inc.remarks ? `<textarea id="rpRem" rows="3" maxlength="600" placeholder="e.g. Regular and attentive. Needs to focus on Accounts.">${esc(F.remarks)}</textarea>` : ''}
   <button class="pri big" style="width:100%;margin-top:14px">Generate report</button>`;
}
function tBuilder() {
  const can = activeStaff().filter(s => isApprover(S.me) || (isHod(S.me) && s.dept === S.me.dept) || s.id === S.uid);
  if (!can.some(s => s.id === F.uid)) F.uid = (can[0] || {}).id || '';
  return `<h2>1 · Staff member</h2><select id="rpUid">${can.map(s => `<option value="${s.id}"${s.id === F.uid ? ' selected' : ''}>${esc(s.name)} · ${esc(s.dept || '')}</option>`).join('')}</select>
   <h2>2 · Period</h2><div class="radios">${[['year', 'Academic year'], ['months', 'Month range']].map(([k, t]) => `<label class="chk"><input type="radio" name="rpTMode" value="${k}"${F.tmode === k ? ' checked' : ''}> ${t}</label>`).join('')}</div>
   ${F.tmode === 'year' ? `<input id="rpTAy" value="${esc(F.ay)}" placeholder="2026-27">` : `<div class="fgrid"><div><label for="rpFrom">From</label><input type="month" id="rpFrom" value="${F.from}"></div><div><label for="rpTo">To</label><input type="month" id="rpTo" value="${F.to}"></div></div>`}
   <h2>3 · Include</h2><div class="checks col">${TINC.map(([k, t]) => `<label class="chk"><input type="checkbox" data-tinc="${k}"${F.tinc[k] ? ' checked' : ''}> ${t}</label>`).join('')}</div>
   ${F.tinc.remarks ? `<textarea id="rpRem" rows="3" maxlength="600" placeholder="Remarks">${esc(F.remarks)}</textarea>` : ''}
   <button class="pri big" style="width:100%;margin-top:14px">Generate report</button>`;
}
const head = (title, sub) => `<header class="rhead"><div class="rlogo">${esc((S.college?.short || setting('orgName')).split(/\s+/).map(w => w[0]).join('').slice(0, 3).toUpperCase())}</div><div><b>${esc(S.college?.name || setting('orgName'))}</b><span>${esc(S.college?.city || '')}</span></div><div class="rtitle"><h2>${esc(title)}</h2><span>${esc(sub)}</span></div></header>`;
const tile = (v, l, cls = '') => `<div class="rt ${cls}"><b>${v}</b><span>${l}</span></div>`;
const signs = names => `<div class="signs">${names.map(n => `<div><i></i><span>${n}</span></div>`).join('')}</div>`;

async function genStudent() {
  const st = roll.find(s => s.id === F.sid); if (!st) { toast('Choose a student.', true); return; }
  let ids = (st.classes || [st.classId]).filter(Boolean), lo = '0000-00-00', hi = '9999-12-31', label = '';
  if (F.mode === 'sem') { const want = F.sems.length ? F.sems : ids.map(i => classById(i)?.sem); ids = ids.filter(i => want.includes(classById(i)?.sem)); label = 'Semester ' + [...new Set(want)].sort().join(', '); }
  else if (F.mode === 'year') { ids = ids.filter(i => classById(i)?.academicYear === F.ay); [lo, hi] = ayRange(F.ay); label = 'Academic year ' + F.ay; }
  else { lo = F.from + '-01'; hi = F.to + '-31'; label = monthName(F.from) + ' – ' + monthName(F.to); }
  if (!ids.length) { toast('No classes for this student in that period.', true); return; }
  const [att, exs] = await Promise.all([attendanceOf(ids), examsOf(ids)]);
  const ses = sessions(att).filter(s => s.date >= lo && s.date <= hi);
  const tot = ses.length, pres = ses.filter(s => !s.absent.has(st.id)).length, ap = pct(pres, tot);
  const subj = {}; for (const s of ses) { const o = subj[s.sub] || (subj[s.sub] = { t: 0, p: 0 }); o.t++; if (!s.absent.has(st.id)) o.p++; }
  const mon = {}; for (const s of ses) { const o = mon[ym(s.date)] || (mon[ym(s.date)] = { t: 0, p: 0 }); o.t++; if (!s.absent.has(st.id)) o.p++; }
  const subName = code => { for (const i of ids) { const x = (classById(i)?.subjects || []).find(s => s.code === code); if (x) return x.name; } return code; };
  // marks
  let got = 0, max = 0; const blocks = [];
  for (const ex of exs.filter(e => ids.includes(e.classId)).sort((a, b) => a.sem - b.sem)) {
    const c = classById(ex.classId), subs = (c?.subjects || []).map(s => s.code), types = examTypes().filter(t => ex.m && ex.m[t.code]);
    if (!types.length) continue;
    const rows = subs.map(sc => { let g = 0, m = 0; const cells = types.map(t => { const v = ex.m[t.code] && ex.m[t.code][sc] ? ex.m[t.code][sc][st.id] : undefined; const mx = (ex.max && ex.max[t.code] && ex.max[t.code][sc]) || t.max; if (v === undefined || v === '') return '—'; m += +mx; g += v === 'AB' ? 0 : +v; return v === 'AB' ? 'AB' : `${v}<small>/${mx}</small>`; }); got += g; max += m; return { sc, cells, p: m ? pct(g, m) : null }; }).filter(r => r.p !== null);
    if (rows.length) blocks.push({ c, types, rows });
  }
  const mp = pct(got, max), gr = grade(mp);
  const I = F.inc, low = ap < (+setting('attendanceTarget') || 75);
  out = `<article class="report card">${head('Student progress report', label)}
   <div class="rwho">${av(st.id, st.name, 64)}<div><h3>${esc(st.name)}</h3><p>${esc(className(classById(st.classId)))} · Roll ${esc(st.roll)}${st.prn ? ' · PRN ' + esc(st.prn) : ''}</p></div><span class="sm mut">Generated ${fmt(today(), { day: 'numeric', month: 'long', year: 'numeric' })}</span></div>
   ${I.attSum || I.result ? `<div class="rtiles">${I.attSum ? tile(tot ? ap + '%' : '—', 'Attendance', tot && low ? 'warn' : 'good') + tile(`${pres}/${tot}`, 'Lectures attended') : ''}${I.result ? tile(max ? mp + '%' : '—', 'Marks overall') + tile(max ? gr[1] : '—', max ? gr[2] : 'Grade', max && gr[1] === 'F' ? 'warn' : 'good') : ''}</div>` : ''}
   ${I.details ? `<section><h4>Student details</h4><dl class="dl">${[['Date of birth', st.dob ? fmt(st.dob, { day: 'numeric', month: 'short', year: 'numeric' }) : ''], ['Gender', st.gender], ['Category', st.category], ['Blood group', st.blood], ['Mobile', st.phone], ['Email', st.email], ['Admission year', st.admYear], ['Address', st.address]].filter(x => x[1]).map(x => `<div><dt>${x[0]}</dt><dd>${esc(x[1])}</dd></div>`).join('') || '<p class="sm mut">No further details recorded. Add them under Students → Edit.</p>'}</dl></section>` : ''}
   ${I.parent ? `<section><h4>Parent / guardian</h4><dl class="dl">${[['Name', st.guardian], ['Relation', st.relation], ['Mobile', st.gPhone], ['Email', st.gEmail]].filter(x => x[1]).map(x => `<div><dt>${x[0]}</dt><dd>${esc(x[1])}</dd></div>`).join('') || '<p class="sm mut">Not recorded.</p>'}</dl></section>` : ''}
   ${I.attSub ? `<section><h4>Attendance by subject</h4>${Object.keys(subj).length ? `<table class="rtab"><thead><tr><th>Subject</th><th class="n">Attended</th><th class="n">Held</th><th style="width:38%"></th><th class="n">%</th></tr></thead><tbody>${Object.entries(subj).map(([k, o]) => { const p = pct(o.p, o.t); return `<tr><td><b>${esc(k)}</b> ${esc(subName(k))}</td><td class="n">${o.p}</td><td class="n">${o.t}</td><td>${bar(p, p < (+setting('attendanceTarget') || 75))}</td><td class="n"><b>${p}%</b></td></tr>`; }).join('')}</tbody></table>` : '<p class="sm mut">No attendance recorded in this period.</p>'}</section>` : ''}
   ${I.attMonth ? `<section><h4>Attendance by month</h4>${Object.keys(mon).length ? `<div class="cols">${Object.entries(mon).sort().map(([m, o]) => { const p = pct(o.p, o.t); return `<div class="colb"><span class="cv">${p}%</span><i style="height:${Math.max(4, p)}%" class="${p < (+setting('attendanceTarget') || 75) ? 'warn' : ''}"></i><span>${monthName(m)}</span></div>`; }).join('')}</div>` : '<p class="sm mut">No attendance recorded in this period.</p>'}</section>` : ''}
   ${I.marks ? `<section><h4>Marks by exam</h4>${blocks.length ? blocks.map(b => `<p class="sm"><b>${esc(className(b.c))}</b></p><table class="rtab"><thead><tr><th>Subject</th>${b.types.map(t => `<th class="n">${esc(t.name)}</th>`).join('')}<th class="n">%</th><th>Grade</th></tr></thead><tbody>${b.rows.map(r => `<tr><td><b>${esc(r.sc)}</b> ${esc(subName(r.sc))}</td>${r.cells.map(x => `<td class="n">${x}</td>`).join('')}<td class="n"><b>${r.p}%</b></td><td>${grade(r.p)[1]}</td></tr>`).join('')}</tbody></table>`).join('') : '<p class="sm mut">No marks entered for this period yet.</p>'}</section>` : ''}
   ${I.result && max ? `<section class="verdict ${gr[1] === 'F' ? 'warn' : ''}"><b>${gr[1]} · ${gr[2]}</b><span>Overall ${mp}% across ${blocks.reduce((a, b) => a + b.rows.length, 0)} subjects${tot ? ` · attendance ${ap}%${low ? ' — below the ' + (+setting('attendanceTarget') || 75) + '% requirement' : ''}` : ''}</span></section>` : ''}
   ${I.remarks && F.remarks ? `<section><h4>Teacher's remarks</h4><p class="remark">${esc(F.remarks)}</p></section>` : ''}
   ${I.sign ? signs(['Class teacher', 'HOD', 'Principal', 'Parent / guardian']) : ''}
   <div class="row noprint" style="margin-top:16px"><button class="pri" data-print="1">Print / save as PDF</button>${st.gEmail ? `<a class="btn" href="mailto:${esc(st.gEmail)}?subject=${encodeURIComponent('Progress report: ' + st.name)}">Email parent</a>` : ''}</div></article>`;
}

async function genStaff() {
  const s = byUid(F.uid); if (!s.id) { toast('Choose a staff member.', true); return; }
  let lo, hi, label;
  if (F.tmode === 'year') { [lo, hi] = ayRange(F.ay); label = 'Academic year ' + F.ay; } else { lo = F.from + '-01'; hi = F.to + '-31'; label = monthName(F.from) + ' – ' + monthName(F.to); }
  const hiC = hi > today() ? today() : hi;
  const I = F.tinc, parts = [];
  const [daySn, appr, att] = await Promise.all([
    I.activity ? getDocs(query(C('days'), where(documentId(), '>=', lo), where(documentId(), '<=', hiC))) : null,
    I.appraisal ? getDoc(D('appraisals', `${s.id}_${F.ay}`)).catch(() => null) : null,
    I.attRec ? attendanceOf(S.classes.filter(c => (c.subjects || []).some(x => x.faculty === s.id) || c.classTeacher === s.id).map(c => c.id)).catch(() => []) : []
  ]);
  const ents = daySn ? daySn.docs.map(d => d.data()[s.emp]).filter(Boolean) : [];
  const work = days(lo, hiC).filter(d => !isHoliday(d)).length;
  const H = ents.reduce((a, e) => a + hrs(e), 0), done = ents.reduce((a, e) => a + (e.tasks || []).filter(t => t.s === 'Done').length, 0);
  const cat = {}; for (const e of ents) for (const t of e.tasks || []) cat[t.c] = (cat[t.c] || 0) + (+t.h || 0); const cm = Math.max(1, ...Object.values(cat));
  const lv = S.leaves.filter(l => l.uid === s.id && l.status === 'approved' && l.from <= hi && l.to >= lo), lvBy = {}; for (const l of lv) lvBy[l.type] = (lvBy[l.type] || 0) + (+l.days || 0);
  const teach = S.classes.flatMap(c => (c.subjects || []).filter(x => x.faculty === s.id).map(x => ({ c, x })));
  const rec = sessions(att).filter(x => x.by === s.id && x.date >= lo && x.date <= hi);
  const A = appr && appr.exists && appr.exists() ? appr.data() : null;
  const filedPct = work ? Math.round(ents.length / work * 100) : 0;
  out = `<article class="report card">${head('Staff performance report', label)}
   <div class="rwho">${av(s.emp, s.name, 64)}<div><h3>${esc(s.name)}</h3><p>${esc(s.role || '')} · ${esc(s.dept || '')} · ${esc(lvlName(s))}</p></div><span class="sm mut">Generated ${fmt(today(), { day: 'numeric', month: 'long', year: 'numeric' })}</span></div>
   <div class="rtiles">${I.activity ? tile(filedPct + '%', 'Days filed', filedPct < 80 ? 'warn' : 'good') + tile(+H.toFixed(1) + ' h', 'Hours logged') : ''}${I.attRec ? tile(rec.length, 'Lectures recorded') : ''}${I.leave ? tile(lv.reduce((a, l) => a + (+l.days || 0), 0), 'Leave days') : ''}${I.appraisal && A && A.final ? tile(A.final.score + '/5', A.final.grade || 'Appraisal', 'good') : ''}</div>
   ${I.profile ? `<section><h4>Staff details</h4><dl class="dl">${[['Employee ID', showId(s)], ['Level', lvlName(s)], ['Department', s.dept], ['Designation', s.role], ['Email', s.email], ['Mobile', s.phone]].filter(x => x[1]).map(x => `<div><dt>${x[0]}</dt><dd>${esc(x[1])}</dd></div>`).join('')}</dl></section>` : ''}
   ${I.activity ? `<section><h4>Daily activity</h4><p>${ents.length} of ${work} working days filed · ${+H.toFixed(1)} hours · ${done} tasks done · ${ents.filter(hasBlock).length} blockers raised</p>${Object.keys(cat).length ? `<table class="rtab"><tbody>${Object.entries(cat).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<tr><td>${esc(k)}</td><td style="width:45%">${bar(v / cm * 100)}</td><td class="n"><b>${+v.toFixed(1)} h</b></td></tr>`).join('')}</tbody></table>` : ''}</section>` : ''}
   ${I.leave ? `<section><h4>Leave taken</h4>${lv.length ? `<table class="rtab"><tbody>${Object.entries(lvBy).map(([k, v]) => `<tr><td>${esc(((setting('leaveTypes') || []).find(t => t.code === k) || {}).name || k)}</td><td class="n"><b>${v} day${v === 1 ? '' : 's'}</b></td></tr>`).join('')}</tbody></table>` : '<p class="sm mut">No approved leave in this period.</p>'}</section>` : ''}
   ${I.teaching ? `<section><h4>Teaching load</h4>${teach.length ? `<table class="rtab"><tbody>${teach.map(t => `<tr><td><b>${esc(t.x.code)}</b> ${esc(t.x.name)}</td><td>${esc(className(t.c))}</td><td class="n">${t.x.credits || ''}${t.x.credits ? ' cr' : ''}</td></tr>`).join('')}</tbody></table>` : '<p class="sm mut">No subjects assigned.</p>'}</section>` : ''}
   ${I.appraisal ? `<section><h4>Performance appraisal ${esc(F.ay)}</h4>${A ? `<p>Status: <b>${esc({ draft: 'Draft', submitted: 'Submitted to HOD', reviewed: 'Reviewed by HOD', final: 'Finalised' }[A.status] || A.status)}</b>${A.final ? ` · Final score <b>${A.final.score}/5</b> · ${esc(A.final.grade)}` : ''}</p>${A.final && A.final.remarks ? `<p class="remark">${esc(A.final.remarks)}</p>` : ''}` : '<p class="sm mut">No appraisal for this year yet.</p>'}</section>` : ''}
   ${I.remarks && F.remarks ? `<section><h4>Remarks</h4><p class="remark">${esc(F.remarks)}</p></section>` : ''}
   ${I.sign ? signs(['Staff member', 'HOD', 'Principal']) : ''}
   <div class="row noprint" style="margin-top:16px"><button class="pri" data-print="1">Print / save as PDF</button></div></article>`;
}

const rr = () => window.__erpRender && window.__erpRender();
const sync = () => { const r = document.getElementById('rpRem'); if (r) F.remarks = r.value; };
document.addEventListener('change', e => {
  if (S.view !== 'reports') return; const t = e.target; sync();
  if (t.id === 'rpCls') { F.cls = t.value; F.sid = ''; rollFor = ''; out = ''; rr(); }
  else if (t.id === 'rpSid') { F.sid = t.value; out = ''; rr(); }
  else if (t.name === 'rpMode') { F.mode = t.value; rr(); }
  else if (t.name === 'rpTMode') { F.tmode = t.value; rr(); }
  else if (t.id === 'rpAy' || t.id === 'rpTAy') { F.ay = t.value; }
  else if (t.id === 'rpFrom') F.from = t.value; else if (t.id === 'rpTo') F.to = t.value;
  else if (t.id === 'rpUid') { F.uid = t.value; out = ''; rr(); }
  else if (t.dataset.sem) { F.sems = [...document.querySelectorAll('[data-sem]')].filter(x => x.checked).map(x => +x.dataset.sem); }
  else if (t.dataset.inc) { F.inc[t.dataset.inc] = t.checked; if (t.dataset.inc === 'remarks') rr(); }
  else if (t.dataset.tinc) { F.tinc[t.dataset.tinc] = t.checked; if (t.dataset.tinc === 'remarks') rr(); }
});
document.addEventListener('click', e => {
  if (S.view !== 'reports') return; const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.rtab) { F.tab = b.dataset.rtab; out = ''; rr(); }
  if (b.dataset.print) window.print();
});
document.addEventListener('submit', async e => {
  if (e.target.id !== 'rpForm') return; e.preventDefault(); sync();
  const b = e.target.querySelector('.pri'); b.disabled = true; b.textContent = 'Building report…'; busy = true;
  try { if (F.tab === 'student') await genStudent(); else await genStaff(); } catch (x) { toast(errMsg(x), true); }
  busy = false; rr(); setTimeout(() => document.getElementById('rpOut')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
});
