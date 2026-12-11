create extension if not exists pgcrypto;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text not null default '',
  role text not null default 'candidate'
    check (role in ('candidate', 'super_admin', 'admin', 'hr_manager', 'recruitment_executive', 'document_verification_executive', 'viewer')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.candidates (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid unique references public.profiles (id) on delete set null,
  candidate_code text unique,
  full_name text not null,
  father_name text,
  mother_name text,
  date_of_birth date,
  gender text,
  mobile text,
  alternate_mobile text,
  email text,
  address text,
  city text,
  state text,
  pin_code text,
  qualification text,
  experience_months integer check (experience_months is null or experience_months >= 0),
  skills text[] not null default '{}',
  category text,
  status text not null default 'Active' check (status in ('Active', 'Inactive', 'Blocked')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create sequence public.candidate_code_sequence;

create function public.assign_candidate_code()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.candidate_code is null then
    new.candidate_code := 'RPSL-' || lpad(nextval('public.candidate_code_sequence')::text, 6, '0');
  end if;
  return new;
end;
$$;

create trigger candidates_assign_code
before insert on public.candidates
for each row execute function public.assign_candidate_code();

create table public.vacancies (
  id uuid primary key default gen_random_uuid(),
  vacancy_code text unique,
  job_title text not null,
  department text not null default 'Deck',
  employer_name text,
  location text,
  openings integer not null default 1 check (openings > 0),
  salary_min numeric(12, 2),
  salary_max numeric(12, 2),
  qualification text,
  required_experience_months integer check (required_experience_months is null or required_experience_months >= 0),
  description text,
  required_documents text[] not null default '{}',
  application_start date,
  application_deadline date,
  status text not null default 'Draft' check (status in ('Draft', 'Open', 'Closed', 'Archived')),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create sequence public.vacancy_code_sequence;

create function public.assign_vacancy_code()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.vacancy_code is null then
    new.vacancy_code := 'RPSL-VAC-' || lpad(nextval('public.vacancy_code_sequence')::text, 6, '0');
  end if;
  return new;
end;
$$;

create trigger vacancies_assign_code
before insert on public.vacancies
for each row execute function public.assign_vacancy_code();

create table public.applications (
  id uuid primary key default gen_random_uuid(),
  candidate_id uuid not null references public.candidates (id) on delete cascade,
  vacancy_id uuid not null references public.vacancies (id) on delete restrict,
  status text not null default 'New Application'
    check (status in ('New Application', 'Under Review', 'Documents Pending', 'Documents Verified', 'Shortlisted', 'Interview Scheduled', 'Selected', 'Rejected', 'On Hold')),
  internal_remarks text,
  assigned_to uuid references public.profiles (id) on delete set null,
  applied_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (candidate_id, vacancy_id)
);

create table public.candidate_cvs (
  id uuid primary key default gen_random_uuid(),
  candidate_id uuid not null unique references public.candidates (id) on delete cascade,
  storage_path text not null unique,
  file_name text not null,
  mime_type text not null check (mime_type in ('application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')),
  file_size bigint not null check (file_size > 0 and file_size <= 20971520),
  uploaded_at timestamptz not null default now()
);

create table public.candidate_documents (
  id uuid primary key default gen_random_uuid(),
  candidate_id uuid not null references public.candidates (id) on delete cascade,
  category text not null check (category in ('Aadhaar Card', 'PAN Card', 'Passport', 'Voter ID', 'Educational Certificate', 'Experience Certificate', 'Address Proof', 'Other')),
  storage_path text not null unique,
  file_name text not null,
  mime_type text not null,
  file_size bigint not null check (file_size > 0 and file_size <= 20971520),
  verification_status text not null default 'Pending' check (verification_status in ('Pending', 'Verified', 'Rejected')),
  verification_remarks text,
  verified_by uuid references public.profiles (id) on delete set null,
  uploaded_at timestamptz not null default now(),
  verified_at timestamptz
);

create table public.candidate_photos (
  id uuid primary key default gen_random_uuid(),
  candidate_id uuid not null unique references public.candidates (id) on delete cascade,
  storage_path text not null unique,
  file_name text not null,
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp')),
  file_size bigint not null check (file_size > 0 and file_size <= 10485760),
  uploaded_at timestamptz not null default now()
);

create table public.application_status_history (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  previous_status text,
  new_status text not null,
  remarks text,
  created_at timestamptz not null default now()
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid references public.profiles (id) on delete cascade,
  title text not null,
  message text not null,
  record_type text,
  record_id uuid,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null,
  record_type text not null,
  record_id uuid,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create index candidates_name_idx on public.candidates (full_name);
create index candidates_email_idx on public.candidates (email);
create index candidates_mobile_idx on public.candidates (mobile);
create index applications_status_date_idx on public.applications (status, applied_at desc);
create index applications_vacancy_idx on public.applications (vacancy_id);
create index applications_candidate_idx on public.applications (candidate_id);
create index documents_candidate_idx on public.candidate_documents (candidate_id, uploaded_at desc);
create index activity_logs_date_idx on public.activity_logs (created_at desc);

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_set_updated_at before update on public.profiles
for each row execute function public.set_updated_at();
create trigger candidates_set_updated_at before update on public.candidates
for each row execute function public.set_updated_at();
create trigger vacancies_set_updated_at before update on public.vacancies
for each row execute function public.set_updated_at();
create trigger applications_set_updated_at before update on public.applications
for each row execute function public.set_updated_at();

create function public.has_staff_access()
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
      and role <> 'candidate'
  );
$$;

create function public.can_manage_recruitment()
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
      and role in ('super_admin', 'admin', 'hr_manager', 'recruitment_executive')
  );
$$;

create function public.can_manage_documents()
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
      and role in ('super_admin', 'admin', 'document_verification_executive')
  );
$$;

create function public.can_manage_admin()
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
      and role in ('super_admin', 'admin')
  );
$$;

create function public.create_candidate_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  candidate_row_id uuid;
  requested_vacancy_id uuid;
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', '')
  );

  insert into public.candidates (profile_id, full_name, email, mobile, category)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    new.email,
    new.raw_user_meta_data ->> 'mobile',
    new.raw_user_meta_data ->> 'category'
  )
  returning id into candidate_row_id;

  if new.raw_user_meta_data ->> 'vacancy_id' ~*
    '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    requested_vacancy_id := (new.raw_user_meta_data ->> 'vacancy_id')::uuid;
  end if;
  if requested_vacancy_id is not null then
    insert into public.applications (candidate_id, vacancy_id)
    select candidate_row_id, id
    from public.vacancies
    where id = requested_vacancy_id
      and status = 'Open'
      and (application_start is null or application_start <= current_date)
      and (application_deadline is null or application_deadline >= current_date);
  end if;
  return new;
end;
$$;

create trigger auth_user_create_candidate
after insert on auth.users
for each row execute function public.create_candidate_profile();

create function public.log_application_status_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status is distinct from new.status or old.internal_remarks is distinct from new.internal_remarks then
    insert into public.application_status_history (
      application_id, actor_id, previous_status, new_status, remarks
    ) values (
      new.id,
      (select auth.uid()),
      old.status,
      new.status,
      new.internal_remarks
    );
    insert into public.activity_logs (actor_id, action, record_type, record_id, details)
    values (
      (select auth.uid()),
      'application_updated',
      'application',
      new.id,
      jsonb_build_object('previous_status', old.status, 'new_status', new.status)
    );
  end if;
  return new;
end;
$$;

create trigger applications_log_status_change
after update on public.applications
for each row execute function public.log_application_status_change();

create function public.log_candidate_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.activity_logs (actor_id, action, record_type, record_id, details)
  values (
    (select auth.uid()),
    case when tg_op = 'INSERT' then 'candidate_created' else 'candidate_updated' end,
    'candidate',
    new.id,
    jsonb_build_object('candidate_code', new.candidate_code)
  );
  return new;
end;
$$;

create trigger candidates_log_activity
after insert or update on public.candidates
for each row execute function public.log_candidate_activity();

create function public.log_vacancy_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.activity_logs (actor_id, action, record_type, record_id, details)
  values (
    (select auth.uid()),
    case when tg_op = 'INSERT' then 'vacancy_created' else 'vacancy_updated' end,
    'vacancy',
    new.id,
    jsonb_build_object('vacancy_code', new.vacancy_code, 'status', new.status)
  );
  return new;
end;
$$;

create trigger vacancies_log_activity
after insert or update on public.vacancies
for each row execute function public.log_vacancy_activity();

create function public.log_document_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.activity_logs (actor_id, action, record_type, record_id, details)
    values (
      (select auth.uid()),
      'document_uploaded',
      'candidate_document',
      new.id,
      jsonb_build_object(
        'candidate_id', new.candidate_id,
        'category', new.category,
        'verification_status', new.verification_status
      )
    );
  elsif old.verification_status is distinct from new.verification_status then
    insert into public.activity_logs (actor_id, action, record_type, record_id, details)
    values (
      (select auth.uid()),
      'document_verification_updated',
      'candidate_document',
      new.id,
      jsonb_build_object(
        'candidate_id', new.candidate_id,
        'category', new.category,
        'verification_status', new.verification_status
      )
    );
  end if;
  return new;
end;
$$;

create trigger candidate_documents_log_activity
after insert or update on public.candidate_documents
for each row execute function public.log_document_activity();

create function public.log_application_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.application_status_history (
    application_id, actor_id, previous_status, new_status, remarks
  ) values (new.id, (select auth.uid()), null, new.status, null);
  insert into public.activity_logs (actor_id, action, record_type, record_id, details)
  values (
    (select auth.uid()),
    'application_created',
    'application',
    new.id,
    jsonb_build_object('candidate_id', new.candidate_id, 'vacancy_id', new.vacancy_id)
  );
  return new;
end;
$$;

create trigger applications_log_created
after insert on public.applications
for each row execute function public.log_application_created();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'candidate-private',
  'candidate-private',
  false,
  20971520,
  array[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'image/jpeg',
    'image/png',
    'image/webp'
  ]
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

alter table public.profiles enable row level security;
alter table public.candidates enable row level security;
alter table public.vacancies enable row level security;
alter table public.applications enable row level security;
alter table public.candidate_cvs enable row level security;
alter table public.candidate_documents enable row level security;
alter table public.candidate_photos enable row level security;
alter table public.application_status_history enable row level security;
alter table public.notifications enable row level security;
alter table public.activity_logs enable row level security;

create policy "Profiles are visible to their owner and staff"
on public.profiles for select to authenticated
using (id = (select auth.uid()) or (select public.has_staff_access()));

create policy "Candidates and staff can view candidate records"
on public.candidates for select to authenticated
using (profile_id = (select auth.uid()) or (select public.has_staff_access()));
create policy "Recruitment staff can update candidate records"
on public.candidates for update to authenticated
using ((select public.can_manage_recruitment()))
with check ((select public.can_manage_recruitment()));
create policy "Staff can create candidate records"
on public.candidates for insert to authenticated
with check ((select public.can_manage_recruitment()));
create policy "Staff can delete candidate records"
on public.candidates for delete to authenticated
using ((select public.can_manage_admin()));

create policy "Open vacancies are public and staff can view all"
on public.vacancies for select to anon, authenticated
using (
  (status = 'Open' and (application_deadline is null or application_deadline >= current_date))
  and (application_start is null or application_start <= current_date)
  or (select public.has_staff_access())
);
create policy "Staff can create vacancies"
on public.vacancies for insert to authenticated
with check ((select public.can_manage_recruitment()));
create policy "Staff can update vacancies"
on public.vacancies for update to authenticated
using ((select public.can_manage_recruitment()))
with check ((select public.can_manage_recruitment()));
create policy "Staff can delete vacancies"
on public.vacancies for delete to authenticated
using ((select public.can_manage_admin()));

create policy "Staff can view applications"
on public.applications for select to authenticated
using ((select public.has_staff_access()));
create policy "Candidates can apply to open vacancies"
on public.applications for insert to authenticated
with check (
  exists (
    select 1 from public.candidates
    where candidates.id = applications.candidate_id
      and candidates.profile_id = (select auth.uid())
  )
  and exists (
    select 1 from public.vacancies
    where vacancies.id = applications.vacancy_id
      and vacancies.status = 'Open'
      and (vacancies.application_start is null or vacancies.application_start <= current_date)
      and (vacancies.application_deadline is null or vacancies.application_deadline >= current_date)
  )
  and status = 'New Application'
  and internal_remarks is null
  and assigned_to is null
);
create policy "Staff can update applications"
on public.applications for update to authenticated
using ((select public.can_manage_recruitment()))
with check ((select public.can_manage_recruitment()));
create policy "Staff can delete applications"
on public.applications for delete to authenticated
using ((select public.can_manage_admin()));

create policy "CV metadata visible to owner and staff"
on public.candidate_cvs for select to authenticated
using (
  ((select public.can_manage_recruitment()) or (select public.can_manage_documents()))
  or exists (select 1 from public.candidates where id = candidate_cvs.candidate_id and profile_id = (select auth.uid()))
);
create policy "Candidates can add their own CV metadata"
on public.candidate_cvs for insert to authenticated
with check (
  exists (select 1 from public.candidates where id = candidate_cvs.candidate_id and profile_id = (select auth.uid()))
  and storage_path like (select auth.uid())::text || '/%'
);
create policy "Staff can manage CV metadata"
on public.candidate_cvs for all to authenticated
using ((select public.can_manage_recruitment()) or (select public.can_manage_documents()))
with check ((select public.can_manage_recruitment()) or (select public.can_manage_documents()));

create policy "Documents visible to owner and staff"
on public.candidate_documents for select to authenticated
using (
  (select public.can_manage_documents())
  or exists (select 1 from public.candidates where id = candidate_documents.candidate_id and profile_id = (select auth.uid()))
);
create policy "Candidates can add own document metadata"
on public.candidate_documents for insert to authenticated
with check (
  exists (select 1 from public.candidates where id = candidate_documents.candidate_id and profile_id = (select auth.uid()))
  and verification_status = 'Pending'
  and verified_by is null
  and verified_at is null
  and storage_path like (select auth.uid())::text || '/%'
);
create policy "Staff can manage candidate documents"
on public.candidate_documents for all to authenticated
using ((select public.can_manage_documents()))
with check ((select public.can_manage_documents()));

create policy "Photos visible to owner and staff"
on public.candidate_photos for select to authenticated
using (
  (select public.can_manage_documents())
  or exists (select 1 from public.candidates where id = candidate_photos.candidate_id and profile_id = (select auth.uid()))
);
create policy "Candidates can add own photo metadata"
on public.candidate_photos for insert to authenticated
with check (
  exists (select 1 from public.candidates where id = candidate_photos.candidate_id and profile_id = (select auth.uid()))
  and storage_path like (select auth.uid())::text || '/%'
);
create policy "Staff can manage candidate photos"
on public.candidate_photos for all to authenticated
using ((select public.can_manage_documents()))
with check ((select public.can_manage_documents()));

create policy "Application history visible to staff"
on public.application_status_history for select to authenticated
using ((select public.has_staff_access()));

create policy "Notifications visible to recipient or staff"
on public.notifications for select to authenticated
using (profile_id = (select auth.uid()) or (select public.has_staff_access()));

create policy "Activity logs visible to staff"
on public.activity_logs for select to authenticated
using ((select public.has_staff_access()));

create policy "Candidate owners and authorized staff can read private files"
on storage.objects for select to authenticated
using (
  bucket_id = 'candidate-private'
  and (
    exists (
      select 1
      from public.candidate_cvs
      join public.candidates on candidates.id = candidate_cvs.candidate_id
      where candidate_cvs.storage_path = storage.objects.name
        and (
          (select public.can_manage_recruitment())
          or (select public.can_manage_documents())
          or candidates.profile_id = (select auth.uid())
        )
    )
    or exists (
      select 1
      from public.candidate_documents
      join public.candidates on candidates.id = candidate_documents.candidate_id
      where candidate_documents.storage_path = storage.objects.name
        and (
          (select public.can_manage_documents())
          or candidates.profile_id = (select auth.uid())
        )
    )
    or exists (
      select 1
      from public.candidate_photos
      join public.candidates on candidates.id = candidate_photos.candidate_id
      where candidate_photos.storage_path = storage.objects.name
        and (
          (select public.can_manage_documents())
          or candidates.profile_id = (select auth.uid())
        )
    )
  )
);

create policy "Owners and authorized staff can upload private files"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'candidate-private'
  and split_part(name, '/', 3) <> ''
  and (
    (
      split_part(name, '/', 2) = 'cv'
      and (
        (select public.can_manage_recruitment())
        or (select public.can_manage_documents())
        or split_part(name, '/', 1) = (select auth.uid())::text
      )
    )
    or (
      split_part(name, '/', 2) in ('documents', 'photos')
      and (
        (select public.can_manage_documents())
        or split_part(name, '/', 1) = (select auth.uid())::text
      )
    )
  )
);

create policy "Authorized staff can delete private files"
on storage.objects for delete to authenticated
using (
  bucket_id = 'candidate-private'
  and (
    (
      split_part(name, '/', 2) = 'cv'
      and (
        (select public.can_manage_recruitment())
        or (select public.can_manage_documents())
      )
    )
    or (
      split_part(name, '/', 2) in ('documents', 'photos')
      and (select public.can_manage_documents())
    )
  )
);
