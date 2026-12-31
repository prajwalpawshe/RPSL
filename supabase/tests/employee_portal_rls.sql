-- Employee portal security and workflow tests.
--
-- Run in the SQL editor of a STAGING Supabase project after applying every
-- migration. Everything runs in one transaction that is rolled back, so no test
-- users or records are left behind. Any failure stops the script with an error
-- that starts with "FAIL:". Success ends with "ALL EMPLOYEE PORTAL TESTS PASSED".
--
-- Accounts used (fixed UUIDs):
--   ...c1 candidate, ...a1 employee A, ...b1 employee B,
--   ...e1 hr_manager who also has an employee profile, ...f1 super_admin.

begin;

-- Setup (runs as the database owner) ---------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000c1', 'candidate@rpsl.test', '{"full_name":"Test Candidate"}'),
  ('00000000-0000-0000-0000-0000000000a1', 'employee.a@rpsl.test', '{"full_name":"Employee A"}'),
  ('00000000-0000-0000-0000-0000000000b1', 'employee.b@rpsl.test', '{"full_name":"Employee B"}'),
  ('00000000-0000-0000-0000-0000000000e1', 'hr@rpsl.test', '{"full_name":"HR Manager"}'),
  ('00000000-0000-0000-0000-0000000000f1', 'super@rpsl.test', '{"full_name":"Super Admin"}');

update public.profiles set role = 'hr_manager' where id = '00000000-0000-0000-0000-0000000000e1';
update public.profiles set role = 'super_admin' where id = '00000000-0000-0000-0000-0000000000f1';
delete from public.candidates where profile_id in (
  '00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000f1'
);

-- HR provisions employees -------------------------------------------------------
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e1', true);
set local role authenticated;

select public.provision_employee('00000000-0000-0000-0000-0000000000a1', 'emp-a', 'Employee A', 'employee.a@rpsl.test');
select public.provision_employee('00000000-0000-0000-0000-0000000000b1', 'emp-b', 'Employee B', 'employee.b@rpsl.test');
select public.provision_employee('00000000-0000-0000-0000-0000000000e1', 'emp-hr', 'HR Manager', 'hr@rpsl.test');
select public.provision_employee('00000000-0000-0000-0000-0000000000f1', 'emp-sa', 'Super Admin', 'super@rpsl.test');

do $$ begin
  update public.employee_profiles set user_id = '00000000-0000-0000-0000-0000000000b1' where employee_code = 'EMP-A';
  raise exception 'FAIL: HR re-linked an employee to another sign-in account';
exception when others then
  if sqlerrm like 'FAIL:%' then raise; end if;
end $$;

reset role;

do $$ begin
  if (select role from public.profiles where id = '00000000-0000-0000-0000-0000000000f1') <> 'super_admin' then
    raise exception 'FAIL: provisioning changed a super_admin role';
  end if;
  if (select role from public.profiles where id = '00000000-0000-0000-0000-0000000000e1') <> 'hr_manager' then
    raise exception 'FAIL: provisioning changed an HR role';
  end if;
  if (select role from public.profiles where id = '00000000-0000-0000-0000-0000000000a1') <> 'employee' then
    raise exception 'FAIL: invited account was not promoted to employee';
  end if;
  if exists (select 1 from public.candidates where profile_id = '00000000-0000-0000-0000-0000000000a1') then
    raise exception 'FAIL: empty candidate record of a new employee was not removed';
  end if;
end $$;

-- Employee B's id, captured here because RLS hides it from employee A.
select set_config('rpsl_test.employee_b',
  (select id::text from public.employee_profiles where employee_code = 'EMP-B'), true);

-- Employee A forgot to punch out yesterday.
insert into public.attendance_records (employee_id, attendance_date, punch_in, status)
select id, public.office_today() - 1, now() - interval '1 day', 'Present'
from public.employee_profiles where employee_code = 'EMP-A';

-- Employee B punches in --------------------------------------------------------
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b1', true);
set local role authenticated;
select public.punch_in();
select public.submit_leave_request(
  (select id from public.leave_types where code = 'CL'),
  public.office_today() + 10, public.office_today() + 11, 'Family function'
);
reset role;

-- Employee A ---------------------------------------------------------------------
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', true);
set local role authenticated;

do $$
declare
  affected integer;
begin
  -- Not recruitment staff any more.
  if (select count(*) from public.candidates) <> 0 then raise exception 'FAIL: employee can read candidate records'; end if;
  if (select count(*) from public.applications) <> 0 then raise exception 'FAIL: employee can read applications'; end if;
  if (select count(*) from public.activity_logs) <> 0 then raise exception 'FAIL: employee can read activity logs'; end if;
  if (select count(*) from public.profiles) <> 1 then raise exception 'FAIL: employee can read other profiles'; end if;

  -- Cannot change own role.
  update public.profiles set role = 'super_admin' where id = '00000000-0000-0000-0000-0000000000a1';
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'FAIL: employee changed their own role'; end if;

  -- Cannot see employee B.
  if (select count(*) from public.employee_profiles) <> 1 then raise exception 'FAIL: employee sees other employee profiles'; end if;
  if exists (select 1 from public.attendance_records ar join public.employee_profiles ep on ep.id = ar.employee_id where ep.employee_code = 'EMP-B') then
    raise exception 'FAIL: employee A can read employee B attendance';
  end if;
  if (select count(*) from public.leave_requests) <> 0 then raise exception 'FAIL: employee A can read employee B leave'; end if;
end $$;

-- Missing punch-out does not block today's punch-in and is flagged.
select public.punch_in();

do $$ begin
  if not exists (
    select 1 from public.get_attendance_calendar(null, public.office_today() - 1)
    where calendar_date = public.office_today() - 1 and day_status = 'Missing Punch Out'
  ) then
    raise exception 'FAIL: missing punch-out was not flagged';
  end if;
  if not exists (
    select 1 from public.get_attendance_calendar(null, public.office_today())
    where calendar_date = public.office_today() and day_status = 'Logged In'
  ) then
    raise exception 'FAIL: today is not shown as Logged In';
  end if;
end $$;

do $$ begin
  perform public.punch_in();
  raise exception 'FAIL: duplicate punch-in was accepted';
exception when others then
  if sqlerrm not like '%active attendance session already exists%' then raise exception 'FAIL: duplicate punch-in: %', sqlerrm; end if;
end $$;

select public.punch_out();

do $$ begin
  perform public.punch_out();
  raise exception 'FAIL: punch-out without an active session was accepted';
exception when others then
  if sqlerrm not like '%No active attendance session%' then raise exception 'FAIL: invalid punch-out: %', sqlerrm; end if;
end $$;

-- Punched out by mistake: punching in again within 20 minutes continues the day.
do $$ begin
  if (public.punch_in()).punch_out is not null then raise exception 'FAIL: resume did not reopen the session'; end if;
end $$;
select public.punch_out();

-- After 20 minutes the day is closed.
reset role;
update public.attendance_records set punch_out = punch_out - interval '21 minutes', punch_in = punch_in - interval '21 minutes'
where attendance_date = public.office_today()
  and employee_id in (select id from public.employee_profiles where user_id = '00000000-0000-0000-0000-0000000000a1');
set local role authenticated;

do $$ begin
  perform public.punch_in();
  raise exception 'FAIL: second session on the same day was accepted';
exception when others then
  if sqlerrm not like '%completed attendance session%' then raise exception 'FAIL: second punch-in: %', sqlerrm; end if;
end $$;

do $$
declare
  affected integer;
begin
  update public.attendance_records set status = 'Present', total_working_minutes = 600;
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'FAIL: employee edited attendance directly'; end if;
end $$;

do $$ begin
  insert into public.attendance_adjustments (attendance_record_id, employee_id, reason)
  select id, employee_id, 'self-approved' from public.attendance_records limit 1;
  raise exception 'FAIL: employee wrote an attendance adjustment';
exception when others then
  if sqlerrm like 'FAIL:%' then raise; end if;
end $$;

do $$ begin
  perform * from public.get_attendance_calendar(
    current_setting('rpsl_test.employee_b')::uuid, public.office_today()
  );
  raise exception 'FAIL: employee read another employee calendar';
exception when others then
  if sqlerrm like 'FAIL:%' then raise; end if;
end $$;

-- Leave rules.
select public.submit_leave_request(
  (select id from public.leave_types where code = 'CL'),
  public.office_today() + 1, public.office_today() + 2, 'Medical appointment'
);

do $$ begin
  perform public.submit_leave_request((select id from public.leave_types where code = 'CL'),
    public.office_today() + 2, public.office_today() + 3, 'Overlap');
  raise exception 'FAIL: overlapping leave accepted';
exception when others then
  if sqlerrm not like '%overlapping leave%' then raise exception 'FAIL: overlap: %', sqlerrm; end if;
end $$;

do $$ begin
  perform public.submit_leave_request((select id from public.leave_types where code = 'CL'),
    public.office_today() + 5, public.office_today() + 4, 'Backwards');
  raise exception 'FAIL: invalid leave range accepted';
exception when others then
  if sqlerrm not like '%End date cannot precede%' then raise exception 'FAIL: range: %', sqlerrm; end if;
end $$;

do $$ begin
  perform public.submit_leave_request((select id from public.leave_types where code = 'CL'),
    public.office_today() - 3, public.office_today() - 2, 'Past');
  raise exception 'FAIL: past leave accepted';
exception when others then
  if sqlerrm not like '%cannot be in the past%' then raise exception 'FAIL: past: %', sqlerrm; end if;
end $$;

do $$ begin
  perform public.decide_leave_request((select id from public.leave_requests limit 1), 'Approved', null);
  raise exception 'FAIL: employee approved their own leave';
exception when others then
  if sqlerrm not like '%leave management access%' then raise exception 'FAIL: self approval: %', sqlerrm; end if;
end $$;

do $$ begin
  perform public.provision_employee('00000000-0000-0000-0000-0000000000a1', 'x', 'x', 'x@x.test');
  raise exception 'FAIL: employee used provisioning';
exception when others then
  if sqlerrm like 'FAIL:%' then raise; end if;
end $$;

do $$ begin
  perform public.flag_missing_punch_outs();
  raise exception 'FAIL: employee ran an HR function';
exception when others then
  if sqlerrm like 'FAIL:%' then raise; end if;
end $$;

do $$ begin
  perform * from public.get_attendance_summary(public.office_today());
  raise exception 'FAIL: employee read the payroll summary';
exception when others then
  if sqlerrm like 'FAIL:%' then raise; end if;
end $$;

reset role;

-- Candidate ----------------------------------------------------------------------
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', true);
set local role authenticated;

do $$ begin
  if (select count(*) from public.employee_profiles) <> 0 then raise exception 'FAIL: candidate can read employee profiles'; end if;
  if (select count(*) from public.attendance_records) <> 0 then raise exception 'FAIL: candidate can read attendance'; end if;
  if (select count(*) from public.leave_requests) <> 0 then raise exception 'FAIL: candidate can read leave requests'; end if;
end $$;

do $$ begin
  perform public.punch_in();
  raise exception 'FAIL: candidate punched in';
exception when others then
  if sqlerrm not like '%Active employee access%' then raise exception 'FAIL: candidate punch: %', sqlerrm; end if;
end $$;

reset role;

-- HR manager ------------------------------------------------------------------------
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e1', true);
set local role authenticated;

select public.submit_leave_request(
  (select id from public.leave_types where code = 'SL'),
  public.office_today() + 20, public.office_today() + 20, 'HR own leave'
);

do $$
declare
  affected integer;
  employee_a uuid := (select id from public.employee_profiles where employee_code = 'EMP-A');
  employee_hr uuid := (select id from public.employee_profiles where employee_code = 'EMP-HR');
  decided public.leave_requests;
begin
  if (select count(*) from public.get_attendance_day(public.office_today())) < 4 then
    raise exception 'FAIL: HR day view is missing employees';
  end if;
  if (select count(*) from public.get_attendance_summary(public.office_today())) < 4 then
    raise exception 'FAIL: HR monthly summary is missing employees';
  end if;
  perform public.flag_missing_punch_outs();

  begin
    update public.office_settings set timezone = 'Mars/Olympus' where id = 1;
    raise exception 'FAIL: invalid office timezone accepted';
  exception when others then
    if sqlerrm not like '%Unknown timezone%' then raise exception 'FAIL: timezone check: %', sqlerrm; end if;
  end;

  -- Cannot decide own request.
  begin
    perform public.decide_leave_request(
      (select id from public.leave_requests where employee_id = employee_hr), 'Approved', null);
    raise exception 'FAIL: HR approved their own leave';
  exception when others then
    if sqlerrm not like '%cannot decide your own%' then raise exception 'FAIL: HR self approval: %', sqlerrm; end if;
  end;

  -- Direct table writes are blocked; decisions must use the function.
  update public.leave_requests set status = 'Approved' where employee_id = employee_hr;
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'FAIL: HR approved leave by editing the table'; end if;

  decided := public.decide_leave_request(
    (select id from public.leave_requests where employee_id = employee_a), 'Approved', 'Approved');
  if decided.status <> 'Approved' or decided.reviewer_id <> '00000000-0000-0000-0000-0000000000e1' or decided.reviewed_at is null then
    raise exception 'FAIL: leave decision was not stamped';
  end if;

  -- Corrections need a reason, are audited and cannot target yourself.
  begin
    perform public.correct_attendance(employee_a, public.office_today() - 1, null, null, 'Absent', '  ');
    raise exception 'FAIL: correction without reason accepted';
  exception when others then
    if sqlerrm not like '%reason is required%' then raise exception 'FAIL: correction reason: %', sqlerrm; end if;
  end;

  begin
    perform public.correct_attendance(employee_hr, public.office_today(), null, null, 'Present', 'Self fix');
    raise exception 'FAIL: HR corrected own attendance';
  exception when others then
    if sqlerrm not like '%your own attendance%' then raise exception 'FAIL: own correction: %', sqlerrm; end if;
  end;

  perform public.correct_attendance(
    employee_a,
    public.office_today() - 1,
    ((public.office_today() - 1)::timestamp + time '09:30'),
    ((public.office_today() - 1)::timestamp + time '18:00'),
    'Present',
    'Forgot to punch out; confirmed by manager'
  );
  if not exists (
    select 1 from public.attendance_adjustments
    where employee_id = employee_a
      and original_status = 'Missing Punch Out'
      and corrected_status = 'Present'
      and actor_id = '00000000-0000-0000-0000-0000000000e1'
  ) then
    raise exception 'FAIL: correction did not create an audit record';
  end if;

  -- An approved leave day shows as Leave in the calendar.
  if not exists (
    select 1 from public.get_attendance_calendar(employee_a, public.office_today() + 1)
    where calendar_date = public.office_today() + 1 and day_status in ('Leave')
  ) then
    raise exception 'FAIL: approved leave is not shown on the calendar';
  end if;
end $$;

reset role;

-- Employee A sees own adjustment, not others ------------------------------------
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', true);
set local role authenticated;
do $$ begin
  if (select count(*) from public.attendance_adjustments where reason not like 'Punched in again%') <> 1 then
    raise exception 'FAIL: employee A should see exactly their own adjustment';
  end if;
end $$;
reset role;

-- Anonymous visitor --------------------------------------------------------------------
select set_config('request.jwt.claim.sub', '', true);
set local role anon;
do $$ begin
  if (select count(*) from public.employee_profiles) <> 0 then raise exception 'FAIL: anonymous visitor can read employees'; end if;
end $$;
do $$ begin
  perform public.punch_in();
  raise exception 'FAIL: anonymous visitor punched in';
exception when others then
  if sqlerrm like 'FAIL:%' then raise; end if;
end $$;
reset role;

select 'ALL EMPLOYEE PORTAL TESTS PASSED' as result;

rollback;
