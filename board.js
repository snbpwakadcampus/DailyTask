// SNBP Team Board — public, read-only, live. Reads roster/* and days/* (no login needed).
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getFirestore, collection, query, where, onSnapshot, documentId, getDocs, doc, getDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

const CFG = window.SNBP_CONFIG || {};
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addD = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
const fmt = (s, o = { weekday: 'short', day: 'numeric', month: 'short' }) => parse(s).toLocaleDateString(undefined, o);
const workday = d => parse(d).getDay() !== 0;
const COLS = ['#0d7680', '#990f3d', '#5b4a8a', '#b5651d', '#2f6b3a', '#1a5f9e', '#8a3a6b', '#6b5d58'];
const colOf = id => { let h = 0; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return COLS[h % COLS.length]; };
const initials = n => String(n).split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';
const hrs = e => (e.tasks || []).reduce((a, t) => a + (+t.h || 0), 0);
const hasBlock = e => !!(e.block && e.block.trim()) || (e.tasks || []).some(t => t.s === 'Blocked');
const fx = n => +(+n).toFixed(1);

let TODAY = ymd(new Date());
const S = { date: TODAY, dept: 'all', roster: [], days: {}, lo: '', hi: '', off: null, spot: 0, wins: [] };
$('#org').textContent = CFG.orgName || 'SNBP';

const people = () => S.roster.filter(p => p.active && p.emp).sort((a, b) => (a.dept || '').localeCompare(b.dept || '') || (a.name || '').localeCompare(b.name || ''));
const nameOf = emp => (S.roster.find(p => p.emp === emp && p.active) || S.roster.find(p => p.emp === emp) || {}).name || 'Team member';
const av = (emp, size) => `<span class="av" style="background:${colOf(emp)}${size ? `;width:${size}px;height:${size}px` : ''}">${esc(initials(nameOf(emp)))}</span>`;
const entry = (emp, d) => (S.days[d] || {})[emp];

/* ---------- data ---------- */
// Each college has its own board: index.html?c=<college code>. Without a code, pick a college.
if (!CFG.firebase?.apiKey) { $('#headline').textContent = 'The board is not connected yet.'; $('#liveTag').hidden = true; }
else (async () => {
  const db = getFirestore(initializeApp(CFG.firebase));
  let cid = new URLSearchParams(location.search).get('c') || '';
  let colleges = [];
  try { colleges = (await getDocs(collection(db, 'colleges'))).docs.map(d => ({ id: d.id, ...d.data() })).filter(c => c.active !== false); } catch (_) {}
  if (!cid && colleges.length === 1) cid = colleges[0].id;
  if (!cid && colleges.length > 1) { picker(colleges); return; }
  const col = colleges.find(c => c.id === cid);
  if (col) { $('#org').textContent = col.short || col.name; document.title = `${col.short || col.name} Team Board · Live`; }
  for (const a of document.querySelectorAll('a.login')) a.href = 'app.html' + (cid ? '?c=' + encodeURIComponent(cid) : '');
  const path = (...p) => cid ? collection(db, 'colleges', cid, ...p) : collection(db, ...p);
  onSnapshot(path('roster'), sn => { S.roster = sn.docs.map(d => ({ id: d.id, ...d.data() })); render(); }, fail);
  S.watch = () => {
    const lo = addD(S.date, -13), hi = S.date;
    if (lo === S.lo && hi === S.hi) return;
    S.lo = lo; S.hi = hi; if (S.off) S.off();
    S.off = onSnapshot(query(path('days'), where(documentId(), '>=', lo), where(documentId(), '<=', hi)), sn => {
      const o = {}; for (const d of sn.docs) o[d.id] = d.data(); S.days = o; render();
    }, fail);
  };
  S.watch();
})();
function picker(list) {
  document.querySelector('.hero').innerHTML = `<div class="wrap"><div class="score" style="grid-template-columns:1fr"><div><div class="kick">Team boards</div><h1 id="headline" style="margin-bottom:18px">Choose a college</h1>
    <div class="tiles">${list.sort((a, b) => (a.name || '').localeCompare(b.name || '')).map(c => `<a class="tile" style="text-decoration:none;color:inherit" href="?c=${encodeURIComponent(c.id)}"><div class="ph"><span class="av" style="background:${colOf(c.id)}">${esc(initials(c.short || c.name))}</span><div><b>${esc(c.name)}</b><span>${esc(c.city || '')}</span></div></div></a>`).join('')}</div></div></div></div>`;
  for (const s of document.querySelectorAll('section.spot, section.wall, section.wrap')) s.hidden = true;
  $('#liveTag').hidden = true;
}
function fail(e) { $('#err').textContent = 'Could not load the board right now. ' + (e?.code === 'permission-denied' ? 'The database rules need updating.' : 'Check your connection.'); $('#liveTag').hidden = true; }

/* ---------- date controls ---------- */
const setDate = d => { if (d > TODAY) d = TODAY; S.date = d; S.watch && S.watch(); render(); };
$('#prev').onclick = () => setDate(addD(S.date, -1));
$('#next').onclick = () => setDate(addD(S.date, 1));
$('#todayBtn').onclick = () => setDate(TODAY);
$('#day').onchange = e => e.target.value && setDate(e.target.value);
$('#tvBtn').onclick = () => { const el = document.documentElement; (document.fullscreenElement ? document.exitFullscreen() : el.requestFullscreen?.())?.catch?.(() => {}); };
setInterval(() => { const n = ymd(new Date()); if (n !== TODAY) { const was = TODAY; TODAY = n; if (S.date === was) setDate(n); } }, 30000);
$('#deptChips').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { S.dept = b.dataset.d; render(); } });

/* ---------- render ---------- */
function render() {
  const d = S.date, isToday = d === TODAY, ppl = people(), filed = ppl.filter(p => entry(p.emp, d)), ents = filed.map(p => ({ p, e: entry(p.emp, d) }));
  $('#day').value = d; $('#day').max = TODAY; $('#next').disabled = isToday;
  $('#liveTag').hidden = !isToday;
  $('#dateLbl').textContent = (isToday ? 'Today · ' : '') + fmt(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const total = ents.reduce((a, x) => a + hrs(x.e), 0), done = ents.reduce((a, x) => a + (x.e.tasks || []).filter(t => t.s === 'Done').length, 0), bl = ents.filter(x => hasBlock(x.e)).length;
  // ring
  const pct = ppl.length ? filed.length / ppl.length : 0;
  $('#ringFg').style.strokeDashoffset = String(326.7 * (1 - pct));
  $('#ringNum').textContent = ppl.length ? `${filed.length}/${ppl.length}` : '–';
  $('#ringSub').textContent = ppl.length ? `${Math.round(pct * 100)}% filed` : 'no team yet';
  $('#headline').textContent = !ppl.length ? 'The team board is ready.'
    : filed.length === ppl.length ? (isToday ? 'Everyone has closed their day.' : 'Everyone filed that day.')
    : filed.length === 0 ? (isToday ? 'The evening log is open — no entries yet.' : 'No entries that day.')
    : `${fx(total)} hours of work logged ${isToday ? 'so far today' : 'that day'}.`;
  $('#stats').innerHTML = [[fx(total) + ' h', 'Hours logged'], [done, 'Tasks done'], [ents.reduce((a, x) => a + (x.e.tasks || []).length, 0), 'Tasks logged'], [bl, 'Blockers']].map(s => `<div><b>${esc(s[0])}</b><span>${s[1]}</span></div>`).join('');
  const waiting = ppl.filter(p => !entry(p.emp, d));
  $('#waiting').innerHTML = ppl.length && waiting.length && waiting.length < ppl.length ? `<b>Still to file:</b> ${waiting.map(p => esc(p.name)).join(', ')}` : '';
  // live feed
  const feed = ents.slice().sort((a, b) => (b.e.at || 0) - (a.e.at || 0));
  $('#feedList').innerHTML = feed.length ? feed.slice(0, 12).map(x => `<li>${av(x.p.emp)}<div><b style="font-size:14px">${esc(x.p.name)}</b><p class="mut">${esc((x.e.tasks || []).map(t => t.t).join(' · '))}</p></div><span class="t">${x.e.at ? new Date(x.e.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : ''}</span></li>`).join('') : `<li><span class="mut sm">${isToday ? 'Nobody has filed yet. Entries appear here the moment someone files.' : 'No entries that day.'}</span></li>`;
  // spotlight wins: this day first, then the last 7 days
  const wins = [];
  for (const x of feed) if (x.e.win) wins.push({ emp: x.p.emp, txt: x.e.win, d });
  for (let i = 1; i < 7 && wins.length < 6; i++) { const dd = addD(d, -i); for (const p of ppl) { const e = entry(p.emp, dd); if (e?.win && wins.length < 6) wins.push({ emp: p.emp, txt: e.win, d: dd }); } }
  S.wins = wins; if (S.spot >= wins.length) S.spot = 0; showSpot();
  // department chips + tiles
  const depts = [...new Set(ppl.map(p => p.dept).filter(Boolean))];
  if (S.dept !== 'all' && !depts.includes(S.dept)) S.dept = 'all';
  $('#deptChips').innerHTML = depts.length > 1 ? ['all', ...depts].map(x => `<button data-d="${esc(x)}" aria-pressed="${S.dept === x}">${x === 'all' ? 'Everyone' : esc(x)}</button>`).join('') : '';
  $('#wallHead').textContent = isToday ? 'Today across the team' : 'The team on ' + fmt(d);
  const shown = ppl.filter(p => S.dept === 'all' || p.dept === S.dept), maxH = Math.max(8, ...shown.map(p => entry(p.emp, d) ? hrs(entry(p.emp, d)) : 0));
  let lastDept = null;
  $('#tiles').innerHTML = shown.length ? shown.map(p => {
    const e = entry(p.emp, d); let head = '';
    if (S.dept === 'all' && depts.length > 1 && p.dept !== lastDept) { lastDept = p.dept; head = `<div class="deptH">${esc(p.dept || 'Other')}</div>`; }
    const ph = `<div class="ph">${av(p.emp)}<div><b>${esc(p.name)}</b><span>${esc(p.role || '')}</span></div></div>`;
    if (!e) return head + `<button class="tile off" data-emp="${esc(p.emp)}">${ph}<div class="wait">${isToday ? 'Waiting for this evening’s log…' : 'Not filed'}</div></button>`;
    const h = hrs(e);
    return head + `<button class="tile" data-emp="${esc(p.emp)}">${ph}<div class="hrs"><b>${fx(h)}</b><span class="mut sm">hours · ${(e.tasks || []).length} tasks · ${esc(e.mode || '')}</span></div><div class="meter"><i style="width:${Math.min(100, h / maxH * 100)}%"></i></div>
      <div class="tasks">${(e.tasks || []).slice(0, 3).map(t => `<span class="tag ${t.s === 'Done' ? 'ok' : t.s === 'Blocked' ? 'bl' : 'wip'}">${esc(t.t)}</span>`).join('')}${(e.tasks || []).length > 3 ? `<span class="tag">+${e.tasks.length - 3}</span>` : ''}</div>
      ${e.win ? `<div class="sm" style="color:var(--gold)">★ ${esc(e.win)}</div>` : ''}</button>`;
  }).join('') : '<p class="mut">No team members yet. An admin can add them after logging in.</p>';
  // 14-day grid
  const gd = []; for (let i = 13; i >= 0; i--) gd.push(addD(d, -i));
  const rg = $('#rg'); rg.style.gridTemplateColumns = 'minmax(100px,150px) repeat(14,minmax(22px,1fr))';
  rg.innerHTML = '<span></span>' + gd.map(x => `<span class="dh${workday(x) ? '' : ' we'}">${parse(x).getDate()}</span>`).join('') + shown.map(p => `<span class="nm" title="${esc(p.name)}">${esc(p.name)}</span>` + gd.map(x => { const e = entry(p.emp, x), h = e ? hrs(e) : 0; return `<i class="${e ? (h >= 8 ? 'h4' : h >= 6 ? 'h3' : h >= 4 ? 'h2' : 'h1') : ''}${e && hasBlock(e) ? ' b' : ''}${x === d ? ' sel' : ''}" title="${esc(p.name)} · ${fmt(x)} · ${e ? fx(h) + 'h' : 'not filed'}"></i>`; }).join('')).join('');
  // bars: departments and types for the selected day (falls back to the last 7 days if the day is empty)
  let pool = ents.map(x => x), span = 'that day';
  if (!pool.length) { pool = []; for (let i = 0; i < 7; i++) { const dd = addD(d, -i); for (const p of ppl) { const e = entry(p.emp, dd); if (e) pool.push({ p, e }); } } span = 'last 7 days'; }
  const dep = {}, typ = {}; for (const x of pool) { dep[x.p.dept || 'Other'] = (dep[x.p.dept || 'Other'] || 0) + hrs(x.e); for (const t of x.e.tasks || []) typ[t.c] = (typ[t.c] || 0) + (+t.h || 0); }
  const bars = (o) => { const m = Math.max(1, ...Object.values(o)); const es = Object.entries(o).sort((a, b) => b[1] - a[1]); return es.length ? es.map(([k, v]) => `<div class="r"><span>${esc(k)}</span><div class="m"><i style="width:${v / m * 100}%"></i></div><span>${fx(v)} h</span></div>`).join('') + `<p class="note">${span}</p>` : '<p class="mut sm">No hours yet.</p>'; };
  $('#deptBars').innerHTML = bars(dep); $('#typeBars').innerHTML = bars(typ);
  // blockers (selected day, then recent)
  const B = []; for (let i = 0; i < 7 && B.length < 6; i++) { const dd = addD(d, -i); for (const p of ppl) { const e = entry(p.emp, dd); if (e && hasBlock(e) && B.length < 6) B.push({ p, e, dd }); } }
  $('#blocks').innerHTML = B.length ? B.map(x => `<div class="blk">${esc(x.e.block || 'Blocked: ' + (x.e.tasks || []).filter(t => t.s === 'Blocked').map(t => t.t).join(', '))}<cite>${esc(x.p.name)} · ${fmt(x.dd)}</cite></div>`).join('') : '<p class="mut">Nothing blocked this week. Clear road.</p>';
  // stars of the last 7 days
  const wk = {}; for (let i = 0; i < 7; i++) { const dd = addD(d, -i); for (const p of ppl) { const e = entry(p.emp, dd); if (e) { const o = wk[p.emp] || (wk[p.emp] = { h: 0, n: 0, done: 0 }); o.h += hrs(e); o.n++; o.done += (e.tasks || []).filter(t => t.s === 'Done').length; } } }
  const top = k => Object.entries(wk).sort((a, b) => b[1][k] - a[1][k])[0];
  const star = (lbl, t, v) => t ? `<div style="display:flex;align-items:center;gap:12px;margin-top:14px">${av(t[0], 44)}<div><div class="note">${lbl}</div><b style="font-size:17px">${esc(nameOf(t[0]))}</b> <span class="mut">· ${v}</span></div></div>` : '';
  const th = top('h'), tn = top('n'), td = top('done');
  $('#stars').innerHTML = th ? star('Most hours', th, fx(th[1].h) + ' h') + star('Most consistent', tn, tn[1].n + ' days filed') + star('Most tasks done', td, td[1].done + ' done') : '<p class="mut">Stars appear once entries come in.</p>';
}

/* ---------- win spotlight ---------- */
function showSpot() {
  const w = S.wins[S.spot];
  $('#spotQ').textContent = w ? `“${w.txt}”` : 'Wins written by the team show up here.';
  $('#spotBy').innerHTML = w ? `${av(w.emp, 32)}<span>${esc(nameOf(w.emp))} · ${fmt(w.d)}</span>` : '';
  $('#spotDots').innerHTML = S.wins.length > 1 ? S.wins.map((_, i) => `<i class="${i === S.spot ? 'on' : ''}"></i>`).join('') : '';
}
setInterval(() => { if (S.wins.length > 1) { const q = $('#spotQ'); q.style.opacity = 0; setTimeout(() => { S.spot = (S.spot + 1) % S.wins.length; showSpot(); q.style.opacity = 1; }, 450); } }, 7000);

/* ---------- person detail ---------- */
$('#tiles').addEventListener('click', e => {
  const t = e.target.closest('.tile'); if (!t) return;
  const emp = t.dataset.emp, p = S.roster.find(x => x.emp === emp && x.active) || {}, en = entry(emp, S.date);
  const recent = []; for (let i = 0; i < 14; i++) { const dd = addD(S.date, -i); if (entry(emp, dd)) recent.push(dd); }
  $('#dlgBody').innerHTML = `<button class="x" id="dlgX" aria-label="Close">✕</button>
   <div style="display:flex;align-items:center;gap:12px">${av(emp, 48)}<div><h2>${esc(p.name || nameOf(emp))}</h2><span class="mut sm">${esc([p.role, p.dept].filter(Boolean).join(' · '))}</span></div></div>
   <p class="mut sm" style="margin:12px 0 0">${fmt(S.date, { weekday: 'long', day: 'numeric', month: 'long' })} · filed ${recent.length} of the last 14 days</p>
   ${en ? `<table><thead><tr><th>Task</th><th>Type</th><th>Status</th><th style="text-align:right">Hours</th></tr></thead><tbody>${(en.tasks || []).map(x => `<tr><td>${esc(x.t)}</td><td>${esc(x.c)}</td><td><span class="tag ${x.s === 'Done' ? 'ok' : x.s === 'Blocked' ? 'bl' : 'wip'}">${esc(x.s)}</span></td><td class="n">${esc(x.h)}</td></tr>`).join('')}</tbody></table>
   <div class="meta"><div><b>Win</b>${esc(en.win || '—')}</div><div><b>Blockers</b>${esc(en.block || '—')}</div><div><b>Plan for tomorrow</b>${esc(en.plan || '—')}</div><div><b>Worked from · energy</b>${esc(en.mode || '—')} · ${esc(en.energy || '—')}/5</div></div>`
   : `<p style="margin-top:16px">Nothing filed for this day yet.</p>`}`;
  const dlg = $('#dlg'); dlg.showModal(); $('#dlgX').onclick = () => dlg.close();
});
$('#dlg').addEventListener('click', e => { if (e.target.id === 'dlg') e.target.close(); });
render();
