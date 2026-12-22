-- Employee portal phase 2 tests: correction requests, notifications,
-- announcements, leave documents and world clock settings.
--
-- Run in the SQL editor of a STAGING Supabase project after applying every
-- migration. Everything is rolled back. Success ends with
-- "ALL PHASE 2 TESTS PASSED"; any failure raises an error starting "FAIL:".
--
-- Accounts (fixed UUIDs): ...a2 employee A, ...b2 employee B,
-- ...e2 hr_manager with an employee profile, ...f2 super_admin.

begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a2', 'p2.employee.a@rpsl.test', '{"full_name":"P2 Employee A"}'),
  ('00000000-0000-0000-0000-0000000000b2', 'p2.employee.b@rpsl.test', '{"full_name":"P2 Employee B"}'),
  ('00000000-0000-0000-0000-0000000000e2', 'p2.hr@rpsl.test', '{"full_name":"P2 HR"}'),
  ('00000000-0000-0000-0000-0000000000f2', 'p2.super@rpsl.test', '{"full_name":"P2 Super"}');
update public.profiles set role = 'hr_manager' where id = '00000000-0000-0000-0000-0000000000e2';
update public.profiles set role = 'super_admin' where id = '00000000-0000-0000-0000-0000000000f2';
delete from public.candidates where profile_id in ('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000f2');

-- Notifications from other tests or real HR accounts must not affect counts.
delete from public.employee_notifications;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000f2', true);
set local role authenticated;
select public.provision_employee('00000000-0000-0000-0000-0000000000a2', 'p2-a', 'P2 Employee A', 'p2.employee.a@rpsl.test');
select public.provision_employee('00000000-0000-0000-0000-0000000000b2', 'p2-b', 'P2 Employee B', 'p2.employee.b@rpsl.test');
select public.provision_employee('00000000-0000-0000-0000-0000000000e2', 'p2-hr', 'P2 HR', 'p2.hr@rpsl.test');
reset role;

select set_config('rpsl_test.p2_a', (select id::text from public.employee_profiles where employee_code = 'P2-A'), true);
select set_config('rpsl_test.p2_b', (select id::text from public.employee_profiles where employee_code = 'P2-B'), true);

-- Employee A: correction request -------------------------------------------------
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a2', true);
set local role authenticated;

select public.submit_correction_request(
  public.office_today() - 1,
  (public.office_today() - 1) + time '09:20',
  (public.office_today() - 1) + time '18:10',
  'Forgot to punch in'
);

do $$ begin
  begin
    perform public.submit_correction_request(public.office_today() - 1, (public.office_today() - 1) + time '09:00', null, 'Again');
    raise exception 'FAIL: second pending request for the same date was accepted';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if; end;

  begin
    perform public.submit_correction_request(public.office_today() + 1, (public.office_today() + 1) + time '09:00', null, 'Future');
    raise exception 'FAIL: future correction request was accepted';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if; end;

  begin
    perform public.submit_correction_request(public.office_today() - 2, (public.office_today() - 3) + time '09:00', null, 'Wrong day');
    raise exception 'FAIL: punch-in on another date was accepted';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if; end;

  begin
    insert into public.attendance_correction_requests (employee_id, attendance_date, requested_punch_in, reason)
    values (current_setting('rpsl_test.p2_a')::uuid, public.office_today() - 5, now() - interval '5 days', 'Direct');
    raise exception 'FAIL: employee inserted a correction request directly';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if; end;

  begin
    insert into public.employee_notifications (user_id, title, message)
    values ('00000000-0000-0000-0000-0000000000b2', 'Fake', 'Fake');
    raise exception 'FAIL: employee created a notification directly';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if; end;

  begin
    perform public.notify_hr('Fake', 'Fake', null, null);
    raise exception 'FAIL: employee called notify_hr';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if; end;
end $$;
reset role;

-- Employee B cannot see A's request ------------------------------------------------
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b2', true);
set local role authenticated;
do $$ begin
  if (select count(*) from public.attendance_correction_requests) <> 0 then
    raise exception 'FAIL: employee B can read employee A correction requests';
  end if;
  if (select count(*) from public.employee_notifications) <> 0 then
    raise exception 'FAIL: employee B received or can read notifications not addressed to them';
  end if;
  begin
    perform public.decide_correction_request(
      (select id from public.attendance_correction_requests limit 1), 'Approved');
    raise exception 'FAIL: employee decided a correction request';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if; end;
end $$;
reset role;

-- HR was notified, rejects without comment (refused), then approves ------------------
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e2', true);
set local role authenticated;
do $$
declare
  request_id uuid := (select id from public.attendance_correction_requests where status = 'Pending'
                      and employee_id = current_setting('rpsl_test.p2_a')::uuid);
begin
  if not exists (select 1 from public.employee_notifications where title = 'Attendance correction request') then
    raise exception 'FAIL: HR was not notified of the correction request';
  end if;
  begin
    perform public.decide_correction_request(request_id, 'Rejected', null);
    raise exception 'FAIL: rejection without a comment was accepted';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if; end;

  perform public.decide_correction_request(request_id, 'Approved', 'Confirmed with manager');

  if not exists (
    select 1 from public.attendance_records
    where employee_id = current_setting('rpsl_test.p2_a')::uuid
      and attendance_date = public.office_today() - 1
      and punch_in is not null and punch_out is not null
      and status in ('Present', 'Late', 'Half Day')
  ) then
    raise exception 'FAIL: approved correction was not applied to attendance';
  end if;
  if not exists (
    select 1 from public.attendance_adjustments
    where employee_id = current_setting('rpsl_test.p2_a')::uuid and reason like 'Employee request:%'
  ) then
    raise exception 'FAIL: approved correction left no audit record';
  end if;
end $$;
reset role;

-- HR cannot decide their own request; another admin can ----------------------------
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e2', true);
set local role authenticated;
select public.submit_correction_request(public.office_today() - 2, (public.office_today() - 2) + time '10:00', null, 'HR own request');
do $$ begin
  perform public.decide_correction_request(
    (select id from public.attendance_correction_requests where status = 'Pending' and reason = 'HR own request'), 'Rejected', 'Self review');
  raise exception 'FAIL: HR decided their own correction request';
exception when others then if sqlerrm like 'FAIL:%' then raise; end if;
end $$;
reset role;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000f2', true);
set local role authenticated;
select public.decide_correction_request(
  (select id from public.attendance_correction_requests where status = 'Pending' and reason = 'HR own request'),
  'Rejected', 'Please attach gate log');

-- Announcement published by HR notifies employees.
insert into public.office_announcements (title, message, status, author_id)
values ('Office closed Friday', 'Maintenance work.', 'Published', '00000000-0000-0000-0000-0000000000f2');
reset role;

-- Employee A: notifications ------------------------------------------------------------
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a2', true);
set local role authenticated;
do $$
declare
  affected integer;
begin
  if not exists (select 1 from public.employee_notifications where title = 'Attendance correction approved') then
    raise exception 'FAIL: employee was not notified of the approval';
  end if;
  if not exists (select 1 from public.employee_notifications where title = 'Announcement: Office closed Friday') then
    raise exception 'FAIL: employee was not notified of the announcement';
  end if;
  if exists (select 1 from public.employee_notifications where user_id <> '00000000-0000-0000-0000-0000000000a2') then
    raise exception 'FAIL: employee can read notifications of other users';
  end if;

  update public.employee_notifications set read_at = now();
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'FAIL: employee updated notifications directly'; end if;

  if public.mark_employee_notifications_read() < 2 then
    raise exception 'FAIL: mark_employee_notifications_read did not mark notifications';
  end if;
  if exists (select 1 from public.employee_notifications where read_at is null) then
    raise exception 'FAIL: notifications still unread';
  end if;
end $$;

-- Leave documents ---------------------------------------------------------------------
select public.submit_leave_request(
  (select id from public.leave_types where is_active order by name limit 1),
  public.office_today() + 20, public.office_today() + 20, 'Medical appointment'
);

do $$
declare
  own_path text := current_setting('rpsl_test.p2_a') || '/leave/certificate.pdf';
  other_path text := current_setting('rpsl_test.p2_b') || '/leave/forged.pdf';
  request_id uuid := (select id from public.leave_requests where reason = 'Medical appointment');
begin
  begin
    insert into storage.objects (bucket_id, name) values ('employee-private', other_path);
    raise exception 'FAIL: employee uploaded into another employee folder';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if; end;

  begin
    insert into storage.objects (bucket_id, name) values ('employee-private', current_setting('rpsl_test.p2_a') || '/payslips/x.pdf');
    raise exception 'FAIL: employee uploaded outside the leave folder';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if; end;

  insert into storage.objects (bucket_id, name) values ('employee-private', own_path);

  begin
    perform public.attach_leave_document(request_id, other_path);
    raise exception 'FAIL: employee attached another employee file';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if; end;

  perform public.attach_leave_document(request_id, own_path);
  if (select document_path from public.leave_requests where id = request_id) is distinct from own_path then
    raise exception 'FAIL: leave document was not attached';
  end if;
end $$;
reset role;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b2', true);
set local role authenticated;
do $$ begin
  if exists (select 1 from storage.objects where bucket_id = 'employee-private') then
    raise exception 'FAIL: employee B can see employee A documents';
  end if;
end $$;
reset role;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e2', true);
set local role authenticated;
do $$ begin
  if not exists (select 1 from storage.objects where bucket_id = 'employee-private') then
    raise exception 'FAIL: HR cannot read leave documents';
  end if;
  if not exists (select 1 from public.employee_notifications where title = 'New leave request') then
    raise exception 'FAIL: HR was not notified of the leave request';
  end if;
  begin
    update public.office_settings set world_clock_zones = array['Asia/Kolkata', 'Mars/Olympus'] where id = 1;
    raise exception 'FAIL: unknown world clock timezone was accepted';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if; end;
end $$;

-- Leave decision notifies the employee.
select public.decide_leave_request((select id from public.leave_requests where reason = 'Medical appointment'), 'Approved', 'Get well soon');
reset role;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a2', true);
set local role authenticated;
do $$ begin
  if not exists (select 1 from public.employee_notifications where title = 'Leave approved') then
    raise exception 'FAIL: employee was not notified of the leave decision';
  end if;
end $$;
reset role;

select 'ALL PHASE 2 TESTS PASSED' as result;

rollback;
