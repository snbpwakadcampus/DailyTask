# SNBP ERP

A free, ready-to-use ERP for one or many colleges. **Live: platform + Staff & HR + Academics + Reports + Appraisal.**

## Multi-college platform
- **Main admin** (you) sees **All colleges**, opens a new college in one form, and can enter any college to help.
- Each new college gets its **own admin**, who receives an **email with their login and one-time password**, then adds their own staff, classes and students. Colleges cannot see each other's data.
- Each college has its own login link `app.html?c=<college-code>` and its own public board `./?c=<college-code>`.
- The first time the existing SNBP admin signs in after this update, the original data moves into the first college **SNBP Wakad Campus** (`snbp-wakad`).

## Academics
- **Classes & subjects**: program, year, semester, division, academic year, class teacher, subjects with faculty.
- **Students**: full records with parent details; paste from Excel/CSV to import a whole class; promote a class to the next semester (history kept).
- **Attendance**: per lecture and subject; everyone present by default, tap the absentees or type their roll numbers; month summary and students below the target.
- **Marks & exams**: exam types from settings (internal, mid, end-semester, practical); fast keyboard entry; result sheet with ranks and grades.
- **Reports**: pick a student, tick what to include (details, parent, attendance summary / by subject / by month, marks by exam, result & grade, remarks, signatures), choose **academic year, semesters or months**, and print a polished report card for parents. A matching **staff report** covers daily activity, leave, teaching load, lectures recorded and appraisal.
- **Performance appraisal**: yearly self-appraisal (teaching, research, contribution, self-ratings) → HOD review → Principal's final score, grade and recommendation, with figures pulled automatically from the ERP.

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

**Coming next** (shown in the app): Recruitment, Admissions, Timetable, Fees, Library, Payroll, and a parent login.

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

## Data (Firestore)
Platform: `supers` (main admins), `colleges` (one per college), `users` (account → college), `logins` (college~ID or email → login), `outbox` (emails waiting), `meta/platform`.
Per college, under `colleges/<code>/`: `staff`, `profiles`, `roster`, `days`, `leaves`, `notices`, `settings/main`, `classes`, `students`, `attendance` (one document per class per month), `exams` (one per class per semester), `appraisals`.

## Backups
Admins can download any period's activity as CSV from **Team activity**. Firebase's automatic backups need the paid plan.
