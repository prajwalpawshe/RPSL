alter table public.profiles
  drop constraint if exists profiles_role_check;

alter table public.profiles
  add constraint profiles_role_check
  check (role in (
    'candidate',
    'employee',
    'super_admin',
    'admin',
    'company_admin',
    'hr_admin',
    'hr_manager',
    'recruitment_executive',
    'document_verification_executive',
    'viewer'
  ));

create table public.departments (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  code text unique,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.employee_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete restrict,
  employee_code text not null unique,
  full_name text not null,
  work_email text not null unique,
  phone text,
  department_id uuid references public.departments(id) on delete set null,
  designation text,
  joining_date date,
  employment_status text not null default 'Active'
    check (employment_status in ('Active', 'On Leave', 'Suspended', 'Exited')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.office_settings (
  id integer primary key default 1 check (id = 1),
  office_name text not null default 'RPSL',
  timezone text not null default 'Asia/Kolkata',
  working_days integer[] not null default array[1,2,3,4,5],
  standard_start_time time not null default '09:30',
  standard_end_time time not null default '18:00',
  late_grace_minutes integer not null default 15
    check (late_grace_minutes >= 0),
  break_minutes integer not null default 60
    check (break_minutes >= 0),
  half_day_threshold_minutes integer not null default 240
    check (half_day_threshold_minutes >= 0),
  weekly_offs integer[] not null default array[0,6],
  overnight_shifts_enabled boolean not null default false,
  location_attendance_enabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into public.office_settings (id) values (1)
on conflict (id) do nothing;

create table public.attendance_records (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employee_profiles(id) on delete restrict,
  attendance_date date not null,
  punch_in timestamptz,
  punch_out timestamptz,
  total_working_minutes integer,
  status text not null default 'Absent'
    check (status in ('Present', 'Absent', 'Late', 'Half Day', 'Leave', 'Weekly Off', 'Holiday', 'Missing Punch Out')),
  exception_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (employee_id, attendance_date),
  check (punch_out is null or punch_in is not null),
  check (punch_out is null or punch_out >= punch_in),
  check (total_working_minutes is null or total_working_minutes >= 0)
);

create unique index attendance_one_active_session_idx
  on public.attendance_records(employee_id)
  where punch_in is not null and punch_out is null;

create table public.leave_types (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  code text unique,
  is_paid boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into public.leave_types (name, code, is_paid)
values
  ('Casual Leave', 'CL', true),
  ('Sick Leave', 'SL', true),
  ('Earned Leave', 'EL', true)
on conflict (name) do nothing;

create table public.leave_requests (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employee_profiles(id) on delete restrict,
  leave_type_id uuid not null references public.leave_types(id) on delete restrict,
  start_date date not null,
  end_date date not null,
  reason text not null,
  status text not null default 'Pending'
    check (status in ('Pending', 'Approved', 'Rejected', 'Withdrawn')),
  reviewer_id uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  reviewer_comments text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date >= start_date)
);

create index leave_requests_employee_dates_idx
  on public.leave_requests(employee_id, start_date, end_date);

create table public.holidays (
  id uuid primary key default gen_random_uuid(),
  holiday_date date not null unique,
  name text not null,
  is_optional boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.attendance_adjustments (
  id uuid primary key default gen_random_uuid(),
  attendance_record_id uuid not null references public.attendance_records(id) on delete restrict,
  employee_id uuid not null references public.employee_profiles(id) on delete restrict,
  original_punch_in timestamptz,
  original_punch_out timestamptz,
  original_status text,
  corrected_punch_in timestamptz,
  corrected_punch_out timestamptz,
  corrected_status text,
  reason text not null,
  actor_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  check (corrected_punch_out is null or corrected_punch_in is not null),
  check (corrected_punch_out is null or corrected_punch_out >= corrected_punch_in)
);

create table public.office_announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  message text not null,
  audience text not null default 'All Employees'
    check (audience in ('All Employees', 'All Staff')),
  status text not null default 'Draft'
    check (status in ('Draft', 'Published', 'Archived')),
  publish_at timestamptz,
  author_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create function public.is_employee()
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
      and role = 'employee'
      and is_active
  ) and exists (
    select 1
    from public.employee_profiles
    where user_id = (select auth.uid())
      and employment_status = 'Active'
  );
$$;

create function public.can_manage_employees()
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
      and role in ('super_admin', 'admin', 'company_admin', 'hr_admin', 'hr_manager')
  );
$$;

create function public.punch_in()
returns public.attendance_records
language plpgsql
security definer
set search_path = ''
as $$
declare
  employee_row public.employee_profiles;
  attendance_row public.attendance_records;
  office_timezone text;
  office_row public.office_settings;
  office_now timestamptz := clock_timestamp();
  office_date date;
  settings_row public.office_settings;
begin
  if not public.is_employee() then
    raise exception 'Active employee access is required';
  end if;

  select * into employee_row
  from public.employee_profiles
  where user_id = (select auth.uid());

  select * into settings_row
  from public.office_settings
  where id = 1;
  office_timezone := coalesce(settings_row.timezone, 'Asia/Kolkata');
  office_date := (office_now at time zone office_timezone)::date;

  select * into attendance_row
  from public.attendance_records
  where employee_id = employee_row.id
    and attendance_date = office_date;

  if attendance_row.id is not null
     and attendance_row.punch_in is not null
     and attendance_row.punch_out is null then
    raise exception 'An active attendance session already exists';
  end if;

  if attendance_row.id is not null
     and attendance_row.punch_in is not null
     and attendance_row.punch_out is not null then
    raise exception 'A completed attendance session already exists for today';
  end if;

  insert into public.attendance_records (
    employee_id, attendance_date, punch_in, status
  )
  values (
    employee_row.id,
    office_date,
    office_now,
    'Present'
  )
  returning * into attendance_row;

  return attendance_row;
end;
$$;

create function public.punch_out()
returns public.attendance_records
language plpgsql
security definer
set search_path = ''
as $$
declare
  employee_row public.employee_profiles;
  attendance_row public.attendance_records;
  settings_row public.office_settings;
  office_timezone text;
  office_now timestamptz := clock_timestamp();
  office_date date;
  working_minutes integer;
begin
  if not public.is_employee() then
    raise exception 'Active employee access is required';
  end if;

  select * into employee_row
  from public.employee_profiles
  where user_id = (select auth.uid());
  select * into settings_row
  from public.office_settings
  where id = 1;
  office_timezone := coalesce(settings_row.timezone, 'Asia/Kolkata');
  office_date := (office_now at time zone office_timezone)::date;

  select * into attendance_row
  from public.attendance_records
  where employee_id = employee_row.id
    and attendance_date = office_date
    and punch_in is not null
    and punch_out is null;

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
        else 'Present'
      end
  where id = attendance_row.id
  returning * into attendance_row;
  return attendance_row;
end;
$$;

create function public.submit_leave_request(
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
  employee_row public.employee_profiles;
  request_row public.leave_requests;
begin
  if not public.is_employee() then
    raise exception 'Active employee access is required';
  end if;
  if p_end_date < p_start_date then
    raise exception 'End date cannot precede start date';
  end if;
  if p_start_date < current_date then
    raise exception 'Leave start date cannot be in the past';
  end if;
  if nullif(btrim(coalesce(p_reason, '')), '') is null then
    raise exception 'A reason is required';
  end if;

  select * into employee_row
  from public.employee_profiles
  where user_id = (select auth.uid());

  if exists (
    select 1
    from public.leave_requests
    where employee_id = employee_row.id
      and status in ('Pending', 'Approved')
      and daterange(start_date, end_date, '[]') &&
          daterange(p_start_date, p_end_date, '[]')
  ) then
    raise exception 'An overlapping leave request already exists';
  end if;

  insert into public.leave_requests (
    employee_id, leave_type_id, start_date, end_date, reason
  )
  values (
    employee_row.id, p_leave_type_id, p_start_date, p_end_date, btrim(p_reason)
  )
  returning * into request_row;
  return request_row;
end;
$$;

create function public.decide_leave_request(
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
    and status = 'Pending';
  if not found then
    raise exception 'Pending leave request was not found';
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

revoke all on function public.punch_in() from public;
revoke all on function public.punch_out() from public;
revoke all on function public.submit_leave_request(uuid, date, date, text) from public;
revoke all on function public.decide_leave_request(uuid, text, text) from public;
grant execute on function public.punch_in() to authenticated;
grant execute on function public.punch_out() to authenticated;
grant execute on function public.submit_leave_request(uuid, date, date, text) to authenticated;
grant execute on function public.decide_leave_request(uuid, text, text) to authenticated;

create function public.provision_employee(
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
begin
  if not public.can_manage_employees() then
    raise exception 'Employee provisioning access is required';
  end if;

  if nullif(btrim(coalesce(p_employee_code, '')), '') is null
     or nullif(btrim(coalesce(p_full_name, '')), '') is null
     or nullif(btrim(coalesce(p_work_email, '')), '') is null then
    raise exception 'Employee code, full name and work email are required';
  end if;

  if not exists (select 1 from auth.users where id = p_user_id) then
    raise exception 'The invited authentication account was not found';
  end if;

  update public.profiles
  set role = 'employee',
      is_active = true,
      full_name = btrim(p_full_name),
      email = lower(btrim(p_work_email))
  where id = p_user_id;

  if not found then
    raise exception 'The authentication profile was not found';
  end if;

  insert into public.employee_profiles (
    user_id,
    employee_code,
    full_name,
    work_email,
    phone,
    department_id,
    designation,
    joining_date,
    employment_status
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

revoke all on function public.provision_employee(uuid, text, text, text, text, uuid, text, date) from public;
grant execute on function public.provision_employee(uuid, text, text, text, text, uuid, text, date) to authenticated;

alter table public.departments enable row level security;
alter table public.employee_profiles enable row level security;
alter table public.office_settings enable row level security;
alter table public.attendance_records enable row level security;
alter table public.leave_types enable row level security;
alter table public.leave_requests enable row level security;
alter table public.holidays enable row level security;
alter table public.attendance_adjustments enable row level security;
alter table public.office_announcements enable row level security;

create policy "Employees see own profile"
on public.employee_profiles for select to authenticated
using (
  user_id = (select auth.uid())
  or (select public.can_manage_employees())
);

create policy "Authorized managers manage employee profiles"
on public.employee_profiles for all to authenticated
using ((select public.can_manage_employees()))
with check ((select public.can_manage_employees()));

create policy "Employees see departments"
on public.departments for select to authenticated
using ((select public.is_employee()) or (select public.can_manage_employees()));

create policy "Authorized managers manage departments"
on public.departments for all to authenticated
using ((select public.can_manage_employees()))
with check ((select public.can_manage_employees()));

create policy "Office settings visible to employees and managers"
on public.office_settings for select to authenticated
using ((select public.is_employee()) or (select public.can_manage_employees()));

create policy "Authorized managers manage office settings"
on public.office_settings for all to authenticated
using ((select public.can_manage_employees()))
with check ((select public.can_manage_employees()));

create policy "Employees see own attendance"
on public.attendance_records for select to authenticated
using (
  exists (
    select 1 from public.employee_profiles
    where employee_profiles.id = attendance_records.employee_id
      and employee_profiles.user_id = (select auth.uid())
  )
  or (select public.can_manage_employees())
);

create policy "Authorized managers manage attendance"
on public.attendance_records for all to authenticated
using ((select public.can_manage_employees()))
with check ((select public.can_manage_employees()));

create policy "Leave types visible to employees"
on public.leave_types for select to authenticated
using ((select public.is_employee()) or (select public.can_manage_employees()));

create policy "Authorized managers manage leave types"
on public.leave_types for all to authenticated
using ((select public.can_manage_employees()))
with check ((select public.can_manage_employees()));

create policy "Employees see own leave requests"
on public.leave_requests for select to authenticated
using (
  exists (
    select 1 from public.employee_profiles
    where employee_profiles.id = leave_requests.employee_id
      and employee_profiles.user_id = (select auth.uid())
  )
  or (select public.can_manage_employees())
);

create policy "Authorized managers manage leave requests"
on public.leave_requests for all to authenticated
using ((select public.can_manage_employees()))
with check ((select public.can_manage_employees()));

create policy "Holidays visible to employees"
on public.holidays for select to authenticated
using ((select public.is_employee()) or (select public.can_manage_employees()));

create policy "Authorized managers manage holidays"
on public.holidays for all to authenticated
using ((select public.can_manage_employees()))
with check ((select public.can_manage_employees()));

create policy "Employees see own attendance adjustments"
on public.attendance_adjustments for select to authenticated
using (
  exists (
    select 1 from public.employee_profiles
    where employee_profiles.id = attendance_adjustments.employee_id
      and employee_profiles.user_id = (select auth.uid())
  )
  or (select public.can_manage_employees())
);

create policy "Authorized managers create attendance adjustments"
on public.attendance_adjustments for insert to authenticated
with check ((select public.can_manage_employees()) and actor_id = (select auth.uid()));

create policy "Announcements visible to employees"
on public.office_announcements for select to authenticated
using (
  status = 'Published'
  and (publish_at is null or publish_at <= clock_timestamp())
  and ((select public.is_employee()) or (select public.can_manage_employees()))
);

create policy "Authorized managers manage announcements"
on public.office_announcements for all to authenticated
using ((select public.can_manage_employees()))
with check ((select public.can_manage_employees()));

create trigger departments_set_updated_at
before update on public.departments
for each row execute function public.set_updated_at();

create trigger employee_profiles_set_updated_at
before update on public.employee_profiles
for each row execute function public.set_updated_at();

create trigger office_settings_set_updated_at
before update on public.office_settings
for each row execute function public.set_updated_at();

create trigger attendance_records_set_updated_at
before update on public.attendance_records
for each row execute function public.set_updated_at();

create trigger leave_types_set_updated_at
before update on public.leave_types
for each row execute function public.set_updated_at();

create trigger leave_requests_set_updated_at
before update on public.leave_requests
for each row execute function public.set_updated_at();

create trigger holidays_set_updated_at
before update on public.holidays
for each row execute function public.set_updated_at();

create trigger office_announcements_set_updated_at
before update on public.office_announcements
for each row execute function public.set_updated_at();

create or replace function public.create_candidate_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  candidate_row_id uuid;
  requested_vacancy_id uuid;
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    'candidate'
  )
  on conflict (id) do update
  set email = excluded.email,
      full_name = excluded.full_name;

  insert into public.candidates (profile_id, full_name, email, mobile, category)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    new.email,
    new.raw_user_meta_data ->> 'mobile',
    new.raw_user_meta_data ->> 'category'
  )
  returning id into candidate_row_id;

  if new.raw_user_meta_data ->> 'vacancy_id' ~*
    '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    requested_vacancy_id := (new.raw_user_meta_data ->> 'vacancy_id')::uuid;
  end if;
  if requested_vacancy_id is not null then
    insert into public.applications (candidate_id, vacancy_id)
    select candidate_row_id, id
    from public.vacancies
    where id = requested_vacancy_id
      and status = 'Open'
      and (application_start is null or application_start <= current_date)
      and (application_deadline is null or application_deadline >= current_date);
  end if;
  return new;
end;
$$;
