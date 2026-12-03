# Supabase Free plan backup and recovery (Lab 33)

Supabase Free does not include automatic database backups. Keep a scheduled manual export outside this repository and perform a restore drill on a separate staging project. The export contains personal applicant information: encrypt it, restrict access, and apply your retention rules. See [Supabase's backup guide](https://supabase.com/docs/guides/platform/backups) and [Free plan backup FAQ](https://supabase.com/kb/faqs/platform/free-plan-backups).

## One-time setup

1. Install the Supabase CLI and PostgreSQL client tools on the trusted computer that will hold the backup.
2. In the Supabase Dashboard, copy the database connection string for the correct project. Use the direct connection if your network supports IPv6; otherwise use the session pooler. Keep the password private.
3. Enter the connection string into a shell prompt in a password manager or secure environment variable. Never put it in a committed file, screenshot, or chat. The commands below assume `SUPABASE_DB_URL` is set in the current shell.
4. Create an encrypted, access-controlled destination outside the project folder, such as an approved private cloud drive or encrypted external disk.

## Take a manual backup

Pause database writes where practical and record the project reference, timestamp, operator, and destination in the backup log. Run the following with the Supabase CLI:

```sh
supabase db dump --remote="$SUPABASE_DB_URL" --role-only -f roles.sql
supabase db dump --remote="$SUPABASE_DB_URL" -f schema.sql
supabase db dump --remote="$SUPABASE_DB_URL" --data-only --use-copy -x "storage.buckets_vectors" -x "storage.vector_indexes" -f data.sql
```

Store all three exports together in a dated, encrypted folder. Confirm each file exists and is non-empty, then record file sizes and SHA-256 checksums. Verify that the folder is not inside the Git repository. Do not treat browser cache, local storage, or the app's demo data as backups.

Supabase's CLI dump excludes managed schemas such as `auth` and `storage`. This RMS currently stores resume URLs/references rather than uploaded files, but any Storage objects must be backed up separately. Auth users, passwords, project settings, email templates, redirect URLs, secrets, and edge functions also need separate recovery procedures; passwords cannot be exported and should be reset or users re-invited after recovery.

## Restore drill (staging project only)

Never test a restore against the live project. Create a separate staging Supabase project and verify the destination reference before running any restore command. Restore the roles, schema, then data exports:

```sh
psql "$STAGING_DB_URL" -v ON_ERROR_STOP=1 -f roles.sql
psql "$STAGING_DB_URL" -v ON_ERROR_STOP=1 -f schema.sql
psql "$STAGING_DB_URL" -v ON_ERROR_STOP=1 -f data.sql
```

Recreate or re-invite test Auth users in staging, reapply Auth configuration, and restore any Storage objects separately. Confirm the RMS tables and policies exist, compare record counts against the backup log, and sign in with fake accounts to check job browsing, application submission, screening, interview evaluation, hiring, reporting, and role restrictions. Record errors and elapsed recovery time. Keep production traffic on the original project until the staging restore is verified.

## Backup cadence and evidence

Choose a cadence that matches how much data you can afford to re-enter (for a live class demo, make a backup before each presentation or data-changing session). Rotate old exports according to the project's data-retention rules. Record the backup date, method, destination, checksums, restore-drill date, result, and recovery time. Never attach the backup itself to a report or public repository.

CLI flags and project plan features can change; check the [Supabase CLI `db dump` reference](https://supabase.com/docs/reference/cli/global-flags) before the first export.
