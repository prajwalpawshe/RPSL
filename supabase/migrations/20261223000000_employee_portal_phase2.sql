-- Employee portal, phase 2.
--
-- Adds, without changing or removing existing data:
--   1. Attendance correction requests: employees ask, HR approves or rejects.
--      Approval applies the change through correct_attendance(), so it is
--      audited like any other correction.
--   2. In-app notifications for employees and HR (leave, corrections,
--      announcements). Email delivery is not part of this migration.
--   3. Optional supporting document on a leave request (private bucket).
--   4. World clock timezones in office settings.
--
-- Requires 20261211020000_employee_portal.sql and
-- 20261222000000_employee_attendance_hr.sql.

-- 1. Settings: world clock ---------------------------------------------------------

alter table public.office_settings
  add column if not exists world_clock_zones text[] not null
    default array['Asia/Kolkata', 'Asia/Dubai', 'Asia/Singapore', 'Europe/London', 'America/New_York'];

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
  if coalesce(cardinality(new.world_clock_zones), 0) > 8 then
    raise exception 'The world clock shows at most 8 timezones';
  end if;
  if exists (
    select 1 from unnest(new.world_clock_zones) as zone
    where not exists (select 1 from pg_catalog.pg_timezone_names where name = zone)
  ) then
    raise exception 'The world clock contains an unknown timezone';
  end if;
  return new;
end;
$$;

-- 2. Notifications -------------------------------------------------------------------
-- Separate from public.notifications, which recruitment staff can all read.

create table public.employee_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  message text not null,
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index employee_notifications_user_idx
  on public.employee_notifications (user_id, created_at desc);

alter table public.employee_notifications enable row level security;

-- Recipients read their own. Rows are written only by the triggers below and
-- marked read only through mark_employee_notifications_read().
create policy "Recipients read own employee notifications"
on public.employee_notifications for select to authenticated
using (user_id = (select auth.uid()));

create or replace function public.mark_employee_notifications_read(p_ids uuid[] default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  affected integer;
begin
  update public.employee_notifications
  set read_at = clock_timestamp()
  where user_id = (select auth.uid())
    and read_at is null
    and (p_ids is null or id = any(p_ids));
  get diagnostics affected = row_count;
  return affected;
end;
$$;

-- Helpers used by triggers. Not callable through the API.
create or replace function public.notify_user(p_user_id uuid, p_title text, p_message text, p_link text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.employee_notifications (user_id, title, message, link)
  select p_user_id, p_title, p_message, p_link
  where p_user_id is not null;
$$;

-- Same role list as public.can_manage_employees().
create or replace function public.notify_hr(p_title text, p_message text, p_link text, p_exclude_user uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.employee_notifications (user_id, title, message, link)
  select id, p_title, p_message, p_link
  from public.profiles
  where is_active
    and role in ('super_admin', 'admin', 'company_admin', 'hr_admin', 'hr_manager')
    and id is distinct from p_exclude_user;
$$;

revoke all on function public.notify_user(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.notify_hr(text, text, text, uuid) from public, anon, authenticated;
revoke all on function public.mark_employee_notifications_read(uuid[]) from public, anon;
grant execute on function public.mark_employee_notifications_read(uuid[]) to authenticated;

-- Leave notifications.
create or replace function public.notify_leave_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  employee_row public.employee_profiles;
  period text;
begin
  select * into employee_row from public.employee_profiles where id = new.employee_id;
  period := to_char(new.start_date, 'DD Mon YYYY')
    || case when new.end_date <> new.start_date then ' – ' || to_char(new.end_date, 'DD Mon YYYY') else '' end;

  if tg_op = 'INSERT' then
    perform public.notify_hr(
      'New leave request',
      employee_row.full_name || ' requested leave for ' || period || '.',
      '#/admin/leaves',
      employee_row.user_id
    );
  elsif old.status = 'Pending' and new.status in ('Approved', 'Rejected') then
    perform public.notify_user(
      employee_row.user_id,
      'Leave ' || lower(new.status),
      'Your leave for ' || period || ' was ' || lower(new.status) || '.'
        || coalesce(' HR: ' || new.reviewer_comments, ''),
      '#/employee/leave'
    );
  end if;
  return new;
end;
$$;

create trigger leave_requests_notify
after insert or update of status on public.leave_requests
for each row execute function public.notify_leave_change();

-- Announcement notifications: sent once, when an announcement is published and
-- already visible. Scheduled announcements (future publish_at) are shown when
-- due but do not send a notification.
create or replace function public.notify_announcement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'Published'
    and (tg_op = 'INSERT' or old.status is distinct from 'Published')
    and (new.publish_at is null or new.publish_at <= clock_timestamp()) then
    insert into public.employee_notifications (user_id, title, message, link)
    select ep.user_id, 'Announcement: ' || new.title, left(new.message, 240), '#/employee/dashboard'
    from public.employee_profiles ep
    join public.profiles p on p.id = ep.user_id
    where ep.employment_status = 'Active'
      and p.is_active
      and ep.user_id is distinct from new.author_id;
  end if;
  return new;
end;
$$;

create trigger office_announcements_notify
after insert or update of status on public.office_announcements
for each row execute function public.notify_announcement();

-- 3. Attendance correction requests ------------------------------------------------

create table public.attendance_correction_requests (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employee_profiles(id) on delete restrict,
  attendance_date date not null,
  requested_punch_in timestamptz not null,
  requested_punch_out timestamptz,
  reason text not null,
  status text not null default 'Pending'
    check (status in ('Pending', 'Approved', 'Rejected', 'Withdrawn')),
  reviewer_id uuid references auth.users(id) on delete set null,
  reviewer_comments text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (requested_punch_out is null or requested_punch_out > requested_punch_in)
);

create unique index attendance_correction_one_pending_idx
  on public.attendance_correction_requests (employee_id, attendance_date)
  where status = 'Pending';
create index attendance_correction_status_idx
  on public.attendance_correction_requests (status, attendance_date);

create trigger attendance_correction_requests_set_updated_at
before update on public.attendance_correction_requests
for each row execute function public.set_updated_at();

alter table public.attendance_correction_requests enable row level security;

-- Read only. All writes go through the functions below.
create policy "Employees see own correction requests"
on public.attendance_correction_requests for select to authenticated
using (
  exists (
    select 1 from public.employee_profiles
    where employee_profiles.id = attendance_correction_requests.employee_id
      and employee_profiles.user_id = (select auth.uid())
  )
  or (select public.can_manage_employees())
);

create or replace function public.submit_correction_request(
  p_attendance_date date,
  p_punch_in_local timestamp,
  p_punch_out_local timestamp,
  p_reason text
)
returns public.attendance_correction_requests
language plpgsql
security definer
set search_path = ''
as $$
declare
  employee_uuid uuid := public.current_employee_id();
  employee_row public.employee_profiles;
  office_timezone text;
  new_in timestamptz;
  new_out timestamptz;
  request_row public.attendance_correction_requests;
begin
  if employee_uuid is null then
    raise exception 'Active employee access is required';
  end if;
  if p_attendance_date is null or p_punch_in_local is null then
    raise exception 'Choose the date and the correct punch-in time';
  end if;
  if p_attendance_date > public.office_today() then
    raise exception 'Corrections can only be requested for today or earlier';
  end if;
  if p_punch_in_local::date <> p_attendance_date then
    raise exception 'Punch-in must be on the selected date';
  end if;
  if p_punch_out_local is not null and (
    p_punch_out_local <= p_punch_in_local or p_punch_out_local > p_punch_in_local + interval '24 hours'
  ) then
    raise exception 'Punch-out must be after punch-in and within 24 hours';
  end if;
  if nullif(btrim(coalesce(p_reason, '')), '') is null then
    raise exception 'A reason is required';
  end if;

  select * into employee_row from public.employee_profiles where id = employee_uuid for update;
  if employee_row.joining_date is not null and p_attendance_date < employee_row.joining_date then
    raise exception 'The date is before your joining date';
  end if;
  if exists (
    select 1 from public.attendance_correction_requests
    where employee_id = employee_uuid and attendance_date = p_attendance_date and status = 'Pending'
  ) then
    raise exception 'A pending correction request already exists for this date';
  end if;

  office_timezone := coalesce((select timezone from public.office_settings where id = 1), 'Asia/Kolkata');
  new_in := p_punch_in_local at time zone office_timezone;
  new_out := p_punch_out_local at time zone office_timezone;
  if new_in > clock_timestamp() or new_out > clock_timestamp() then
    raise exception 'Requested times cannot be in the future';
  end if;

  insert into public.attendance_correction_requests (
    employee_id, attendance_date, requested_punch_in, requested_punch_out, reason
  )
  values (employee_uuid, p_attendance_date, new_in, new_out, btrim(p_reason))
  returning * into request_row;

  perform public.notify_hr(
    'Attendance correction request',
    employee_row.full_name || ' asked to correct attendance for ' || to_char(p_attendance_date, 'DD Mon YYYY') || '.',
    '#/admin/corrections',
    employee_row.user_id
  );
  return request_row;
end;
$$;

create or replace function public.withdraw_correction_request(p_request_id uuid)
returns public.attendance_correction_requests
language plpgsql
security definer
set search_path = ''
as $$
declare
  request_row public.attendance_correction_requests;
begin
  update public.attendance_correction_requests
  set status = 'Withdrawn'
  where id = p_request_id
    and status = 'Pending'
    and employee_id = public.current_employee_id()
  returning * into request_row;
  if request_row.id is null then
    raise exception 'Pending correction request was not found';
  end if;
  return request_row;
end;
$$;

-- On approval the attendance status is derived from office settings the same
-- way punch_in()/punch_out() derive it, unless HR picks one.
create or replace function public.decide_correction_request(
  p_request_id uuid,
  p_status text,
  p_comments text default null,
  p_attendance_status text default null
)
returns public.attendance_correction_requests
language plpgsql
security definer
set search_path = ''
as $$
declare
  request_row public.attendance_correction_requests;
  employee_row public.employee_profiles;
  settings_row public.office_settings;
  office_timezone text;
  in_local timestamp;
  out_local timestamp;
  worked integer;
  derived_status text;
begin
  if not public.can_manage_employees() then
    raise exception 'Attendance correction access is required';
  end if;
  if p_status not in ('Approved', 'Rejected') then
    raise exception 'Decision must be Approved or Rejected';
  end if;
  if p_status = 'Rejected' and nullif(btrim(coalesce(p_comments, '')), '') is null then
    raise exception 'Add a comment explaining the rejection';
  end if;

  select * into request_row
  from public.attendance_correction_requests
  where id = p_request_id and status = 'Pending'
  for update;
  if not found then
    raise exception 'Pending correction request was not found';
  end if;
  if request_row.employee_id = public.current_employee_id() then
    raise exception 'You cannot decide your own correction request';
  end if;

  if p_status = 'Approved' then
    select * into settings_row from public.office_settings where id = 1;
    office_timezone := coalesce(settings_row.timezone, 'Asia/Kolkata');
    in_local := request_row.requested_punch_in at time zone office_timezone;
    out_local := request_row.requested_punch_out at time zone office_timezone;
    worked := case when out_local is not null then greatest(
      0,
      floor(extract(epoch from (out_local - in_local)) / 60)::integer - coalesce(settings_row.break_minutes, 0)
    ) end;

    derived_status := case
      when out_local is null then 'Missing Punch Out'
      when worked < coalesce(settings_row.half_day_threshold_minutes, 0) then 'Half Day'
      when in_local::time > coalesce(settings_row.standard_start_time, '09:30'::time)
        + make_interval(mins => coalesce(settings_row.late_grace_minutes, 0)) then 'Late'
      else 'Present'
    end;

    perform public.correct_attendance(
      request_row.employee_id,
      request_row.attendance_date,
      in_local,
      out_local,
      coalesce(p_attendance_status, derived_status),
      'Employee request: ' || request_row.reason
        || coalesce(' / HR: ' || nullif(btrim(coalesce(p_comments, '')), ''), '')
    );
  end if;

  update public.attendance_correction_requests
  set status = p_status,
      reviewer_id = (select auth.uid()),
      reviewer_comments = nullif(btrim(coalesce(p_comments, '')), ''),
      reviewed_at = clock_timestamp()
  where id = p_request_id
  returning * into request_row;

  select * into employee_row from public.employee_profiles where id = request_row.employee_id;
  perform public.notify_user(
    employee_row.user_id,
    'Attendance correction ' || lower(p_status),
    'Your correction for ' || to_char(request_row.attendance_date, 'DD Mon YYYY') || ' was ' || lower(p_status) || '.'
      || coalesce(' HR: ' || request_row.reviewer_comments, ''),
    '#/employee/attendance'
  );
  return request_row;
end;
$$;

revoke all on function public.submit_correction_request(date, timestamp, timestamp, text) from public, anon;
revoke all on function public.withdraw_correction_request(uuid) from public, anon;
revoke all on function public.decide_correction_request(uuid, text, text, text) from public, anon;
grant execute on function public.submit_correction_request(date, timestamp, timestamp, text) to authenticated;
grant execute on function public.withdraw_correction_request(uuid) to authenticated;
grant execute on function public.decide_correction_request(uuid, text, text, text) to authenticated;

-- 4. Leave documents ----------------------------------------------------------------
-- Files live at employee-private/<employee_id>/leave/<file>.

alter table public.leave_requests
  add column if not exists document_path text;

alter table public.leave_requests
  add constraint leave_requests_document_path_owner
  check (document_path is null or split_part(document_path, '/', 1) = employee_id::text);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'employee-private',
  'employee-private',
  false,
  10485760,
  array['application/pdf', 'image/jpeg', 'image/png']
)
on conflict (id) do nothing;

create policy "Employees upload own leave documents"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'employee-private'
  and split_part(name, '/', 1) = (select public.current_employee_id())::text
  and split_part(name, '/', 2) = 'leave'
  and split_part(name, '/', 3) <> ''
);

create policy "Employees and HR read employee documents"
on storage.objects for select to authenticated
using (
  bucket_id = 'employee-private'
  and (
    split_part(name, '/', 1) = (select public.current_employee_id())::text
    or (select public.can_manage_employees())
  )
);

-- Only files not yet attached to a request can be removed (failed uploads).
create policy "Employees remove own unattached leave documents"
on storage.objects for delete to authenticated
using (
  bucket_id = 'employee-private'
  and split_part(name, '/', 1) = (select public.current_employee_id())::text
  and split_part(name, '/', 2) = 'leave'
  and not exists (select 1 from public.leave_requests where document_path = storage.objects.name)
);

create or replace function public.attach_leave_document(p_request_id uuid, p_path text)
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
  if p_path is null or split_part(p_path, '/', 1) <> employee_uuid::text or split_part(p_path, '/', 2) <> 'leave' then
    raise exception 'Invalid document path';
  end if;
  if not exists (select 1 from storage.objects where bucket_id = 'employee-private' and name = p_path) then
    raise exception 'Upload the document before attaching it';
  end if;

  update public.leave_requests
  set document_path = p_path
  where id = p_request_id
    and employee_id = employee_uuid
    and status = 'Pending'
  returning * into request_row;
  if request_row.id is null then
    raise exception 'Pending leave request was not found';
  end if;
  return request_row;
end;
$$;

revoke all on function public.attach_leave_document(uuid, text) from public, anon;
grant execute on function public.attach_leave_document(uuid, text) to authenticated;
