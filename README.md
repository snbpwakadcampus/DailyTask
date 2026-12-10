# SNBP ERP

A free, ready-to-use ERP for the institute. **Phase 1 (live): Staff & HR core.**

| Link | What it is |
|---|---|
| `https://snbpwakadcampus.github.io/DailyTask/` | **Public team board**: live daily activity, no login |
| `https://snbpwakadcampus.github.io/DailyTask/app.html` | **ERP login** for all staff and admins |

Hosting: GitHub Pages (free). Logins and data: Firebase Spark plan (free). Emails: Google Apps Script on the institute Gmail (free, about 100 a day).

## Who can do what

| Level | Can |
|---|---|
| **Admin** | Everything: open, edit and close accounts (including sub-admins), settings, all data |
| **Sub-admin** | Same as Admin, except creating or changing Admins |
| **Principal / Director** | See everyone's activity and profiles, approve all leave, post notices to everyone |
| **HOD / Program Lead** | See own department, recommend leave for own department, post department notices |
| **Faculty (Teaching)** / **Non-teaching staff** | Own daily activity, profile, leave requests; read notices and directory |

Leave flow: employee → HOD recommends → Principal approves. HOD → Principal. Principal / Sub-admin → Admin. Each step emails the next approver and the applicant.

## Modules (phase 1)
- **Home**: what each person needs to do today (file the log, missing days, profile %, approvals waiting)
- **Daily activity**: two-minute evening log; missed days one tap away; "repeat yesterday's tasks"
- **Team activity**: by date, person and department; 28-day grid; CSV export; print
- **Leave**: apply, balances per type, approvals, who's on leave today
- **Notices**: for everyone, teaching, non-teaching or one department; pin; expiry date
- **Directory**: everyone by level and department
- **My profile**: personal, employment, qualification, identity and bank, emergency contact
- **People & accounts** (Admin, Sub-admin): create, edit, promote, close; welcome emails
- **Institute settings** (Admin, Sub-admin): name, departments, leave types and quotas, holidays, log and reminder times

**Coming next** (shown in the app): Recruitment, Students & admissions, Attendance, Timetable, Fees, Examinations, Library, Payroll.

## New staff, step by step
1. Admin → **People & accounts → + New staff account**: name, Employee ID, email, level, designation, department. A one-time password is filled in.
2. Within 5 minutes they get a **welcome email** with their login and one-time password. The screen also shows a copyable message.
3. At first login they **must set their own password**, then **fill in their basic profile**. Only after that does the ERP open.
4. Every evening at the reminder hour, anyone who hasn't filed gets a **reminder email** listing their missing days and missing profile details.

Login works with **email or Employee ID**. "Forgot password?" on the login page emails a reset link.

## One-time setup (already done for SNBP)
1. **Firebase** project `snbp-daily-task`: Email/Password sign-in on; Firestore (Mumbai) created; [`firestore.rules`](firestore.rules) published; `snbpwakadcampus.github.io` added to Authentication → Settings → Authorized domains.
2. **Site**: Firebase web settings in [`config.js`](config.js); GitHub Pages on `main` / root.
3. **Emails**: go to <https://script.google.com>, signed in as the Gmail account that owns the Firebase project → **New project** → paste [`apps-script/Code.gs`](apps-script/Code.gs) → Project settings → tick *Show "appsscript.json"* → paste [`apps-script/appsscript.json`](apps-script/appsscript.json) → run **setup** → allow the permissions. Run **sendTestEmail** to check.

After changing `firestore.rules`, paste it into Firebase → Firestore → Rules → **Publish** again.

## Files
| Path | What it is |
|---|---|
| `index.html`, `board.js` | Public team board |
| `app.html`, `css/erp.css` | ERP page and styles |
| `js/core.js`, `js/data.js`, `js/main.js` | Shared code: Firebase, roles, data, sign-in and navigation |
| `js/views/*.js` | One file per module, so new modules can be added later |
| `config.js` | Firebase settings |
| `firestore.rules` | Database security rules |
| `apps-script/` | Free email sender (welcome, leave, reminders) |

## Data (Firestore collections)
`staff` (accounts and levels), `profiles` (private details), `roster` (public names for the board), `logins` (email or ID → login), `days` (daily activity, one document per day), `leaves`, `notices`, `settings/main`, `outbox` (emails waiting to be sent), `meta/setup`.

## Backups
Admins can download any period's activity as CSV from **Team activity**. Firebase's automatic backups need the paid plan.
