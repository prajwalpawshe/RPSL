-- Punch In again within 20 minutes of an accidental Punch Out to continue the
-- same day. Run once in the Supabase SQL Editor.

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
  resume_window constant interval := interval '20 minutes';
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

  -- Punched out by mistake: punching in again soon after reopens the same
  -- session, so hours are still counted from the first punch-in. With overnight
  -- shifts the session may belong to yesterday.
  select * into attendance_row
  from public.attendance_records
  where employee_id = employee_uuid
    and punch_in is not null
    and punch_out > office_now - resume_window
    and (
      attendance_date = office_date
      or (coalesce(settings_row.overnight_shifts_enabled, false) and attendance_date = office_date - 1)
    )
  order by punch_out desc
  limit 1
  for update;

  if attendance_row.id is not null then
    arrival_status := case
      when (attendance_row.punch_in at time zone office_timezone)::time
        > coalesce(settings_row.standard_start_time, '09:30'::time)
          + make_interval(mins => coalesce(settings_row.late_grace_minutes, 0))
        then 'Late'
      else 'Present'
    end;

    -- Kept where HR sees corrections, so every resume is on record.
    insert into public.attendance_adjustments (
      attendance_record_id, employee_id,
      original_punch_in, original_punch_out, original_status,
      corrected_punch_in, corrected_punch_out, corrected_status,
      reason, actor_id
    )
    values (
      attendance_row.id, employee_uuid,
      attendance_row.punch_in, attendance_row.punch_out, attendance_row.status,
      attendance_row.punch_in, null, arrival_status,
      'Punched in again within 20 minutes of punching out', (select auth.uid())
    );

    update public.attendance_records
    set punch_out = null,
        total_working_minutes = null,
        status = arrival_status
    where id = attendance_row.id
    returning * into attendance_row;
    return attendance_row;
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
