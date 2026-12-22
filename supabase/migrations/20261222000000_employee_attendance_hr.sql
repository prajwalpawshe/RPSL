-- Employee attendance, leave workflow and HR workspace.
--
-- Builds on 20261211020000_employee_portal.sql without editing it, because that
-- migration may already be applied. Summary of changes:
--   1. Security fixes:
--      - has_staff_access() no longer treats the 'employee' role as recruitment
--        staff (employees could read every candidate record).
--      - provision_employee() no longer changes the role of staff accounts, so
--        HR cannot demote an admin by "provisioning" them.
--      - employee_profiles.user_id can no longer be re-pointed to another account.
--   2. "Employee" now means: an active profile that is not a candidate, linked to
--      an Active employee_profiles row. HR/admin staff can therefore also punch
--      in when HR gives them an employee profile.
--   3. Attendance: late detection, missing punch-out flagging, optional overnight
--      shifts, HR corrections only through correct_attendance() (audited).
--   4. Leave: withdraw own pending request, no deciding your own request, HR
--      writes only through functions so reviewer fields are always stamped.
--   5. Read functions for the employee calendar, HR day view and monthly
--      payroll-input summary.
-- Non-destructive: no table or column is dropped. Two broad "for all" policies
-- are replaced with read-only policies (writes go through audited functions),
-- and one unique index is recreated with a narrower condition.

-- 1. Recruitment staff no longer includes employees --------------------------

create or replace function public.has_staff_access()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and is_active
      and role in (
        'super_admin', 'admin', 'company_admin', 'hr_admin', 'hr_manager',
        'recruitment_executive', 'document_verification_executive', 'viewer'
      )
  );
$$;

-- 2. Employee identity ---------------------------------------------------------

create or replace function public.current_employee_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select employee_profiles.id
  from public.employee_profiles
  join public.profiles on profiles.id = employee_profiles.user_id
  where employee_profiles.user_id = (select auth.uid())
    and employee_profiles.employment_status = 'Active'
    and profiles.is_active
    and profiles.role <> 'candidate';
$$;

create or replace function public.is_employee()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.current_employee_id() is not null;
$$;

revoke all on function public.current_employee_id() from public, anon;
grant execute on function public.current_employee_id() to authenticated;

-- employee_profiles.user_id is fixed once created.
create or replace function public.protect_employee_user_link()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.user_id is distinct from old.user_id then
    raise exception 'The linked sign-in account of an employee cannot be changed';
  end if;
  return new;
end;
$$;

drop trigger if exists employee_profiles_protect_user_link on public.employee_profiles;
create trigger employee_profiles_protect_user_link
before update on public.employee_profiles
for each row execute function public.protect_employee_user_link();

-- 3. Safer employee provisioning ----------------------------------------------

create or replace function public.provision_employee(
  p_user_id uuid,
  p_employee_code text,
  p_full_name text,
  p_work_email text,
  p_phone text default null,
  p_department_id uuid default null,
  p_designation text default null,
  p_joining_date date default null
)
returns public.employee_profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  employee_row public.employee_profiles;
  target_role text;
begin
  if not public.can_manage_employees() then
    raise exception 'Employee provisioning access is required';
  end if;

  if nullif(btrim(coalesce(p_employee_code, '')), '') is null
     or nullif(btrim(coalesce(p_full_name, '')), '') is null
     or nullif(btrim(coalesce(p_work_email, '')), '') is null then
    raise exception 'Employee code, full name and work email are required';
  end if;

  select role into target_role
  from public.profiles
  where id = p_user_id
  for update;

  if target_role is null then
    raise exception 'The authentication profile was not found';
  end if;

  if target_role = 'candidate' then
    -- A newly invited account is created as a candidate by the sign-up trigger.
    -- Promote it to employee and remove the empty candidate record the trigger
    -- made. A candidate record that holds applications or files is kept.
    update public.profiles
    set role = 'employee',
        is_active = true,
        full_name = btrim(p_full_name)
    where id = p_user_id;

    delete from public.candidates
    where candidates.profile_id = p_user_id
      and not exists (select 1 from public.applications where applications.candidate_id = candidates.id)
      and not exists (select 1 from public.candidate_cvs where candidate_cvs.candidate_id = candidates.id)
      and not exists (select 1 from public.candidate_documents where candidate_documents.candidate_id = candidates.id)
      and not exists (select 1 from public.candidate_photos where candidate_photos.candidate_id = candidates.id);
  end if;
  -- Staff accounts keep their existing role: provisioning only adds an
  -- employee record so they can also use attendance and leave.

  insert into public.employee_profiles (
    user_id, employee_code, full_name, work_email, phone,
    department_id, designation, joining_date, employment_status
  )
  values (
    p_user_id,
    upper(btrim(p_employee_code)),
    btrim(p_full_name),
    lower(btrim(p_work_email)),
    nullif(btrim(coalesce(p_phone, '')), ''),
    p_department_id,
    nullif(btrim(coalesce(p_designation, '')), ''),
    p_joining_date,
    'Active'
  )
  on conflict (user_id) do update
  set employee_code = excluded.employee_code,
      full_name = excluded.full_name,
      work_email = excluded.work_email,
      phone = excluded.phone,
      department_id = excluded.department_id,
      designation = excluded.designation,
      joining_date = excluded.joining_date,
      employment_status = 'Active'
  returning * into employee_row;

  return employee_row;
end;
$$;

revoke all on function public.provision_employee(uuid, text, text, text, text, uuid, text, date) from public, anon;
grant execute on function public.provision_employee(uuid, text, text, text, text, uuid, text, date) to authenticated;

-- Office settings are edited by HR; an invalid timezone name would break every
-- punch, so validate it (and the weekly-off day numbers) on write.
create or replace function public.validate_office_settings()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.timezone) then
    raise exception 'Unknown timezone: %', new.timezone;
  end if;
  if exists (select 1 from unnest(new.weekly_offs) as day where day < 0 or day > 6) then
    raise exception 'Weekly off days must be between 0 (Sunday) and 6 (Saturday)';
  end if;
  return new;
end;
$$;

drop trigger if exists office_settings_validate on public.office_settings;
create trigger office_settings_validate
before insert or update on public.office_settings
for each row execute function public.validate_office_settings();

-- 4. Attendance ----------------------------------------------------------------

-- A forgotten punch-out is flagged instead of blocking the next day's punch-in.
drop index if exists public.attendance_one_active_session_idx;
create unique index attendance_one_active_session_idx
  on public.attendance_records (employee_id)
  where punch_in is not null and punch_out is null and status <> 'Missing Punch Out';

create index if not exists attendance_records_date_idx
  on public.attendance_records (attendance_date);
create index if not exists leave_requests_status_idx
  on public.leave_requests (status, start_date);
create index if not exists attendance_adjustments_record_idx
  on public.attendance_adjustments (attendance_record_id, created_at desc);

-- HR can read attendance; changes go through correct_attendance() only, so
-- every change leaves an adjustment record.
drop policy if exists "Authorized managers manage attendance" on public.attendance_records;
-- Adjustments are written only by correct_attendance().
drop policy if exists "Authorized managers create attendance adjustments" on public.attendance_adjustments;
-- Leave decisions go through decide_leave_request() only (reviewer is stamped,
-- own requests cannot be decided). "Employees see own leave requests" already
-- lets managers read every request.
drop policy if exists "Authorized managers manage leave requests" on public.leave_requests;

create or replace function public.office_today()
returns date
language sql
stable
security definer
set search_path = ''
as $$
  select (clock_timestamp() at time zone coalesce(
    (select timezone from public.office_settings where id = 1),
    'Asia/Kolkata'
  ))::date;
$$;

revoke all on function public.office_today() from public, anon;
grant execute on function public.office_today() to authenticated;

create or replace function public.flag_missing_punch_outs()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  settings_row public.office_settings;
  cutoff date;
  flagged integer;
begin
  if not public.can_manage_employees() then
    raise exception 'Employee management access is required';
  end if;
  select * into settings_row from public.office_settings where id = 1;
  cutoff := public.office_today()
    - case when coalesce(settings_row.overnight_shifts_enabled, false) then 1 else 0 end;

  update public.attendance_records
  set status = 'Missing Punch Out',
      exception_note = coalesce(exception_note, 'Missing punch-out — flagged for HR review')
  where attendance_date < cutoff
    and punch_in is not null
    and punch_out is null
    and status <> 'Missing Punch Out';
  get diagnostics flagged = row_count;
  return flagged;
end;
$$;

create or replace function public.punch_in()
returns public.attendance_records
language plpgsql
security definer
set search_path = ''
as $$
declare
  employee_uuid uuid := public.current_employee_id();
  attendance_row public.attendance_records;
  settings_row public.office_settings;
  office_timezone text;
  office_now timestamptz := clock_timestamp();
  office_date date;
  office_time time;
  arrival_status text;
begin
  if employee_uuid is null then
    raise exception 'Active employee access is required';
  end if;

  select * into settings_row from public.office_settings where id = 1;
  office_timezone := coalesce(settings_row.timezone, 'Asia/Kolkata');
  office_date := (office_now at time zone office_timezone)::date;
  office_time := (office_now at time zone office_timezone)::time;

  -- Earlier sessions that were never closed are flagged for HR; no punch-out
  -- time is invented.
  update public.attendance_records
  set status = 'Missing Punch Out',
      exception_note = coalesce(exception_note, 'Missing punch-out — flagged for HR review')
  where employee_id = employee_uuid
    and attendance_date < office_date
      - case when coalesce(settings_row.overnight_shifts_enabled, false) then 1 else 0 end
    and punch_in is not null
    and punch_out is null
    and status <> 'Missing Punch Out';

  if exists (
    select 1 from public.attendance_records
    where employee_id = employee_uuid
      and punch_in is not null
      and punch_out is null
      and status <> 'Missing Punch Out'
  ) then
    raise exception 'An active attendance session already exists';
  end if;

  select * into attendance_row
  from public.attendance_records
  where employee_id = employee_uuid
    and attendance_date = office_date;

  if attendance_row.id is not null and attendance_row.punch_in is not null then
    raise exception 'A completed attendance session already exists for today';
  end if;

  arrival_status := case
    when office_time > coalesce(settings_row.standard_start_time, '09:30'::time)
      + make_interval(mins => coalesce(settings_row.late_grace_minutes, 0))
      then 'Late'
    else 'Present'
  end;

  if attendance_row.id is not null then
    -- A row without a punch (for example a pre-marked Absent) is replaced.
    update public.attendance_records
    set punch_in = office_now,
        status = arrival_status
    where id = attendance_row.id
    returning * into attendance_row;
  else
    insert into public.attendance_records (employee_id, attendance_date, punch_in, status)
    values (employee_uuid, office_date, office_now, arrival_status)
    returning * into attendance_row;
  end if;

  return attendance_row;
end;
$$;

create or replace function public.punch_out()
returns public.attendance_records
language plpgsql
security definer
set search_path = ''
as $$
declare
  employee_uuid uuid := public.current_employee_id();
  attendance_row public.attendance_records;
  settings_row public.office_settings;
  office_now timestamptz := clock_timestamp();
  office_date date;
  working_minutes integer;
begin
  if employee_uuid is null then
    raise exception 'Active employee access is required';
  end if;

  select * into settings_row from public.office_settings where id = 1;
  office_date := (office_now at time zone coalesce(settings_row.timezone, 'Asia/Kolkata'))::date;

  select * into attendance_row
  from public.attendance_records
  where employee_id = employee_uuid
    and punch_in is not null
    and punch_out is null
    and status <> 'Missing Punch Out'
    and (
      attendance_date = office_date
      or (coalesce(settings_row.overnight_shifts_enabled, false) and attendance_date = office_date - 1)
    )
  order by punch_in desc
  limit 1
  for update;

  if not found then
    raise exception 'No active attendance session exists';
  end if;
  if office_now < attendance_row.punch_in then
    raise exception 'Punch-out cannot precede punch-in';
  end if;

  working_minutes := greatest(
    0,
    floor(extract(epoch from (office_now - attendance_row.punch_in)) / 60)::integer
      - coalesce(settings_row.break_minutes, 0)
  );

  update public.attendance_records
  set punch_out = office_now,
      total_working_minutes = working_minutes,
      status = case
        when working_minutes < coalesce(settings_row.half_day_threshold_minutes, 240) then 'Half Day'
        else attendance_row.status
      end
  where id = attendance_row.id
  returning * into attendance_row;
  return attendance_row;
end;
$$;

-- HR correction. Times are office-local wall-clock values (what HR types in);
-- they are converted to timestamptz using the office timezone.
create or replace function public.correct_attendance(
  p_employee_id uuid,
  p_attendance_date date,
  p_punch_in_local timestamp,
  p_punch_out_local timestamp,
  p_status text,
  p_reason text
)
returns public.attendance_records
language plpgsql
security definer
set search_path = ''
as $$
declare
  settings_row public.office_settings;
  office_timezone text;
  new_punch_in timestamptz;
  new_punch_out timestamptz;
  new_minutes integer;
  original_row public.attendance_records;
  attendance_row public.attendance_records;
begin
  if not public.can_manage_employees() then
    raise exception 'Attendance correction access is required';
  end if;
  if nullif(btrim(coalesce(p_reason, '')), '') is null then
    raise exception 'A reason is required for every attendance correction';
  end if;
  if p_status is null or p_status not in (
    'Present', 'Absent', 'Late', 'Half Day', 'Leave', 'Weekly Off', 'Holiday', 'Missing Punch Out'
  ) then
    raise exception 'Unsupported attendance status';
  end if;
  if p_employee_id = public.current_employee_id() then
    raise exception 'You cannot correct your own attendance';
  end if;
  if not exists (select 1 from public.employee_profiles where id = p_employee_id) then
    raise exception 'Employee was not found';
  end if;

  select * into settings_row from public.office_settings where id = 1;
  office_timezone := coalesce(settings_row.timezone, 'Asia/Kolkata');
  new_punch_in := p_punch_in_local at time zone office_timezone;
  new_punch_out := p_punch_out_local at time zone office_timezone;

  if new_punch_out is not null and new_punch_in is null then
    raise exception 'A punch-out requires a punch-in';
  end if;
  if new_punch_out is not null and new_punch_out < new_punch_in then
    raise exception 'Punch-out cannot precede punch-in';
  end if;
  if p_status = 'Missing Punch Out' and (new_punch_in is null or new_punch_out is not null) then
    raise exception 'Missing Punch Out needs a punch-in and no punch-out';
  end if;

  new_minutes := case
    when new_punch_in is not null and new_punch_out is not null then greatest(
      0,
      floor(extract(epoch from (new_punch_out - new_punch_in)) / 60)::integer
        - coalesce(settings_row.break_minutes, 0)
    )
  end;

  select * into original_row
  from public.attendance_records
  where employee_id = p_employee_id
    and attendance_date = p_attendance_date
  for update;

  if original_row.id is null then
    insert into public.attendance_records (
      employee_id, attendance_date, punch_in, punch_out, total_working_minutes, status, exception_note
    )
    values (
      p_employee_id, p_attendance_date, new_punch_in, new_punch_out, new_minutes, p_status, btrim(p_reason)
    )
    returning * into attendance_row;
  else
    update public.attendance_records
    set punch_in = new_punch_in,
        punch_out = new_punch_out,
        total_working_minutes = new_minutes,
        status = p_status,
        exception_note = btrim(p_reason)
    where id = original_row.id
    returning * into attendance_row;
  end if;

  insert into public.attendance_adjustments (
    attendance_record_id, employee_id,
    original_punch_in, original_punch_out, original_status,
    corrected_punch_in, corrected_punch_out, corrected_status,
    reason, actor_id
  )
  values (
    attendance_row.id, p_employee_id,
    original_row.punch_in, original_row.punch_out, original_row.status,
    attendance_row.punch_in, attendance_row.punch_out, attendance_row.status,
    btrim(p_reason), (select auth.uid())
  );

  return attendance_row;
end;
$$;

-- 5. Leave ---------------------------------------------------------------------

create or replace function public.submit_leave_request(
  p_leave_type_id uuid,
  p_start_date date,
  p_end_date date,
  p_reason text
)
returns public.leave_requests
language plpgsql
security definer
set search_path = ''
as $$
declare
  employee_uuid uuid := public.current_employee_id();
  request_row public.leave_requests;
begin
  if employee_uuid is null then
    raise exception 'Active employee access is required';
  end if;
  if p_start_date is null or p_end_date is null then
    raise exception 'Start and end dates are required';
  end if;
  if p_end_date < p_start_date then
    raise exception 'End date cannot precede start date';
  end if;
  if p_start_date < public.office_today() then
    raise exception 'Leave start date cannot be in the past';
  end if;
  if nullif(btrim(coalesce(p_reason, '')), '') is null then
    raise exception 'A reason is required';
  end if;
  if not exists (select 1 from public.leave_types where id = p_leave_type_id and is_active) then
    raise exception 'Choose an active leave type';
  end if;

  -- Serialise requests per employee so two parallel submissions cannot overlap.
  perform 1 from public.employee_profiles where id = employee_uuid for update;

  if exists (
    select 1
    from public.leave_requests
    where employee_id = employee_uuid
      and status in ('Pending', 'Approved')
      and daterange(start_date, end_date, '[]') && daterange(p_start_date, p_end_date, '[]')
  ) then
    raise exception 'An overlapping leave request already exists';
  end if;

  insert into public.leave_requests (employee_id, leave_type_id, start_date, end_date, reason)
  values (employee_uuid, p_leave_type_id, p_start_date, p_end_date, btrim(p_reason))
  returning * into request_row;
  return request_row;
end;
$$;

create or replace function public.withdraw_leave_request(p_request_id uuid)
returns public.leave_requests
language plpgsql
security definer
set search_path = ''
as $$
declare
  request_row public.leave_requests;
begin
  update public.leave_requests
  set status = 'Withdrawn'
  where id = p_request_id
    and employee_id = public.current_employee_id()
    and status = 'Pending'
  returning * into request_row;
  if request_row.id is null then
    raise exception 'Only your own pending leave requests can be withdrawn';
  end if;
  return request_row;
end;
$$;

create or replace function public.decide_leave_request(
  p_request_id uuid,
  p_status text,
  p_comments text default null
)
returns public.leave_requests
language plpgsql
security definer
set search_path = ''
as $$
declare
  request_row public.leave_requests;
begin
  if not public.can_manage_employees() then
    raise exception 'Employee leave management access is required';
  end if;
  if p_status not in ('Approved', 'Rejected') then
    raise exception 'Decision must be Approved or Rejected';
  end if;

  select * into request_row
  from public.leave_requests
  where id = p_request_id
    and status = 'Pending'
  for update;
  if not found then
    raise exception 'Pending leave request was not found';
  end if;
  if request_row.employee_id = public.current_employee_id() then
    raise exception 'You cannot decide your own leave request';
  end if;

  update public.leave_requests
  set status = p_status,
      reviewer_id = (select auth.uid()),
      reviewed_at = clock_timestamp(),
      reviewer_comments = nullif(btrim(coalesce(p_comments, '')), '')
  where id = p_request_id
  returning * into request_row;
  return request_row;
end;
$$;

-- 6. Read functions --------------------------------------------------------------

-- Day-by-day status for one employee and month. p_employee_id null = yourself.
-- Precedence: punch record > approved leave > holiday > weekly off > absent.
create or replace function public.get_attendance_calendar(p_employee_id uuid, p_month date)
returns table (
  calendar_date date,
  day_status text,
  in_time timestamptz,
  out_time timestamptz,
  working_minutes integer,
  note text,
  holiday_name text,
  leave_type_name text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  own_id uuid := public.current_employee_id();
  target_id uuid := coalesce(p_employee_id, own_id);
  settings_row public.office_settings;
  today date;
  month_start date := date_trunc('month', coalesce(p_month, current_date))::date;
  month_end date := (date_trunc('month', coalesce(p_month, current_date)) + interval '1 month - 1 day')::date;
  joined date;
begin
  if target_id is null then
    raise exception 'Employee access is required';
  end if;
  if target_id is distinct from own_id and not public.can_manage_employees() then
    raise exception 'Not authorized to view this attendance';
  end if;

  select * into settings_row from public.office_settings where id = 1;
  today := (clock_timestamp() at time zone coalesce(settings_row.timezone, 'Asia/Kolkata'))::date;
  select employee_profiles.joining_date into joined
  from public.employee_profiles where employee_profiles.id = target_id;

  return query
  select
    series.day,
    case
      when rec.id is not null and rec.punch_in is not null and rec.punch_out is null and series.day < today then 'Missing Punch Out'
      when rec.id is not null and rec.punch_in is not null and rec.punch_out is null then 'Logged In'
      when rec.id is not null then rec.status
      when approved_leave.id is not null then 'Leave'
      when hol.id is not null then 'Holiday'
      when extract(dow from series.day)::integer = any(coalesce(settings_row.weekly_offs, array[0, 6])) then 'Weekly Off'
      when series.day < today and (joined is null or series.day >= joined) then 'Absent'
      else null
    end,
    rec.punch_in,
    rec.punch_out,
    rec.total_working_minutes,
    rec.exception_note,
    hol.name,
    approved_leave.type_name
  from (
    select generated::date as day
    from generate_series(month_start::timestamp, month_end::timestamp, interval '1 day') as generated
  ) as series
  left join public.attendance_records as rec
    on rec.employee_id = target_id and rec.attendance_date = series.day
  left join public.holidays as hol
    on hol.holiday_date = series.day
  left join lateral (
    select requests.id, types.name as type_name
    from public.leave_requests as requests
    join public.leave_types as types on types.id = requests.leave_type_id
    where requests.employee_id = target_id
      and requests.status = 'Approved'
      and series.day between requests.start_date and requests.end_date
    limit 1
  ) as approved_leave on true
  order by series.day;
end;
$$;

-- One row per non-exited employee for a single date (HR attendance view).
create or replace function public.get_attendance_day(p_date date)
returns table (
  employee_id uuid,
  employee_code text,
  full_name text,
  department_name text,
  designation text,
  day_status text,
  in_time timestamptz,
  out_time timestamptz,
  working_minutes integer,
  note text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.can_manage_employees() then
    raise exception 'Employee management access is required';
  end if;

  return query
  select
    emp.id,
    emp.employee_code,
    emp.full_name,
    dept.name,
    emp.designation,
    cal.day_status,
    cal.in_time,
    cal.out_time,
    cal.working_minutes,
    cal.note
  from public.employee_profiles as emp
  left join public.departments as dept on dept.id = emp.department_id
  cross join lateral public.get_attendance_calendar(emp.id, p_date) as cal
  where cal.calendar_date = p_date
    and emp.employment_status <> 'Exited'
  order by emp.full_name;
end;
$$;

-- Monthly counts per employee: the attendance input for payroll. It does not
-- calculate salary; pay rules must be confirmed by RPSL first.
create or replace function public.get_attendance_summary(p_month date)
returns table (
  employee_id uuid,
  employee_code text,
  full_name text,
  department_name text,
  designation text,
  employment_status text,
  working_days integer,
  present_days integer,
  late_days integer,
  half_days integer,
  leave_days integer,
  absent_days integer,
  missing_punch_out_days integer,
  holiday_days integer,
  weekly_off_days integer,
  total_working_minutes bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.can_manage_employees() then
    raise exception 'Employee management access is required';
  end if;

  return query
  select
    emp.id,
    emp.employee_code,
    emp.full_name,
    dept.name,
    emp.designation,
    emp.employment_status,
    count(*) filter (where cal.day_status is not null and cal.day_status not in ('Weekly Off', 'Holiday'))::integer,
    count(*) filter (where cal.day_status in ('Present', 'Logged In'))::integer,
    count(*) filter (where cal.day_status = 'Late')::integer,
    count(*) filter (where cal.day_status = 'Half Day')::integer,
    count(*) filter (where cal.day_status = 'Leave')::integer,
    count(*) filter (where cal.day_status = 'Absent')::integer,
    count(*) filter (where cal.day_status = 'Missing Punch Out')::integer,
    count(*) filter (where cal.day_status = 'Holiday')::integer,
    count(*) filter (where cal.day_status = 'Weekly Off')::integer,
    coalesce(sum(cal.working_minutes), 0)::bigint
  from public.employee_profiles as emp
  left join public.departments as dept on dept.id = emp.department_id
  cross join lateral public.get_attendance_calendar(emp.id, p_month) as cal
  where emp.employment_status <> 'Exited'
  group by emp.id, emp.employee_code, emp.full_name, dept.name, emp.designation, emp.employment_status
  order by emp.full_name;
end;
$$;

-- 7. Function permissions ---------------------------------------------------------

revoke all on function public.flag_missing_punch_outs() from public, anon;
revoke all on function public.punch_in() from public, anon;
revoke all on function public.punch_out() from public, anon;
revoke all on function public.correct_attendance(uuid, date, timestamp, timestamp, text, text) from public, anon;
revoke all on function public.submit_leave_request(uuid, date, date, text) from public, anon;
revoke all on function public.withdraw_leave_request(uuid) from public, anon;
revoke all on function public.decide_leave_request(uuid, text, text) from public, anon;
revoke all on function public.get_attendance_calendar(uuid, date) from public, anon;
revoke all on function public.get_attendance_day(date) from public, anon;
revoke all on function public.get_attendance_summary(date) from public, anon;

grant execute on function public.flag_missing_punch_outs() to authenticated;
grant execute on function public.punch_in() to authenticated;
grant execute on function public.punch_out() to authenticated;
grant execute on function public.correct_attendance(uuid, date, timestamp, timestamp, text, text) to authenticated;
grant execute on function public.submit_leave_request(uuid, date, date, text) to authenticated;
grant execute on function public.withdraw_leave_request(uuid) to authenticated;
grant execute on function public.decide_leave_request(uuid, text, text) to authenticated;
grant execute on function public.get_attendance_calendar(uuid, date) to authenticated;
grant execute on function public.get_attendance_day(date) to authenticated;
grant execute on function public.get_attendance_summary(date) to authenticated;
