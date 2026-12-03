-- Read-only live-project preflight for role-access-alignment.sql.
-- Run in the Supabase SQL Editor before the migration. These queries return
-- schema/policy metadata only; they do not read applicant records or write data.

select table_name, column_name, data_type, is_nullable
from information_schema.columns
where table_schema='public' and table_name in (
  'users','job_postings','applicants','applications','screenings','interviews',
  'hiring','employees','screening_criteria','application_status_history'
)
order by table_name, ordinal_position;

select schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
from pg_policies
where schemaname='public' and tablename in (
  'users','job_postings','applicants','applications','screenings','interviews',
  'hiring','employees','screening_criteria','application_status_history'
)
order by tablename, policyname;

select to_regprocedure('public.current_user_role()') as current_role_function,
       to_regprocedure('public.enforce_application_workflow_order()') as workflow_trigger_function,
       to_regprocedure('public.handle_new_applicant_user()') as applicant_signup_function;
