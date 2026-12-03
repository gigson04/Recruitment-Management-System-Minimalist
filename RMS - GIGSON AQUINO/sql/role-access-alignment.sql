-- Role access alignment for the existing RMS schema.
-- Preconditions: review/backup the live project, then apply
-- existing-project-extension.sql and applicant-self-registration.sql first.
-- This replaces ALL existing RLS policies on the listed RMS tables. Review
-- custom policies before applying; do not run against an unverified schema.

begin;

create or replace function public.current_user_role()
returns text
language sql stable security definer
set search_path = public, pg_temp
as $$
  select u.role from public.users u
  where u.user_id = auth.uid() and u.status = 'Active'
  limit 1
$$;
revoke all on function public.current_user_role() from public;
grant execute on function public.current_user_role() to authenticated;

create or replace function public.current_user_username()
returns text language sql stable security definer
set search_path=public,pg_temp
as $$ select u.username from public.users u where u.user_id=auth.uid() and u.status='Active' limit 1 $$;
revoke all on function public.current_user_username() from public;
grant execute on function public.current_user_username() to authenticated;

create or replace function public.rms_application_is_assigned(p_application_id uuid)
returns boolean language sql stable security definer set search_path=public,pg_temp
as $$ select exists(select 1 from public.interviews i where i.application_id=p_application_id and i.interviewer=public.current_user_username()) $$;
create or replace function public.rms_application_is_mine(p_application_id uuid)
returns boolean language sql stable security definer set search_path=public,pg_temp
as $$ select exists(select 1 from public.applications ap join public.applicants a using(applicant_id) where ap.application_id=p_application_id and a.auth_user_id=auth.uid()) $$;
create or replace function public.rms_applicant_is_visible(p_applicant_id uuid)
returns boolean language plpgsql stable security definer set search_path=public,pg_temp as $$
declare v_role text := public.current_user_role();
begin
  if v_role in ('Administrator','HR Staff','HR Officer') then return true; end if;
  if v_role in ('Recruiter','Hiring Manager') then return exists(select 1 from public.applications ap where ap.applicant_id=p_applicant_id); end if;
  if v_role='Interviewer' then return exists(select 1 from public.applications ap where ap.applicant_id=p_applicant_id and public.rms_application_is_assigned(ap.application_id)); end if;
  if v_role='Applicant' then return exists(select 1 from public.applicants a where a.applicant_id=p_applicant_id and a.auth_user_id=auth.uid()); end if;
  return false;
end $$;
revoke all on function public.rms_application_is_assigned(uuid) from public;
revoke all on function public.rms_application_is_mine(uuid) from public;
revoke all on function public.rms_applicant_is_visible(uuid) from public;
grant execute on function public.rms_application_is_assigned(uuid) to authenticated;
grant execute on function public.rms_application_is_mine(uuid) to authenticated;
grant execute on function public.rms_applicant_is_visible(uuid) to authenticated;

-- Drop every prior policy on these tables. PostgreSQL combines permissive
-- policies with OR, so leaving an old policy can silently defeat restrictions.
do $$
declare p record;
begin
  for p in select schemaname, tablename, policyname from pg_policies
    where schemaname='public' and tablename = any(array[
      'users','job_postings','applicants','applications','screenings','interviews',
      'hiring','employees','screening_criteria','application_status_history'
    ])
  loop
    execute format('drop policy %I on %I.%I', p.policyname, p.schemaname, p.tablename);
  end loop;
end $$;

alter table public.users enable row level security;
alter table public.job_postings enable row level security;
alter table public.applicants enable row level security;
alter table public.applications enable row level security;
alter table public.screenings enable row level security;
alter table public.interviews enable row level security;
alter table public.hiring enable row level security;
alter table public.employees enable row level security;
alter table public.screening_criteria enable row level security;
alter table public.application_status_history enable row level security;

-- Administrator has full access. HR Staff is a retained legacy alias for HR Officer.
create policy rms_users_admin on public.users for all to authenticated
  using (public.current_user_role()='Administrator') with check (public.current_user_role()='Administrator');
create policy rms_users_interviewer_directory on public.users for select to authenticated
  using (role='Interviewer' and status='Active' and public.current_user_role() in ('HR Staff','HR Officer','Recruiter','Administrator'));
create policy rms_users_self_read on public.users for select to authenticated using (user_id=auth.uid());

create policy rms_jobs_read on public.job_postings for select to authenticated using (
  public.current_user_role() in ('Administrator','HR Staff','HR Officer','Recruiter','Interviewer','Hiring Manager')
  or (public.current_user_role()='Applicant' and status='Open' and closing_date >= current_date)
);
create policy rms_jobs_manage on public.job_postings for all to authenticated
  using (public.current_user_role() in ('Administrator','Recruiter'))
  with check (public.current_user_role() in ('Administrator','Recruiter'));

create policy rms_applicants_read on public.applicants for select to authenticated using (
  public.rms_applicant_is_visible(applicant_id)
);
create policy rms_applicants_staff_manage on public.applicants for all to authenticated
  using (public.current_user_role() in ('Administrator','HR Staff','HR Officer'))
  with check (public.current_user_role() in ('Administrator','HR Staff','HR Officer'));
create policy rms_applicants_self_update on public.applicants for update to authenticated
  using (public.current_user_role()='Applicant' and auth_user_id=auth.uid())
  with check (public.current_user_role()='Applicant' and auth_user_id=auth.uid());

create policy rms_applications_read on public.applications for select to authenticated using (
  public.current_user_role() in ('Administrator','HR Staff','HR Officer','Recruiter','Hiring Manager')
  or (public.current_user_role()='Interviewer' and public.rms_application_is_assigned(application_id))
  or (public.current_user_role()='Applicant' and public.rms_application_is_mine(application_id))
);
create policy rms_applications_insert_own on public.applications for insert to authenticated with check (
  public.current_user_role()='Applicant' and status='Submitted'
  and exists (select 1 from public.applicants a where a.applicant_id=applications.applicant_id
    and a.auth_user_id=auth.uid() and a.status='Active'
    and nullif(trim(a.first_name),'') is not null and nullif(trim(a.last_name),'') is not null
    and nullif(trim(a.email),'') is not null and nullif(trim(a.contact_no),'') is not null
    and nullif(trim(a.address),'') is not null and nullif(trim(a.education),'') is not null
    and nullif(trim(a.experience),'') is not null and nullif(trim(a.skills),'') is not null)
  and exists (select 1 from public.job_postings j where j.job_id=applications.job_id
    and j.status='Open' and j.closing_date>=current_date)
);
create policy rms_applications_staff_update on public.applications for update to authenticated
  using (public.current_user_role() in ('Administrator','HR Staff','HR Officer','Recruiter'))
  with check (public.current_user_role() in ('Administrator','HR Staff','HR Officer','Recruiter'));

create policy rms_screenings_read on public.screenings for select to authenticated
  using (public.current_user_role() in ('Administrator','HR Staff','HR Officer','Recruiter'));
create policy rms_screenings_manage on public.screenings for all to authenticated
  using (public.current_user_role() in ('Administrator','HR Staff','HR Officer','Recruiter'))
  with check (public.current_user_role() in ('Administrator','HR Staff','HR Officer','Recruiter'));

create policy rms_interviews_read on public.interviews for select to authenticated using (
  public.current_user_role() in ('Administrator','Recruiter')
  or (public.current_user_role()='Interviewer' and exists (
    select 1 where public.current_user_username()=interviews.interviewer
  ))
);
create policy rms_interviews_manage on public.interviews for all to authenticated
  using (public.current_user_role() in ('Administrator','Recruiter'))
  with check (public.current_user_role() in ('Administrator','Recruiter'));
create policy rms_interviews_assigned_update on public.interviews for update to authenticated
  using (public.current_user_role()='Interviewer' and exists (
    select 1 where public.current_user_username()=interviews.interviewer
  ))
  with check (public.current_user_role()='Interviewer' and exists (
    select 1 where public.current_user_username()=interviews.interviewer
  ));

create policy rms_hiring_read on public.hiring for select to authenticated
  using (public.current_user_role() in ('Administrator','Hiring Manager'));
create policy rms_hiring_manage on public.hiring for all to authenticated
  using (public.current_user_role() in ('Administrator','Hiring Manager'))
  with check (public.current_user_role() in ('Administrator','Hiring Manager'));
create policy rms_employees_admin on public.employees for all to authenticated
  using (public.current_user_role()='Administrator') with check (public.current_user_role()='Administrator');
create policy rms_criteria_read on public.screening_criteria for select to authenticated
  using (public.current_user_role() in ('Administrator','HR Staff','HR Officer','Recruiter'));
create policy rms_criteria_manage on public.screening_criteria for all to authenticated
  using (public.current_user_role() in ('Administrator','HR Staff','HR Officer','Recruiter'))
  with check (public.current_user_role() in ('Administrator','HR Staff','HR Officer','Recruiter'));
create policy rms_history_read on public.application_status_history for select to authenticated
  using (public.current_user_role() in ('Administrator','HR Staff','HR Officer','Recruiter','Hiring Manager')
    or (public.current_user_role()='Interviewer' and public.rms_application_is_assigned(application_id))
    or public.rms_application_is_mine(application_id));

grant select,update on public.users to authenticated;
grant select,insert,update,delete on public.job_postings to authenticated;
grant select,insert,update on public.applicants to authenticated;
grant select,insert,update on public.applications to authenticated;
grant select,insert,update,delete on public.screenings to authenticated;
grant select,insert,update,delete on public.interviews to authenticated;
grant select,insert,update,delete on public.hiring to authenticated;
grant select,insert,update,delete on public.employees to authenticated;
grant select,insert,update,delete on public.screening_criteria to authenticated;
grant select on public.application_status_history to authenticated;

-- Interviewers may submit evaluations, but cannot change assignment or schedule fields.
create or replace function public.protect_interview_assignment()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if public.current_user_role()='Interviewer' then
    if new.interview_id is distinct from old.interview_id or new.application_id is distinct from old.application_id
      or new.interview_date is distinct from old.interview_date or new.interview_time is distinct from old.interview_time
      or new.interviewer is distinct from old.interviewer or new.venue is distinct from old.venue
      or new.created_at is distinct from old.created_at then
      raise exception 'Interviewers may only update evaluation fields.' using errcode='42501';
    end if;
    if new.status not in ('Scheduled','Completed') or (old.status='Completed' and new.status<>'Completed') then
      raise exception 'Interviewers may mark their evaluation complete but cannot reschedule or cancel.' using errcode='42501';
    end if;
    if new.status='Completed' and (new.communication_score is null or new.technical_knowledge_score is null
      or new.problem_solving_score is null or new.teamwork_score is null or new.professionalism_score is null) then
      raise exception 'All interview evaluation scores are required before completion.' using errcode='23514';
    end if;
  end if;
  return new;
end $$;
revoke all on function public.protect_interview_assignment() from public;
drop trigger if exists trg_protect_interview_assignment on public.interviews;
create trigger trg_protect_interview_assignment before update on public.interviews
for each row execute function public.protect_interview_assignment();

create or replace function public.protect_applicant_self_update()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if public.current_user_role()<>'Administrator' and (
    new.applicant_id is distinct from old.applicant_id or new.applicant_no is distinct from old.applicant_no
    or new.auth_user_id is distinct from old.auth_user_id or new.created_at is distinct from old.created_at
  ) then raise exception 'Only Administrator may change applicant identity links.' using errcode='42501'; end if;
  if public.current_user_role()='Applicant' and (
    new.status is distinct from old.status or new.email is distinct from old.email
  ) then raise exception 'Applicants may update profile details only.' using errcode='42501'; end if;
  return new;
end $$;
revoke all on function public.protect_applicant_self_update() from public;
drop trigger if exists trg_protect_applicant_self_update on public.applicants;
create trigger trg_protect_applicant_self_update before update on public.applicants
for each row execute function public.protect_applicant_self_update();

create or replace function public.protect_application_fields()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if public.current_user_role()<>'Administrator' and (
    new.application_id is distinct from old.application_id or new.applicant_id is distinct from old.applicant_id
    or new.job_id is distinct from old.job_id or new.cover_letter is distinct from old.cover_letter
    or new.application_date is distinct from old.application_date or new.created_at is distinct from old.created_at
  ) then raise exception 'Only Administrator may change an application identity or submission.' using errcode='42501'; end if;
  return new;
end $$;
revoke all on function public.protect_application_fields() from public;
drop trigger if exists trg_protect_application_fields on public.applications;
create trigger trg_protect_application_fields before update on public.applications
for each row execute function public.protect_application_fields();

create or replace function public.enforce_interview_workflow()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare v_screen text;
begin
  if tg_op='INSERT' or new.application_id is distinct from old.application_id or new.status in ('Scheduled','Rescheduled') then
    select result into v_screen from public.screenings where application_id=new.application_id
      order by created_at desc nulls last,screening_id desc limit 1;
    if v_screen is distinct from 'Qualified' then raise exception 'Only a Qualified application can have an interview.' using errcode='23514'; end if;
    if new.status in ('Scheduled','Rescheduled') and exists(
      select 1 from public.interviews i where i.interview_id is distinct from new.interview_id
        and i.application_id=new.application_id and i.status in ('Scheduled','Rescheduled')
    ) then raise exception 'This application already has an active interview.' using errcode='23505'; end if;
  end if;
  if new.status in ('Scheduled','Rescheduled') then
    if not exists(select 1 from public.users u where u.username=new.interviewer and u.status='Active' and u.role in ('Interviewer','Administrator')) then
      raise exception 'Assign an active Interviewer or Administrator account.' using errcode='23514';
    end if;
    if exists(select 1 from public.interviews i where i.interview_id is distinct from new.interview_id
      and i.interviewer=new.interviewer and i.interview_date=new.interview_date and i.interview_time=new.interview_time
      and i.status in ('Scheduled','Rescheduled')) then raise exception 'This interviewer already has an interview at that date and time.' using errcode='23505'; end if;
  end if;
  if new.status='Completed' and (new.communication_score is null or new.technical_knowledge_score is null
    or new.problem_solving_score is null or new.teamwork_score is null or new.professionalism_score is null) then
    raise exception 'All interview evaluation scores are required before completion.' using errcode='23514';
  end if;
  return new;
end $$;
revoke all on function public.enforce_interview_workflow() from public;
drop trigger if exists trg_enforce_interview_workflow on public.interviews;
create trigger trg_enforce_interview_workflow before insert or update on public.interviews
for each row execute function public.enforce_interview_workflow();

create or replace function public.rms_select_candidate(p_application_id uuid)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare v_status text; v_screen text;
begin
  if public.current_user_role() not in ('Administrator','Hiring Manager') then raise exception 'Only Administrator or Hiring Manager can select candidates.' using errcode='42501'; end if;
  select status into v_status from public.applications where application_id=p_application_id for update;
  select result into v_screen from public.screenings where application_id=p_application_id order by created_at desc nulls last,screening_id desc limit 1;
  if v_screen is distinct from 'Qualified' then raise exception 'A Qualified screening result is required.' using errcode='23514'; end if;
  if not exists(select 1 from public.interviews where application_id=p_application_id and status='Completed' and result='Passed') then raise exception 'A passed completed interview is required.' using errcode='23514'; end if;
  if v_status='For Interview' or v_status='Interview' then
    update public.applications set status='Interviewed', updated_at=now() where application_id=p_application_id;
  elsif v_status is distinct from 'Interviewed' then raise exception 'The application must be interviewed before selection.' using errcode='23514'; end if;
  update public.applications set status='Selected', updated_at=now() where application_id=p_application_id;
end $$;

create or replace function public.rms_record_hiring_decision(
  p_application_id uuid,p_position text,p_status text,p_hiring_date date,p_salary_offer numeric,p_start_date date
) returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare v_app_status text; v_position text;
begin
  if public.current_user_role() not in ('Administrator','Hiring Manager') then raise exception 'Only Administrator or Hiring Manager can record hiring decisions.' using errcode='42501'; end if;
  if p_status not in ('Hired','Declined','Rejected','On Hold') then raise exception 'Invalid hiring decision.' using errcode='22023'; end if;
  select a.status,j.job_title into v_app_status,v_position from public.applications a
    join public.job_postings j using(job_id) where a.application_id=p_application_id for update of a;
  if v_app_status is distinct from 'Selected' then raise exception 'The application must be Selected before a decision.' using errcode='23514'; end if;
  if p_salary_offer is not null and p_salary_offer<0 then raise exception 'Salary offer must be zero or greater.' using errcode='22023'; end if;
  if p_start_date is not null and p_start_date<coalesce(p_hiring_date,current_date) then raise exception 'Start date cannot be before the hiring date.' using errcode='22023'; end if;
  if exists(select 1 from public.hiring where application_id=p_application_id) then raise exception 'A hiring decision already exists.' using errcode='23505'; end if;
  insert into public.hiring(application_id,position,status,hiring_date,salary_offer,start_date)
  values(p_application_id,coalesce(v_position,p_position),p_status,coalesce(p_hiring_date,current_date),p_salary_offer,p_start_date);
  if p_status='Hired' then update public.applications set status='Hired',updated_at=now() where application_id=p_application_id;
  elsif p_status in ('Declined','Rejected') then update public.applications set status='Rejected',updated_at=now() where application_id=p_application_id; end if;
end $$;

create or replace function public.rms_management_snapshot()
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare result jsonb;
begin
  if public.current_user_role()<>'Management' then raise exception 'Management role required.' using errcode='42501'; end if;
  select jsonb_build_object(
    'counts',jsonb_build_object(
      'jobs',(select count(*) from public.job_postings),'applications',(select count(*) from public.applications),
      'screenings',(select count(*) from public.screenings),'interviews',(select count(*) from public.interviews),
      'hired',(select count(*) from public.hiring where status='Hired'),
      'upcomingInterviews',(select count(*) from public.interviews where status in ('Scheduled','Rescheduled') and interview_date>=current_date)
    ),
    'applicationsByStatus',coalesce((select jsonb_agg(jsonb_build_object('label',x.label,'value',x.value)) from (select status label,count(*) value from public.applications group by status order by status) x),'[]'::jsonb),
    'applicantsPerJob',coalesce((select jsonb_agg(jsonb_build_object('label',x.label,'value',x.value)) from (select j.job_title label,count(a.application_id) value from public.job_postings j left join public.applications a using(job_id) group by j.job_id,j.job_title order by j.job_title) x),'[]'::jsonb),
    'openVacanciesByDepartment',coalesce((select jsonb_agg(jsonb_build_object('label',x.label,'value',x.value)) from (select coalesce(department,'Not recorded') label,sum(vacancies) value from public.job_postings where status='Open' group by department order by department) x),'[]'::jsonb),
    'hiresByMonth',coalesce((select jsonb_agg(jsonb_build_object('label',x.label,'value',x.value)) from (select to_char(hiring_date,'YYYY-MM') label,count(*) value from public.hiring where status='Hired' group by 1 order by 1) x),'[]'::jsonb),
    'screeningResults',coalesce((select jsonb_agg(jsonb_build_object('label',x.label,'value',x.value)) from (select result label,count(*) value from public.screenings group by result order by result) x),'[]'::jsonb),
    'interviewResults',coalesce((select jsonb_agg(jsonb_build_object('label',x.label,'value',x.value)) from (select coalesce(result,'Pending') label,count(*) value from public.interviews group by result order by result) x),'[]'::jsonb)
  ) into result;
  return result;
end $$;

revoke all on function public.rms_select_candidate(uuid) from public;
revoke all on function public.rms_record_hiring_decision(uuid,text,text,date,numeric,date) from public;
revoke all on function public.rms_management_snapshot() from public;
grant execute on function public.rms_select_candidate(uuid) to authenticated;
grant execute on function public.rms_record_hiring_decision(uuid,text,text,date,numeric,date) to authenticated;
grant execute on function public.rms_management_snapshot() to authenticated;

commit;
