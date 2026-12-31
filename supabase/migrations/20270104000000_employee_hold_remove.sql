-- Hold (Suspended) and Remove (Exited) must block every screen, including HR.
-- The sign-in profile follows the employment status. Run once, after
-- 20261224000000_hr_access_and_sms.sql.

create or replace function public.sync_employee_access()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  blocked boolean := new.employment_status in ('Suspended', 'Exited');
  target_role text;
begin
  if new.employment_status is not distinct from old.employment_status then
    return new;
  end if;

  select role into target_role from public.profiles where id = new.user_id;

  -- auth.uid() is null in the SQL Editor and for server-side jobs.
  if (select auth.uid()) is not null then
    if blocked and new.user_id = (select auth.uid()) then
      raise exception 'You cannot hold or remove your own account';
    end if;
    if target_role <> 'employee' and not public.can_grant_hr_access() then
      raise exception 'Only an administrator can hold, remove or reactivate HR and staff accounts';
    end if;
    if target_role = 'super_admin' and not exists (
      select 1 from public.profiles where id = (select auth.uid()) and role = 'super_admin'
    ) then
      raise exception 'Only a super admin can change a super admin account';
    end if;
  end if;

  if blocked then
    update public.profiles set is_active = false where id = new.user_id;
  elsif old.employment_status in ('Suspended', 'Exited') then
    update public.profiles set is_active = true where id = new.user_id;
  end if;
  return new;
end;
$$;

revoke all on function public.sync_employee_access() from public, anon, authenticated;

drop trigger if exists employee_profiles_sync_access on public.employee_profiles;
create trigger employee_profiles_sync_access
before update of employment_status on public.employee_profiles
for each row execute function public.sync_employee_access();

-- People already held or removed.
update public.profiles set is_active = false
where id in (
  select user_id from public.employee_profiles
  where employment_status in ('Suspended', 'Exited')
);
