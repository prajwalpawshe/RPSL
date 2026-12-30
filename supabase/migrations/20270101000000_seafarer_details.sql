-- Seafarer details, document expiry dates, and rank / vessel type / joining
-- date on vacancies.

create table if not exists public.seafarer_details (
  id uuid primary key default gen_random_uuid(),
  candidate_id uuid not null unique references public.candidates (id) on delete cascade,
  rank text,
  indos_number text,
  cdc_number text,
  last_vessel text,
  last_vessel_type text,
  last_sign_off date,
  available_from date,
  kin_name text,
  kin_relation text,
  kin_phone text,
  updated_at timestamptz not null default now()
);

alter table public.seafarer_details enable row level security;
revoke all on public.seafarer_details from anon;
grant select, insert, update on public.seafarer_details to authenticated;

create or replace function public.is_own_candidate(p_candidate_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.candidates
    where id = p_candidate_id and profile_id = (select auth.uid())
  );
$$;
revoke all on function public.is_own_candidate(uuid) from public, anon;
grant execute on function public.is_own_candidate(uuid) to authenticated;

drop policy if exists "Candidates read own seafarer details" on public.seafarer_details;
create policy "Candidates read own seafarer details" on public.seafarer_details
for select to authenticated using (public.is_own_candidate(candidate_id));
drop policy if exists "Candidates add own seafarer details" on public.seafarer_details;
create policy "Candidates add own seafarer details" on public.seafarer_details
for insert to authenticated with check (public.is_own_candidate(candidate_id));
drop policy if exists "Candidates update own seafarer details" on public.seafarer_details;
create policy "Candidates update own seafarer details" on public.seafarer_details
for update to authenticated using (public.is_own_candidate(candidate_id)) with check (public.is_own_candidate(candidate_id));
drop policy if exists "Staff read seafarer details" on public.seafarer_details;
create policy "Staff read seafarer details" on public.seafarer_details
for select to authenticated using (
  (select public.has_staff_access())
  or (select public.has_recruitment_grant())
  or (select public.has_document_grant())
);

alter table public.candidate_documents add column if not exists expiry_date date;
alter table public.candidate_documents drop constraint if exists candidate_documents_category_check;
alter table public.candidate_documents add constraint candidate_documents_category_check
  check (category in ('Passport', 'CDC', 'INDoS', 'Certificate of Competency', 'STCW Certificate', 'Medical Certificate',
    'Aadhaar Card', 'PAN Card', 'Voter ID', 'Educational Certificate', 'Experience Certificate', 'Address Proof', 'Other'));

alter table public.vacancies add column if not exists rank text;
alter table public.vacancies add column if not exists vessel_type text;
alter table public.vacancies add column if not exists joining_date date;
