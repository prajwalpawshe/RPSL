-- Vacancy approval workflow and per-employee recruitment access.
--
--   * Only Main Admin (super_admin / admin) can publish a vacancy or mark an
--     application "Selected". Everyone else saves drafts and submits them.
--   * Office employees see no candidate data until Main Admin grants access.
--   * Candidates get a notification when their application or a document changes.
--
-- Nothing is dropped. Existing published/closed vacancies stay as they are.
-- Run the whole file once in the Supabase SQL Editor.

begin;

-- 1. Approval columns ----------------------------------------------------------

alter table public.vacancies
  add column if not exists approval_status text not null default 'draft'
    check (approval_status in ('draft', 'pending_approval', 'changes_requested', 'rejected', 'approved')),
  add column if not exists admin_remarks text,
  add column if not exists submitted_at timestamptz,
  add column if not exists approved_by uuid references public.profiles (id) on delete set null,
  add column if not exists approved_at timestamptz;

update public.vacancies set approval_status = 'approved' where status <> 'Draft';

-- What staff want the candidate to read (internal_remarks stays private).
alter table public.applications add column if not exists candidate_message text;

-- 2. Access that Main Admin grants to an office employee -----------------------

create table if not exists public.staff_permissions (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  recruitment boolean not null default false, -- vacancy drafts, CVs, progress
  documents boolean not null default false,   -- verify candidate documents
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.staff_permissions enable row level security;

create policy "Own permissions or admin"
on public.staff_permissions for select to authenticated
using (profile_id = (select auth.uid()) or (select public.can_manage_admin()));

create policy "Main admin grants permissions"
on public.staff_permissions for all to authenticated
using ((select public.can_manage_admin()))
with check ((select public.can_manage_admin()));

create or replace function public.has_recruitment_grant()
returns boolean language sql stable security definer set search_path = ''
as $$
  select public.current_employee_id() is not null and exists (
    select 1 from public.staff_permissions
    where profile_id = (select auth.uid()) and recruitment
  );
$$;

create or replace function public.has_document_grant()
returns boolean language sql stable security definer set search_path = ''
as $$
  select public.current_employee_id() is not null and exists (
    select 1 from public.staff_permissions
    where profile_id = (select auth.uid()) and documents
  );
$$;

create policy "Granted employees view candidates"
on public.candidates for select to authenticated
using ((select public.has_recruitment_grant()) or (select public.has_document_grant()));

create policy "Granted employees view vacancies"
on public.vacancies for select to authenticated
using ((select public.has_recruitment_grant()));
create policy "Granted employees draft vacancies"
on public.vacancies for insert to authenticated
with check ((select public.has_recruitment_grant()));
create policy "Granted employees edit vacancies"
on public.vacancies for update to authenticated
using ((select public.has_recruitment_grant()))
with check ((select public.has_recruitment_grant()));

create policy "Granted employees view applications"
on public.applications for select to authenticated
using ((select public.has_recruitment_grant()) or (select public.has_document_grant()));
create policy "Granted employees update progress"
on public.applications for update to authenticated
using ((select public.has_recruitment_grant()))
with check ((select public.has_recruitment_grant()));

create policy "Granted employees view CV metadata"
on public.candidate_cvs for select to authenticated
using ((select public.has_recruitment_grant()));

create policy "Verifiers view documents"
on public.candidate_documents for select to authenticated
using ((select public.has_document_grant()));
create policy "Verifiers decide documents"
on public.candidate_documents for update to authenticated
using ((select public.has_document_grant()))
with check ((select public.has_document_grant()));

create policy "Granted employees read candidate files"
on storage.objects for select to authenticated
using (
  bucket_id = 'candidate-private'
  and (
    ((select public.has_recruitment_grant())
      and exists (select 1 from public.candidate_cvs where storage_path = storage.objects.name))
    or ((select public.has_document_grant())
      and exists (select 1 from public.candidate_documents where storage_path = storage.objects.name))
  )
);

-- 3. Rules the screens cannot skip ---------------------------------------------
-- auth.uid() is null in the SQL Editor and service role, which stay unrestricted.

create or replace function public.enforce_vacancy_approval()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null or public.can_manage_admin() then
    if new.status = 'Open' then
      new.approval_status := 'approved';
    end if;
    if new.approval_status = 'approved' and (tg_op = 'INSERT' or old.approval_status <> 'approved') then
      new.approved_by := (select auth.uid());
      new.approved_at := now();
    end if;
    return new;
  end if;

  -- Closing or archiving an approved vacancy needs no new approval.
  if tg_op = 'UPDATE'
    and new.status in ('Closed', 'Archived') and old.status in ('Open', 'Closed')
    and (to_jsonb(new) - 'status' - 'updated_at') = (to_jsonb(old) - 'status' - 'updated_at') then
    return new;
  end if;

  -- Any other change by staff is a draft again until Main Admin approves it.
  if new.approval_status not in ('draft', 'pending_approval') then
    new.approval_status := 'draft';
  end if;
  new.status := 'Draft';
  new.approved_by := null;
  new.approved_at := null;
  new.admin_remarks := case when tg_op = 'UPDATE' then old.admin_remarks end;
  if new.approval_status = 'pending_approval' then
    new.submitted_at := now();
  end if;
  if tg_op = 'INSERT' then
    new.created_by := (select auth.uid());
  else
    new.created_by := old.created_by;
  end if;
  return new;
end;
$$;

create trigger vacancies_enforce_approval
before insert or update on public.vacancies
for each row execute function public.enforce_vacancy_approval();

create or replace function public.enforce_application_rules()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null or public.can_manage_admin() then
    return new;
  end if;
  if new.status is distinct from old.status and 'Selected' in (new.status, old.status) then
    raise exception 'Only Main Admin can make or reverse a selection';
  end if;
  if not public.can_manage_recruitment()
    and (to_jsonb(new) - 'status' - 'internal_remarks' - 'candidate_message' - 'updated_at')
      <> (to_jsonb(old) - 'status' - 'internal_remarks' - 'candidate_message' - 'updated_at') then
    raise exception 'You can only change the status and remarks';
  end if;
  return new;
end;
$$;

create trigger applications_enforce_rules
before update on public.applications
for each row execute function public.enforce_application_rules();

create or replace function public.enforce_document_rules()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null or public.can_manage_documents() then
    return new;
  end if;
  if (to_jsonb(new) - 'verification_status' - 'verification_remarks' - 'verified_by' - 'verified_at')
    <> (to_jsonb(old) - 'verification_status' - 'verification_remarks' - 'verified_by' - 'verified_at') then
    raise exception 'You can only record a verification decision';
  end if;
  new.verified_by := (select auth.uid());
  new.verified_at := now();
  return new;
end;
$$;

create trigger candidate_documents_enforce_rules
before update on public.candidate_documents
for each row execute function public.enforce_document_rules();

-- 4. Candidate notifications ---------------------------------------------------

create or replace function public.notify_candidate()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  recipient uuid;
  heading text;
  body text;
begin
  select profile_id into recipient from public.candidates where id = new.candidate_id;
  if recipient is null then
    return new;
  end if;

  if tg_table_name = 'applications' then
    if new.status is not distinct from old.status and new.candidate_message is not distinct from old.candidate_message then
      return new;
    end if;
    heading := 'Application update';
    body := 'Your application is now: ' || new.status || '.';
    if new.candidate_message is distinct from old.candidate_message and nullif(btrim(new.candidate_message), '') is not null then
      body := body || ' ' || new.candidate_message;
    end if;
  else
    if new.verification_status is not distinct from old.verification_status then
      return new;
    end if;
    heading := new.category || ': ' || case new.verification_status when 'Rejected' then 'correction needed' else lower(new.verification_status) end;
    body := coalesce(nullif(btrim(new.verification_remarks), ''),
      case new.verification_status when 'Rejected' then 'Please upload a clear copy again.' else 'No action needed.' end);
  end if;

  insert into public.notifications (profile_id, title, message, record_type, record_id)
  values (recipient, heading, body, tg_table_name, new.id);
  return new;
end;
$$;

create trigger applications_notify_candidate
after update on public.applications
for each row execute function public.notify_candidate();

create trigger candidate_documents_notify_candidate
after update on public.candidate_documents
for each row execute function public.notify_candidate();

commit;
