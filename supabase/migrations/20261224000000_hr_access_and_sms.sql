-- HR access management and SMS/WhatsApp audit log.
--
-- 1. Only super_admin, admin and company_admin may grant or remove HR access
--    (hr_manager / hr_admin). HR users can add employees but cannot create
--    other HR users. Administrator roles are never changed by these functions.
-- 2. employee_messages records every SMS/WhatsApp sent through Twilio by the
--    invite-employee Edge Function (written with the service role only).
--
-- Additive: no existing data is changed.

create or replace function public.can_grant_hr_access()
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
      and role in ('super_admin', 'admin', 'company_admin')
  );
$$;

create or replace function public.set_hr_access(p_user_id uuid, p_role text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_role_name text;
  new_role text;
begin
  if not public.can_grant_hr_access() then
    raise exception 'Only an administrator can change HR access';
  end if;
  if p_user_id = (select auth.uid()) then
    raise exception 'You cannot change your own access';
  end if;
  if p_role is not null and p_role not in ('hr_manager', 'hr_admin') then
    raise exception 'HR role must be hr_manager or hr_admin';
  end if;

  select role into current_role_name from public.profiles where id = p_user_id for update;
  if current_role_name is null then
    raise exception 'The account was not found';
  end if;
  if current_role_name not in ('employee', 'hr_manager', 'hr_admin') then
    raise exception 'Only employee or HR accounts can be changed here';
  end if;
  if not exists (select 1 from public.employee_profiles where user_id = p_user_id) then
    raise exception 'Add the person as an employee first';
  end if;

  -- null removes HR access and returns the account to a plain employee.
  new_role := coalesce(p_role, 'employee');
  update public.profiles set role = new_role where id = p_user_id;

  insert into public.activity_logs (actor_id, action, record_type, record_id, details)
  values (
    (select auth.uid()),
    case when p_role is null then 'HR access removed' else 'HR access granted' end,
    'profile',
    p_user_id,
    jsonb_build_object('from', current_role_name, 'to', new_role)
  );
  return new_role;
end;
$$;

revoke all on function public.can_grant_hr_access() from public, anon;
revoke all on function public.set_hr_access(uuid, text) from public, anon;
grant execute on function public.can_grant_hr_access() to authenticated;
grant execute on function public.set_hr_access(uuid, text) to authenticated;

create table public.employee_messages (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid references public.employee_profiles(id) on delete set null,
  channel text not null check (channel in ('sms', 'whatsapp')),
  purpose text not null check (purpose in ('invitation', 'login_reminder')),
  to_phone_last4 text,
  status text not null check (status in ('sent', 'failed')),
  provider_message_id text,
  error text,
  actor_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index employee_messages_employee_idx on public.employee_messages (employee_id, created_at desc);

alter table public.employee_messages enable row level security;

-- HR can read the log. Only the Edge Function (service role) writes to it.
create policy "HR reads employee message log"
on public.employee_messages for select to authenticated
using ((select public.can_manage_employees()));
