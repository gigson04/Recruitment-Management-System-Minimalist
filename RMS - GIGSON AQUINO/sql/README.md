# Database setup and compatibility

The app uses the original RMS table family: `users`, `job_postings`, `applicants`, `applications`, `screenings`, `interviews`, `hiring`, and `employees`.

The `applications` table links an applicant to a job posting; it should reference both records. Authentication passwords are managed by Supabase Auth and must not be stored in `public.users` or another application table. The public `users` row stores the account's application role and status, not its password.

## Existing RMS database

1. Make a fresh Supabase backup before changing the schema. On the Free plan, use the manual CLI backup steps in `manuals/BACKUP-RECOVERY.md`; dashboard automatic backups are not included.
2. Confirm that the existing database has the original RMS tables listed above. This release does not include the original base-schema file; do not recreate or replace a database that contains your current data.
3. Run the read-only `role-access-preflight.sql` in the Supabase SQL Editor and compare its table/column and policy output with the expected schema. Stop if required fields/tables are missing or the output differs from your live setup.
4. In the Supabase SQL Editor, review and run `existing-project-extension.sql`. It is the additive migration copied from the existing multi-page RMS and adjusted for the status values used by this application. It adds the applicant/Auth link, saved screening rubric, employee table, status history, and interim role-aware RLS policies.
   It also adds database triggers that reject out-of-order application stage changes and employee records without a matching Hired application.
5. Review and run `applicant-self-registration.sql` to create the Auth signup trigger and policies. The app marks self-service signups with `account_type: Applicant`, and the trigger only auto-creates/links records for those accounts; staff accounts are not downgraded to Applicant.
6. Review and run `role-access-alignment.sql` to replace interim and legacy RLS policies with the role matrix. It replaces every policy on its listed RMS tables because permissive policies are combined with OR. Do not use the app between migrations.
7. Test with separate fake accounts for each role and try both allowed and denied API operations before using real applicant data.

These SQL files target the original RMS schema. They have not been executed against your live Supabase database in this environment. Read the SQL before running it and test in a staging project where possible. Rerunning a migration can still fail if your existing database has unexpected constraint names or incompatible legacy values. Do not say the role controls or backup recovery are live-verified until the migration and restore drill have succeeded in staging.

### Fix the missing screening rubric column

If the Screening page reports `column screenings.criteria_scores does not exist`, run `fix-screening-rubric-column.sql` in the Supabase SQL Editor. It adds the JSONB rubric column without changing existing scores; existing rows receive an empty rubric. The full existing-project extension also adds this column, so this focused patch is only needed if that migration was not run or the column is still missing.

## Do not run the alternate schema

`alternate-standalone-schema.sql` creates a separate `rms_*` table family and is not used by `js/app.js`. Do not run it on the existing RMS database.
