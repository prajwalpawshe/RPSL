-- Candidates must verify their mobile number (SMS code) before they can apply.
-- Run this only after SMS delivery has been tested, or nobody can apply.

create or replace function public.has_verified_phone()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from auth.users
    where id = (select auth.uid()) and phone_confirmed_at is not null
  );
$$;

revoke all on function public.has_verified_phone() from public, anon;
grant execute on function public.has_verified_phone() to authenticated;

-- Restrictive: applies on top of the existing insert rules. It only limits a
-- candidate applying for themselves, not staff.
drop policy if exists "Verified phone needed to apply" on public.applications;
create policy "Verified phone needed to apply"
on public.applications as restrictive for insert to authenticated
with check (
  (select public.has_verified_phone())
  or not exists (
    select 1 from public.candidates
    where candidates.id = applications.candidate_id
      and candidates.profile_id = (select auth.uid())
  )
);
