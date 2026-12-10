/**
 * SNBP ERP — free mailer (Google Apps Script, runs on the Gmail account that owns the Firebase project).
 *
 * What it does
 *   • Every 5 minutes: sends queued emails from Firestore "outbox" (welcome with one-time password,
 *     leave requests to approvers, leave decisions to staff), then deletes each sent item.
 *   • Once a day at the reminder hour (Institute settings, default 7 PM India time, skipping Sundays
 *     and holidays): emails each active staff member who hasn't filed today, listing missing days in
 *     the last 7 working days and missing required profile details.
 *
 * Setup (once): paste this file and appsscript.json into a new Apps Script project, set PROJECT_ID,
 * then run "setup" and allow the permissions. Consumer Gmail can send about 100 emails a day.
 */
const PROJECT_ID = 'snbp-daily-task';
const LOGIN_DOMAIN = 'snbp.staff';
const TZ = 'Asia/Kolkata';
const BASE = 'https://firestore.googleapis.com/v1/projects/' + PROJECT_ID + '/databases/(default)/documents';
const REQUIRED = [['phone', 'Mobile number'], ['dob', 'Date of birth'], ['gender', 'Gender'], ['address', 'Current address'], ['city', 'City'], ['doj', 'Date of joining'], ['empType', 'Employment type'], ['experience', 'Total experience'], ['qualification', 'Highest qualification'], ['emName', 'Emergency contact name'], ['emRel', 'Emergency contact relationship'], ['emPhone', 'Emergency contact phone']];

/* ---------- run once ---------- */
function setup() {
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('tick').timeBased().everyMinutes(5).create();
  const cs = list_('colleges'), s = settings_(cs.length ? cs[0]._id : '');
  Logger.log('Connected to Firestore. ' + cs.length + ' college(s). First: ' + s.orgName + '. Mailer runs every 5 minutes; reminders at ' + s.reminderHour + ':00.');
}
function sendTestEmail() { MailApp.sendEmail(Session.getActiveUser().getEmail(), 'SNBP ERP mailer is working', 'This is a test from the SNBP ERP mailer.'); }
function sendRemindersNow() { reminders_(true); }

/* ---------- every 5 minutes ---------- */
function tick() {
  const lock = LockService.getScriptLock(); if (!lock.tryLock(5000)) return;
  try { outbox_(); reminders_(false); } finally { lock.releaseLock(); }
}

/* ---------- Firestore REST ---------- */
function api_(method, path, payload) {
  const r = UrlFetchApp.fetch(BASE + path, { method: method, contentType: 'application/json', payload: payload ? JSON.stringify(payload) : null, headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
  const code = r.getResponseCode();
  if (code === 404) return null;
  if (code >= 300) throw new Error('Firestore ' + code + ': ' + r.getContentText().slice(0, 300));
  const t = r.getContentText(); return t ? JSON.parse(t) : {};
}
function val_(v) {
  if (!v) return null;
  if ('stringValue' in v) return v.stringValue; if ('integerValue' in v) return Number(v.integerValue); if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue; if ('nullValue' in v) return null; if ('timestampValue' in v) return v.timestampValue;
  if ('mapValue' in v) return obj_(v.mapValue.fields || {}); if ('arrayValue' in v) return (v.arrayValue.values || []).map(val_); return null;
}
function obj_(f) { const o = {}; for (const k in f) o[k] = val_(f[k]); return o; }
function list_(col) { const out = []; let tok = ''; do { const r = api_('get', '/' + col + '?pageSize=300' + (tok ? '&pageToken=' + encodeURIComponent(tok) : '')); ((r && r.documents) || []).forEach(d => { const o = obj_(d.fields || {}); o._id = d.name.split('/').pop(); out.push(o); }); tok = r && r.nextPageToken; } while (tok); return out; }
function get_(path) { const r = api_('get', '/' + path); return r ? obj_(r.fields || {}) : null; }
function del_(path) { api_('delete', '/' + path); }
const APP_URL = 'https://snbpwakadcampus.github.io/DailyTask/app.html';
// Settings of one college (multi-college) — or of the original single-college layout when cid is empty.
function settings_(cid) {
  const s = get_(cid ? 'colleges/' + cid + '/settings/main' : 'settings/main') || {}, c = cid ? (get_('colleges/' + cid) || {}) : {};
  return { cid: cid || '', orgName: s.orgName || c.short || c.name || 'SNBP', collegeName: c.name || s.orgName || 'SNBP', appUrl: (s.appUrl || APP_URL).split('?')[0] + (cid ? '?c=' + encodeURIComponent(cid) : ''), reminderHour: Number(s.reminderHour || 19), holidays: s.holidays || [], leaveTypes: s.leaveTypes || [], active: c.active !== false };
}
const base_ = cid => cid ? 'colleges/' + cid + '/' : '';

/* ---------- emails ---------- */
function realEmail_(st) { const e = (st && (st.email || st.authEmail)) || ''; return e && e.indexOf('@' + LOGIN_DOMAIN) < 0 ? e : ''; }
function esc_(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function shell_(S, title, inner) {
  return '<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:auto;color:#1a1817">'
    + '<div style="background:#1a1817;color:#f6ece8;padding:16px 22px;border-radius:12px 12px 0 0;font-weight:800;font-size:18px">' + esc_(S.orgName) + ' ERP</div>'
    + '<div style="background:#fffaf8;border:1px solid #efcfc6;border-top:0;padding:22px;border-radius:0 0 12px 12px"><h2 style="margin:0 0 12px;font-size:20px">' + esc_(title) + '</h2>' + inner
    + '<p style="margin:22px 0 0"><a href="' + esc_(S.appUrl) + '" style="background:#0d7680;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:700;display:inline-block">Open ' + esc_(S.orgName) + ' ERP</a></p>'
    + '<p style="color:#6b5d58;font-size:12px;margin-top:22px">This is an automatic message from the ' + esc_(S.orgName) + ' ERP.</p></div></div>';
}
function send_(to, subject, html, S) { MailApp.sendEmail({ to: to, subject: subject, htmlBody: html, name: S.orgName + ' ERP' }); }
function fmtD_(d) { return Utilities.formatDate(new Date(d + 'T12:00:00+05:30'), TZ, 'EEE d MMM'); }
function typeName_(S, code) { const t = S.leaveTypes.filter(x => x.code === code)[0]; return t ? t.name : code; }

function outbox_() {
  const items = list_('outbox'); if (!items.length) return;
  const cache = {};
  items.slice(0, 40).forEach(m => {
    try {
      const S = cache[m.cid || ''] || (cache[m.cid || ''] = settings_(m.cid || ''));
      const st = get_(base_(m.cid) + 'staff/' + m.toUid), to = realEmail_(st), d = m.data || {};
      if (to && MailApp.getRemainingDailyQuota() > 0) {
        if (m.kind === 'welcome') send_(to, 'Your ' + S.orgName + ' ERP login', shell_(S, 'Welcome, ' + (d.name || st.name).split(' ')[0] + '!',
          '<p>Your ' + (d.role ? '<b>' + esc_(d.role) + '</b> ' : 'staff ') + 'account for <b>' + esc_(d.college || S.collegeName) + '</b> is ready.</p><table style="font-size:15px;border-collapse:collapse"><tr><td style="padding:4px 12px 4px 0;color:#6b5d58">Login</td><td><b>' + esc_(d.empId) + '</b> or <b>' + esc_(to) + '</b></td></tr>'
          + '<tr><td style="padding:4px 12px 4px 0;color:#6b5d58">One-time password</td><td><b style="font-size:18px;letter-spacing:1px">' + esc_(d.tempPw) + '</b></td></tr></table>'
          + '<p>When you sign in for the first time you will set your own password and fill in your profile. After that, file your <b>daily activity</b> every evening — it takes two minutes.</p>'), S);
        else if (m.kind === 'leave_request') send_(to, 'Leave request: ' + d.name + ' (' + d.days + ' day' + (d.days == 1 ? '' : 's') + ')', shell_(S, 'Leave request waiting for you',
          '<p><b>' + esc_(d.name) + '</b> applied for <b>' + esc_(typeName_(S, d.type)) + '</b>: ' + fmtD_(d.from) + (d.to !== d.from ? ' – ' + fmtD_(d.to) : '') + ' (' + d.days + ' day' + (d.days == 1 ? '' : 's') + ').</p>'
          + (d.via ? '<p>Recommended by ' + esc_(d.via) + '.</p>' : '') + '<p style="color:#6b5d58">Reason: ' + esc_(d.reason) + '</p><p>Open <b>Leave → Approvals</b> to approve or reject.</p>'), S);
        else if (m.kind === 'appraisal') send_(to, d.final ? 'Your appraisal for ' + d.ay + ' is final' : 'Appraisal to review: ' + d.name, shell_(S, d.final ? 'Your appraisal is finalised' : 'An appraisal is waiting for your review',
          d.final ? '<p>Your performance appraisal for <b>' + esc_(d.ay) + '</b> has been finalised: <b>' + esc_(d.score) + '/5 · ' + esc_(d.grade) + '</b>.</p><p>Open <b>Performance appraisal</b> to read the remarks.</p>'
                  : '<p><b>' + esc_(d.name) + '</b> submitted their self-appraisal for <b>' + esc_(d.ay) + '</b>.</p><p>Open <b>Performance appraisal → To review</b> to rate it.</p>'), S);
        else if (m.kind === 'leave_decision') send_(to, 'Your leave request: ' + ({ approved: 'approved', rejected: 'not approved', pending_principal: 'recommended by HOD' }[d.status] || d.status), shell_(S,
          d.status === 'approved' ? 'Leave approved ✓' : d.status === 'rejected' ? 'Leave not approved' : 'Leave recommended — now with the Principal',
          '<p>Your <b>' + esc_(typeName_(S, d.type)) + '</b> for ' + fmtD_(d.from) + (d.to !== d.from ? ' – ' + fmtD_(d.to) : '') + ' was ' + ({ approved: 'approved', rejected: 'not approved', pending_principal: 'recommended and sent to the Principal' }[d.status] || d.status) + ' by ' + esc_(d.by) + '.</p>'
          + (d.note ? '<p style="color:#6b5d58">Note: “' + esc_(d.note) + '”</p>' : '')), S);
      }
      del_('outbox/' + m._id);
    } catch (e) { Logger.log('outbox ' + m._id + ': ' + e); }
  });
}

/* ---------- evening reminders ---------- */
function reminders_(force) {
  let cids = [];
  try { cids = list_('colleges').filter(c => c.active !== false).map(c => c._id); } catch (e) {}
  if (!cids.length) cids = [''];
  cids.forEach(cid => { try { remindCollege_(cid, force); } catch (e) { Logger.log('reminders ' + cid + ': ' + e); } });
}
function remindCollege_(cid, force) {
  const S = settings_(cid), now = new Date(), B = base_(cid);
  const today = Utilities.formatDate(now, TZ, 'yyyy-MM-dd'), hour = Number(Utilities.formatDate(now, TZ, 'H'));
  const props = PropertiesService.getScriptProperties();
  const pk = 'remindedOn_' + (cid || 'main');
  if (!force && (hour < S.reminderHour || props.getProperty(pk) === today)) return;
  if (!force) props.setProperty(pk, today);
  const isOff = d => new Date(d + 'T12:00:00+05:30').getDay() === 0 || S.holidays.indexOf(d) >= 0;
  if (isOff(today) && !force) return;
  // last 7 working days including today
  const work = []; let t = new Date(today + 'T12:00:00+05:30');
  while (work.length < 7) { const d = Utilities.formatDate(t, TZ, 'yyyy-MM-dd'); if (!isOff(d)) work.push(d); t = new Date(t.getTime() - 864e5); }
  const days = {}; work.forEach(d => { days[d] = get_(B + 'days/' + d) || {}; });
  const staff = list_(B + 'staff').filter(s => s.active && realEmail_(s));
  let sent = 0;
  staff.forEach(s => {
    if (MailApp.getRemainingDailyQuota() < 5) return;
    const created = s.createdAt ? Utilities.formatDate(new Date(Number(s.createdAt)), TZ, 'yyyy-MM-dd') : '';
    const missing = work.filter(d => !days[d][s.emp] && (!created || d >= created));
    const prof = get_(B + 'profiles/' + s._id) || {}, missProf = REQUIRED.filter(f => !prof[f[0]] || String(prof[f[0]]).trim() === '').map(f => f[1]);
    if (missing.indexOf(today) < 0 && !(missProf.length && new Date().getDay() === 1)) return; // filed today: only a Monday nudge for profile gaps
    if (!missing.length && !missProf.length) return;
    const first = (s.name || '').split(' ')[0];
    let inner = '';
    if (missing.length) inner += '<p>' + (missing.indexOf(today) >= 0 ? 'You haven\'t filed <b>today\'s activity</b> yet.' : 'Some days are still missing.') + '</p>'
      + '<p style="margin:0 0 6px"><b>Missing days (last 7 working days):</b></p><ul style="margin:0 0 12px">' + missing.map(d => '<li>' + fmtD_(d) + '</li>').join('') + '</ul>';
    if (missProf.length) inner += '<p style="margin:0 0 6px"><b>Profile details still empty:</b></p><ul style="margin:0">' + missProf.map(x => '<li>' + esc_(x) + '</li>').join('') + '</ul>';
    send_(realEmail_(s), missing.indexOf(today) >= 0 ? 'Reminder: file today\'s activity' : 'Reminder: a few details are missing', shell_(S, 'Hi ' + first + ', a quick reminder', inner + '<p>It takes two minutes in the ERP.</p>'), S);
    sent++;
  });
  Logger.log((cid || 'main') + ': reminders sent ' + sent);
}
