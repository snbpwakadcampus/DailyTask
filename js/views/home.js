// Home — one screen that tells each person exactly what needs doing.
import { S, esc, virtual, isTeacher, today, fmt, hrs, entry, activeStaff, lvlName, lvlOf, isApprover, isHod, isManager, profilePct, ALL_FIELDS, filled, setting, av } from '../core.js';
import { missingDays } from './daily.js';
import { pendingForMe } from './leave.js';
import { visibleNotices, noticeHtml } from './notices.js';

const MODULES = [
  ['daily', 'Daily activity', 'Log the day in two minutes', 1], ['team', 'Team activity', 'Who did what, by date and department', 1], ['leave', 'Leave', 'Apply, approve, balances', 1],
  ['notices', 'Notices', 'Circulars and announcements', 1], ['directory', 'Directory', 'Everyone, by department', 1], ['profile', 'My profile', 'Personal and service details', 1],
  ['students', 'Students', 'Records, parents, CSV import, promotion', 1], ['classes', 'Classes & subjects', 'Programs, semesters, faculty', 1], ['attendance', 'Attendance', 'Lecture-wise, in seconds', 1],
  ['marks', 'Marks & exams', 'Internal, mid and end-semester, result sheet', 1], ['reports', 'Reports', 'Parent report cards, staff reports', 1], ['appraisal', 'Performance appraisal', 'Self → HOD → Principal', 1],
  ['', 'Recruitment', 'Openings → interviews → hiring', 0], ['', 'Admissions', 'Enquiries to enrolment', 0], ['', 'Timetable', 'Classes, rooms, faculty load', 0],
  ['', 'Fees', 'Fee structure, receipts, dues', 0], ['', 'Library', 'Catalogue, issue and return', 0], ['', 'Payroll', 'Salary, deductions, payslips', 0]
];
export default {
  render(el) {
    const me = S.me, T = today(), mine = entry(me.emp, T), miss = missingDays(), pct = profilePct(S.profile || {}), emptyF = ALL_FIELDS.filter(f => !filled(S.profile, f[0])).length;
    const todo = pendingForMe(), myPend = S.leaves.filter(l => l.uid === S.uid && l.status.startsWith('pending')).length;
    const h = new Date().getHours(), hello = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
    const scope = activeStaff().filter(s => isApprover(me) || (isHod(me) && s.dept === me.dept));
    const filed = scope.filter(s => entry(s.emp, T)).length;
    const ns = visibleNotices().slice(0, 3);
    const virt = virtual(), myCls = S.classes.filter(c => c.classTeacher === S.uid || (c.subjects || []).some(x => x.faculty === S.uid));
    el.innerHTML = `
    <section class="hero card">
      <div><p class="kick">${fmt(T, { weekday: 'long', day: 'numeric', month: 'long' })}</p><h1>${hello}, ${esc((me.name || '').split(' ')[0])}</h1>
        <p class="mut">${esc(lvlName(me))}${me.dept ? ' · ' + esc(me.dept) : ''} · ${esc(setting('orgName'))}</p></div>
      ${virt ? `<a class="todaybtn done" href="#platform"><b>◈ All colleges</b><span>You are viewing this college as main admin</span></a>` : `<a class="todaybtn ${mine ? 'done' : ''}" href="#daily">${mine ? `<b>✓ Today filed</b><span>${+hrs(mine).toFixed(1)} h · ${(mine.tasks || []).length} tasks · tap to edit</span>` : `<b>File today's activity →</b><span>Takes two minutes</span>`}</a>`}
    </section>
    <div class="acts4">${virt ? '' : `
      <a class="card act ${miss.length ? 'warn' : 'good'}" href="#daily"><span class="sm mut">This week's log</span><b>${miss.length ? miss.length + ' day' + (miss.length > 1 ? 's' : '') + ' missing' : 'All filed ✓'}</b><span class="sm">${miss.length ? miss.slice(0, 3).map(d => fmt(d)).join(', ') + (miss.length > 3 ? '…' : '') : 'Last 7 working days complete'}</span></a>
      <a class="card act ${pct < 100 ? 'warn' : 'good'}" href="#profile"><span class="sm mut">My profile</span><b>${pct}% complete</b><div class="bar"><i style="width:${pct}%"></i></div><span class="sm">${emptyF ? emptyF + ' details to add' : 'All details filled'}</span></a>
      <a class="card act" href="#leave"><span class="sm mut">Leave</span><b>${myPend ? myPend + ' request' + (myPend > 1 ? 's' : '') + ' pending' : 'Apply for leave'}</b><span class="sm">${(setting('leaveTypes') || []).filter(t => +t.quota).slice(0, 2).map(t => t.code).join(' · ')} balances inside</span></a>
      ${isApprover(me) || isHod(me) ? `<a class="card act ${todo.length ? 'warn' : ''}" href="#leave"><span class="sm mut">Approvals</span><b>${todo.length ? todo.length + ' waiting for you' : 'Nothing waiting'}</b><span class="sm">Leave requests from your ${isApprover(me) ? 'institute' : 'department'}</span></a>`
        : `<a class="card act" href="#notices"><span class="sm mut">Notices</span><b>${visibleNotices().length} active</b><span class="sm">Circulars for you</span></a>`}`}
      ${isTeacher(S.me) && !virt ? `<a class="card act" href="#attendance"><span class="sm mut">My classes</span><b>${myCls.length} class${myCls.length === 1 ? '' : 'es'}</b><span class="sm">Mark attendance · enter marks</span></a>` : ''}
      ${virt ? `<a class="card act" href="#people"><span class="sm mut">Staff</span><b>${S.staff.filter(s => s.active).length} accounts</b><span class="sm">Manage people</span></a><a class="card act" href="#classes"><span class="sm mut">Academics</span><b>${S.classes.length} classes</b><span class="sm">Classes, students, reports</span></a>` : ''}
    </div>
    ${scope.length ? `<section class="card teamtoday"><div class="row" style="justify-content:space-between"><h2>${isApprover(me) ? 'Institute' : esc(me.dept || 'Department')} today</h2><a href="#team">Open team dashboard →</a></div>
      <div class="ttrow"><div class="ringS" style="--p:${Math.round(filed / scope.length * 100)}"><b>${filed}/${scope.length}</b></div>
      <div class="faces">${scope.slice(0, 40).map(s => `<span class="face ${entry(s.emp, T) ? 'on' : ''}" title="${esc(s.name)} · ${entry(s.emp, T) ? 'filed' : 'not filed yet'}">${av(s.emp, s.name, 36)}</span>`).join('')}</div></div></section>` : ''}
    <section><div class="row" style="justify-content:space-between;margin-top:26px"><h2>Latest notices</h2><a href="#notices">All notices →</a></div>${ns.length ? ns.map(noticeHtml).join('') : '<p class="card mut">No notices right now.</p>'}</section>
    <section style="margin-top:28px"><h2>${esc(setting('orgName'))} ERP modules</h2><p class="mut sm">Live modules open with one tap. Faded ones are planned for the next phase.</p>
      <div class="mods">${MODULES.map(([k, t, d, live]) => live ? `<a class="mod" href="#${k}"><b>${t}</b><span>${d}</span></a>` : `<div class="mod soon"><b>${t}</b><span>${d}</span><i>Coming soon</i></div>`).join('')}</div></section>`;
  }
};
