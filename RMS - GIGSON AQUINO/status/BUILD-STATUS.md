# Build Status — Recruitment Management System

**Creator:** Gigson Aquino  
**Package:** RMS Production Release  
**Reference:** supplied 37-laboratory Recruitment Management System manual

## Implemented in this release

- Responsive single-page workspace with mobile navigation and light/dark/system theme modes.
- Supabase Auth sign-in and role-based workspaces. Use Python's built-in server command in `status/START-HERE.md` to run it locally.
- Supabase Auth sign-in, applicant signup form, password reset, password update, sign-out, inactive-account check.
- Role-aware navigation for Administrator, HR Officer/Staff, Recruiter, Interviewer, Hiring Manager, Management, and Applicant.
- Job posting create/edit/close/reopen, applicant-facing job search/details, application submission/tracking and search/no-results states.
- Applicant profile registration/editing, contact/education/experience fields, resume URL/reference field.
- Screening history with automatic rubric total: Education 20 + Experience 25 + Technical Skills 30 + Certifications 10 + Resume Quality 15 = 100.
- Interview scheduling/evaluation, hiring decisions, and conversion of hired applicants to employee records; interview selector uses applicant and position labels.
- Dashboard/reports with live counts, CSV export, user management, role-specific PDF guides.
- Additive SQL extension for `applicants.auth_user_id`, screening rubric fields, and `employees` table/RLS policies.
- Security/deployment checklists and role-specific manuals.
- Demo role workspaces use the same navigation rules as the intended live roles. Demo records remain fictional and in-memory.
- Prepared `sql/role-access-alignment.sql` to replace permissive legacy RLS rules, scope interviewer evaluations, restrict direct record changes, validate hiring through RPCs, and expose aggregate-only Management reports.
- Interview evaluations save all five rubric scores; interviewers cannot change assignment or scheduling details.
- Updated role guides and documented a manual CLI backup/restore path for the Supabase Free plan.

## Static checks completed

- `node --check js/app.js` — pass.
- `node --check js/config.js` — pass.
- HTML parse of `index.html` — pass.
- Static scan for unsafe dynamic HTML interpolation — user/database strings in rendered table/form templates are escaped, subject to continued review.
- Historical Chromium workflow regression test (run against the removed local demo adapter): 15 workflow/action checks passed; seven extra tests passed for demo reset, job/applicant search and empty states, job details, creating an interview, CSP-safe report bars, and interviewer evaluation permissions. All eight role workspaces and their available navigation pages rendered without unhandled JavaScript exceptions. The report bars use CSP-safe CSS classes rather than inline style attributes.
- HTML local-reference scan found no missing local pages, scripts, stylesheets, or manual PDFs.
- SQL files reviewed as text; no live PostgreSQL execution was available.

## Not verified / actions still required

- No live Supabase Auth, database, Row Level Security, migration, or browser end-to-end test was run from this environment.
- Run `sql/existing-project-extension.sql` only after backing up the database, confirming the expected existing table/column names, and testing in staging.
- Applicant self-registration is configured to create or link an applicant record through `sql/applicant-self-registration.sql` after that trigger is reviewed and installed. Verify the Auth-to-applicant link in staging before enabling real self-service registration.
- Resume upload/storage is not implemented; the form stores a URL/reference only.
- The role-alignment migration and its database functions have not been executed against PostgreSQL. Back up first, confirm the actual live schema, review all policies it replaces, and test the migration plus direct API restrictions in staging.
- Configure Supabase redirect URLs, email confirmation, rate limits, HTTPS hosting headers, and manual backups; complete a restore drill.
- Do not use real applicant data until role-isolation, privacy, backup/recovery, and UAT checks pass.

This is a static release candidate prepared against the supplied manual and the existing legacy-table approach. It is not a claim of live deployment or production security certification.

## Current checks (3 December 2026)

- `node --check` passed for `js/app.js`, `js/page-views.js`, `js/demo-client.js`, and both evaluation/hiring modules.
- Node demo checks passed for role boundaries, Management aggregate results, and the candidate-selection-to-hiring path using fictional records.
- Live Supabase login, migration execution, RLS/API restrictions, and a Free plan backup restore have not been verified.

## Follow-up work completed (29 October 2026)

- Split JavaScript actions into lab-group modules for Labs 3–9, 10–15, and 16–18; each HTML page loads these modules before the shared action registry.

- Added the exact Lab 37 17-step sequence, stop conditions, and a link from the in-app user guide.
- Aligned application stage labels with the manual and prevented direct edits to workflow-managed stages. Interview scheduling now requires a Qualified screening, and a new interview must be scheduled before it can be evaluated.
- Added migration triggers that enforce application status order, require selection before a hiring decision, and require employee conversion to match a Hired application. The SQL has not been executed against PostgreSQL here; staging tests are still required.
- Added visible application-validation confirmation and explicit interview schedule/conduct/evaluation guidance.
- Added department, employment type, and status filters to job search; added per-job vacancy/application/hiring reports, applicant status/position/qualified/rejected/hired reports, time-to-hire and vacancy metrics, and seven dashboard charts.
- Removed the standalone Python launcher and its dependent batch files and tests at the user's request. Local runs use Python's built-in `http.server` command.
- `status/verify_release.ps1`: 295 structural checks passed after launcher removal. Node.js was not installed, so current JavaScript syntax parsing was skipped.
- Live Supabase, browser, RLS, migration, and database backup/restore tests remain unverified.
