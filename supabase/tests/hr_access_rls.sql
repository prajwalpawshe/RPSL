-- HR access and message log tests.
-- Run on a STAGING project after all migrations. Everything is rolled back.
-- Success ends with "ALL HR ACCESS TESTS PASSED".
--
-- Accounts: ...a3 employee, ...e3 hr_manager, ...f3 super_admin, ...c3 company_admin.

begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a3', 'p3.employee@rpsl.test', '{"full_name":"P3 Employee"}'),
  ('00000000-0000-0000-0000-0000000000e3', 'p3.hr@rpsl.test', '{"full_name":"P3 HR"}'),
  ('00000000-0000-0000-0000-0000000000f3', 'p3.super@rpsl.test', '{"full_name":"P3 Super"}'),
  ('00000000-0000-0000-0000-0000000000c3', 'p3.company@rpsl.test', '{"full_name":"P3 Company Admin"}');
update public.profiles set role = 'hr_manager' where id = '00000000-0000-0000-0000-0000000000e3';
update public.profiles set role = 'super_admin' where id = '00000000-0000-0000-0000-0000000000f3';
update public.profiles set role = 'company_admin' where id = '00000000-0000-0000-0000-0000000000c3';

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000f3', true);
set local role authenticated;
select public.provision_employee('00000000-0000-0000-0000-0000000000a3', 'p3-a', 'P3 Employee', 'p3.employee@rpsl.test');
select public.provision_employee('00000000-0000-0000-0000-0000000000c3', 'p3-c', 'P3 Company Admin', 'p3.company@rpsl.test');
reset role;

-- HR manager cannot grant HR access or read past their scope ---------------------
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e3', true);
set local role authenticated;
do $$ begin
  if public.can_grant_hr_access() then raise exception 'FAIL: hr_manager reported as able to grant HR access'; end if;
  begin
    perform public.set_hr_access('00000000-0000-0000-0000-0000000000a3', 'hr_admin');
    raise exception 'FAIL: hr_manager granted HR access';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if; end;
end $$;
reset role;

-- Employee cannot grant themselves HR, nor write the message log -----------------
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a3', true);
set local role authenticated;
do $$ begin
  begin
    perform public.set_hr_access('00000000-0000-0000-0000-0000000000a3', 'hr_admin');
    raise exception 'FAIL: employee granted themselves HR access';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if; end;
  begin
    insert into public.employee_messages (channel, purpose, status) values ('sms', 'invitation', 'sent');
    raise exception 'FAIL: employee wrote to the message log';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if; end;
  if (select count(*) from public.employee_messages) <> 0 then
    raise exception 'FAIL: employee can read the message log';
  end if;
end $$;
reset role;

-- Super admin grants and removes HR access ----------------------------------------
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000f3', true);
set local role authenticated;
do $$ begin
  if not public.can_grant_hr_access() then raise exception 'FAIL: super_admin cannot grant HR access'; end if;

  perform public.set_hr_access('00000000-0000-0000-0000-0000000000a3', 'hr_manager');
  if (select role from public.profiles where id = '00000000-0000-0000-0000-0000000000a3') <> 'hr_manager' then
    raise exception 'FAIL: HR access was not granted';
  end if;
  if not exists (select 1 from public.activity_logs where action = 'HR access granted' and record_id = '00000000-0000-0000-0000-0000000000a3') then
    raise exception 'FAIL: HR grant was not logged';
  end if;

  perform public.set_hr_access('00000000-0000-0000-0000-0000000000a3', null);
  if (select role from public.profiles where id = '00000000-0000-0000-0000-0000000000a3') <> 'employee' then
    raise exception 'FAIL: HR access was not removed';
  end if;

  -- Administrator roles are never changed here, even if they have an employee record.
  begin
    perform public.set_hr_access('00000000-0000-0000-0000-0000000000c3', 'hr_manager');
    raise exception 'FAIL: set_hr_access demoted a company_admin';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if; end;

  begin
    perform public.set_hr_access('00000000-0000-0000-0000-0000000000f3', 'hr_manager');
    raise exception 'FAIL: admin changed their own access';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if; end;

  begin
    perform public.set_hr_access('00000000-0000-0000-0000-0000000000a3', 'super_admin');
    raise exception 'FAIL: set_hr_access granted an admin role';
  exception when others then if sqlerrm like 'FAIL:%' then raise; end if; end;
end $$;
reset role;

-- Service role writes the log; HR can read it ------------------------------------
insert into public.employee_messages (employee_id, channel, purpose, to_phone_last4, status)
select id, 'sms', 'invitation', '4321', 'sent' from public.employee_profiles where employee_code = 'P3-A';

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e3', true);
set local role authenticated;
do $$ begin
  if (select count(*) from public.employee_messages) <> 1 then raise exception 'FAIL: HR cannot read the message log'; end if;
end $$;
reset role;

select 'ALL HR ACCESS TESTS PASSED' as result;

rollback;
