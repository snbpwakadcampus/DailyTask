# SNBP Daily Task

A free daily activity log for the SNBP team. Every evening each employee signs in with their **Employee ID and password** and files the day's tasks, hours, win, blockers and plan for tomorrow. The **dashboard** shows the whole team by date, person and department, with a 28-day "rhythm grid", summaries, highlights, blockers and who has not filed yet. **Admins** open and close employee accounts and can download any period as a CSV for Excel.

- **Hosting:** GitHub Pages (free)
- **Logins and data:** Google Firebase, Spark plan (free, no card needed)
- **Team board (public, no login):** `https://snbpwakadcampus.github.io/DailyTask/`
- **Staff / Admin login:** `https://snbpwakadcampus.github.io/DailyTask/app.html`

The free Firebase plan allows 50,000 reads and 20,000 writes a day. A team of up to ~100 people opening the dashboard a few times a day stays well inside that.

---

## One-time setup (about 15 minutes)

### 1. Create the Firebase project
1. Go to <https://console.firebase.google.com> and sign in with the Google account that should own the data.
2. **Add project** → name it `snbp-daily-task` → you can turn Google Analytics off → **Create project**.

### 2. Turn on sign-in and the database
1. Left menu → **Build → Authentication** → **Get started** → **Sign-in method** → **Email/Password** → switch on the first toggle → **Save**.
2. Left menu → **Build → Firestore Database** → **Create database** → pick the location **asia-south1 (Mumbai)** → **Start in production mode** → **Create**.
3. In Firestore, open the **Rules** tab, delete what is there, paste the whole contents of [`firestore.rules`](firestore.rules) from this repository, and press **Publish**.

### 3. Connect the site to Firebase
1. Firebase console → ⚙ **Project settings** → **General** → under *Your apps* click the **`</>`** (Web) icon → nickname `DailyTask` → **Register app** (do not tick Firebase Hosting).
2. Firebase shows a block of code with `const firebaseConfig = { apiKey: "...", ... }`. Keep that page open.
3. In this GitHub repository open [`config.js`](config.js) → ✏ **Edit** → copy each value (`apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`) into the matching empty quotes → **Commit changes**.

These values are safe to have in a public repository: Firebase protects the data with the security rules from step 2, not by hiding this key.

### 4. Switch on GitHub Pages
1. In this repository: **Settings → Pages**.
2. **Source:** *Deploy from a branch*. **Branch:** `main`, folder `/ (root)` → **Save**.
3. After a minute the site is live at `https://snbpwakadcampus.github.io/DailyTask/`.

### 5. Add the site to Firebase's allowed list
Firebase console → **Authentication → Settings → Authorized domains → Add domain** → `snbpwakadcampus.github.io` → **Add**.

### 6. Create the first admin
Open the live site. Because no one has signed up yet, it shows **Create the first admin**. Fill in your name, an Employee ID (e.g. `ADMIN01`) and a password. This screen never appears again.

---

## Daily use

**Team board.** The main link opens a live, read-only board anyone can view without logging in: who has filed today, hours, wins, blockers, the last 14 days, and each person's full day on tap. **TV mode** fills the screen for a campus display. Anyone with the link can see it, so only share it where that is fine.

**Editing someone's details.** *People* → **Edit** next to their name → change name, designation or department → **Save changes**. The Employee ID is their login and can't be changed.

**Admin: adding an employee.** *People* tab → name, Employee ID, designation, department → a temporary password is filled in for you → **Open account**. Press **Copy message** and send it to the employee on WhatsApp or email. Tick *Admin* for anyone who should manage accounts too.

**Employee: every evening.** Open the site → *My day* → add tasks with type, hours and status → win, blockers, plan, energy → **File my day**. You can edit today's entry any time, and fill in up to 7 days back if you missed one. Change your password under *My account*.

**Dashboard.** Choose Day / Week / Month, a date, a person or department, or search the work text. Tap any square in the rhythm grid to jump to that person's day. Admins can **Download CSV** of exactly what is filtered.

**Someone forgot their password.** *People* → **Reset password** and follow the two steps shown (delete the old login in Firebase → Authentication → Users, then **Recreate login**). Their past entries are kept. If you give someone a real email address as their Employee ID, the reset is one click: Firebase emails them a link.

**Someone leaves.** *People* → **Close account**. They can no longer sign in, and their past entries stay on the dashboard history and in CSV exports.

---

## Changing settings
Edit [`config.js`](config.js):
- `closeHour`: when the evening log closes (24-hour clock, default `21` = 9 PM).
- `orgName`: name shown in the header.
- `loginDomain`: leave as is. Employee IDs become login names like `emp014@snbp.staff`; no email is ever sent to them.

## Files
| File | What it is |
|---|---|
| `index.html` + `board.js` | Public team board (no login) |
| `app.html` | Staff / admin app layout |
| `app.css` | The look |
| `app.js` | The app: sign-in, daily form, dashboard, accounts |
| `config.js` | Your Firebase settings and options |
| `firestore.rules` | Database security rules (paste into Firebase) |

## Backups
Admins can download any month as CSV from the dashboard. For a full backup, use Firebase console → Firestore → *Import/Export* (needs the paid plan) or download month-by-month CSVs.
