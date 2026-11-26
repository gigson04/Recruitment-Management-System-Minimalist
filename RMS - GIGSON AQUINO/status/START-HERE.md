# Start Here — Recruitment Management System

This folder contains the remodeled, minimalist RMS. The app uses Supabase for sign-in and recruitment records.

## 1. Start the app on Windows

1. Extract the ZIP completely.
2. Open the `RMS-Production-Release` folder.
3. From the project root, run **`py -3 -m http.server 8000 --bind 127.0.0.1`** in a terminal.
4. Open `http://127.0.0.1:8000/index.html` in your browser. Keep the terminal open and press **Ctrl+C** when finished.

If Windows says Python is not installed, install Python 3 and enable the installer option that adds Python to PATH. On macOS/Linux, run `python3 -m http.server 8000 --bind 127.0.0.1` instead.

## 2. Supabase sign-in

- Sign-in requires internet access, a configured Supabase project, a valid user account, and compatible database/RLS setup.

The local server makes browser routing and Supabase authentication behave more reliably than opening `index.html` directly. Signup confirmation links return to the same page where the account was created. Add `http://127.0.0.1:8000/index.html` to Supabase Dashboard → Authentication → URL Configuration → Redirect URLs when testing locally. Keep the local server running when you click the email link, and open the confirmation email in the same computer/browser environment. For a deployed site, add its exact HTTPS page URL to Redirect URLs and use that site when signing up.

## 3. Important files

- `js/labs/lab-03-09-jobs-applications.js` — job and application actions
- `js/labs/lab-10-15-screening-interviews.js` — screening and interview actions
- `js/labs/lab-16-18-hiring-employees.js` — selection, hiring, and user actions
- `js/record-actions.js` — shared registry for the lab-group modules

- `index.html` — screen structure, account forms, and app shell
- `css/app.css` — responsive monochrome interface and theme styles
- `js/app.js` — app logic, navigation, and Supabase workflows
- `js/config.js` — Supabase project URL and public/publishable browser key
- `sql/README.md` — database setup and migration warnings
- `sql/existing-project-extension.sql` — migration for the existing RMS tables
- `sql/applicant-self-registration.sql` — applicant signup/link trigger and related policies
- `sql/alternate-standalone-schema.sql` — **not used**; do not run against the existing RMS database
- `manuals/` — role guides and backup/recovery instructions
- `security/` — role matrix, security review, and deployment checklist
- `TEST-PLAN.md`, `LAB-COVERAGE.md` — manual test checklist and lab coverage notes
- `RMS-DIAGNOSTIC-REPORT.md` — the checks performed and remaining live-backend requirements

## 4. Before using real applicant data

Back up your Supabase project first. Read `sql/README.md`, check the current table/column/constraint names, and test the SQL in a staging project. Then test sign-in, signup/email confirmation, permissions for every role, application workflow, exports, and backup/restore using fake accounts. This environment could not execute the SQL against or verify the live Supabase backend.

Resume upload is not implemented in this build; the interface stores a URL/reference only. Configure private Supabase Storage and signed URLs before using real resumes.
