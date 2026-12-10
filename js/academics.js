// Shared academic helpers: classes, students, attendance and marks loading, grading.
import { getDocs, query, where, documentId } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { C, S, setting, lvlOf, isLead } from './core.js';

export const className = c => c ? (c.name || [c.program, c.year ? 'Year ' + c.year : '', c.sem ? 'Sem ' + c.sem : '', c.div ? 'Div ' + c.div : ''].filter(Boolean).join(' · ')) : '';
export const classById = id => S.classes.find(c => c.id === id);
// Classes a teacher works with: class teacher, or teaches a subject. Leads (HOD and above) see all; HOD sees own department first.
export const myClasses = () => {
  if (isLead(S.me)) return S.classes.slice().sort((a, b) => (lvlOf(S.me) === 'hod' ? (b.dept === S.me.dept) - (a.dept === S.me.dept) : 0) || className(a).localeCompare(className(b)));
  return S.classes.filter(c => c.classTeacher === S.uid || (c.subjects || []).some(s => s.faculty === S.uid));
};
export const mySubjects = c => !c ? [] : (isLead(S.me) || c.classTeacher === S.uid) ? (c.subjects || []) : (c.subjects || []).filter(s => s.faculty === S.uid);

const cache = { students: {}, att: {}, exams: {} };
export async function studentsOf(classId, fresh) {
  if (!fresh && cache.students[classId]) return cache.students[classId];
  const sn = await getDocs(query(C('students'), where('classId', '==', classId)));
  const list = sn.docs.map(d => ({ id: d.id, ...d.data() })).filter(s => s.status !== 'left').sort((a, b) => String(a.roll).localeCompare(String(b.roll), undefined, { numeric: true }));
  cache.students[classId] = list; return list;
}
export const forget = (kind, key) => { if (key) delete cache[kind][key]; else cache[kind] = {}; };

// attendance/{classId}_{YYYY-MM} = { classId, month, s: { "YYYY-MM-DD|SUB|L1": { a: [absent ids], n, by, at } } }
export async function attendanceOf(classIds) {
  const ids = [...new Set(classIds)].filter(Boolean); const out = [];
  for (let i = 0; i < ids.length; i += 10) {
    const sn = await getDocs(query(C('attendance'), where('classId', 'in', ids.slice(i, i + 10))));
    sn.docs.forEach(d => out.push({ id: d.id, ...d.data() }));
  }
  return out;
}
// exams/{classId}_s{sem} = { classId, sem, max: { EXAM: { SUB: max } }, m: { EXAM: { SUB: { studentId: score|'AB' } } } }
export async function examsOf(classIds) {
  const ids = [...new Set(classIds)].filter(Boolean); const out = [];
  for (let i = 0; i < ids.length; i += 10) {
    const sn = await getDocs(query(C('exams'), where('classId', 'in', ids.slice(i, i + 10))));
    sn.docs.forEach(d => out.push({ id: d.id, ...d.data() }));
  }
  return out;
}
// Flatten attendance docs into sessions: {date, sub, lec, absent:Set, n, classId}
export const sessions = docs => docs.flatMap(d => Object.entries(d.s || {}).map(([k, v]) => { const [date, sub, lec] = k.split('|'); return { date, sub, lec, classId: d.classId, absent: new Set(v.a || []), n: v.n || 0, by: v.by }; })).sort((a, b) => a.date.localeCompare(b.date));
export const pct = (a, b) => b ? Math.round(a / b * 1000) / 10 : 0;
export const GRADES = [[90, 'O', 'Outstanding'], [80, 'A+', 'Excellent'], [70, 'A', 'Very good'], [60, 'B+', 'Good'], [50, 'B', 'Above average'], [40, 'C', 'Pass'], [0, 'F', 'Needs improvement']];
export const grade = p => GRADES.find(g => p >= g[0]) || GRADES[GRADES.length - 1];
export const examTypes = () => setting('examTypes') || [];
export const examName = code => (examTypes().find(e => e.code === code) || {}).name || code;
export const bar = (p, warn) => `<span class="mbar${warn ? ' warn' : ''}"><i style="width:${Math.max(0, Math.min(100, p))}%"></i></span>`;
