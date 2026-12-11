create or replace function public.update_my_candidate_profile(
  p_full_name text,
  p_father_name text,
  p_mother_name text,
  p_date_of_birth date,
  p_gender text,
  p_mobile text,
  p_alternate_mobile text,
  p_address text,
  p_city text,
  p_state text,
  p_pin_code text,
  p_qualification text,
  p_experience_months integer,
  p_skills text[],
  p_category text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
  cleaned_skills text[];
begin
  if current_user_id is null or not exists (
    select 1
    from public.profiles
    where id = current_user_id
      and role = 'candidate'
      and is_active
  ) then
    raise exception 'Active candidate access is required';
  end if;

  if nullif(btrim(coalesce(p_full_name, '')), '') is null
    or nullif(btrim(coalesce(p_mobile, '')), '') is null then
    raise exception 'Full name and mobile number are required';
  end if;

  if p_experience_months is not null and p_experience_months < 0 then
    raise exception 'Experience months must be zero or greater';
  end if;

  if p_date_of_birth is not null and p_date_of_birth > current_date then
    raise exception 'Date of birth cannot be in the future';
  end if;

  select coalesce(array_agg(distinct btrim(skill)), array[]::text[])
  into cleaned_skills
  from unnest(coalesce(p_skills, array[]::text[])) as skills(skill)
  where btrim(skill) <> '';

  update public.candidates
  set full_name = btrim(p_full_name),
      father_name = nullif(btrim(p_father_name), ''),
      mother_name = nullif(btrim(p_mother_name), ''),
      date_of_birth = p_date_of_birth,
      gender = nullif(btrim(p_gender), ''),
      mobile = btrim(p_mobile),
      alternate_mobile = nullif(btrim(p_alternate_mobile), ''),
      address = nullif(btrim(p_address), ''),
      city = nullif(btrim(p_city), ''),
      state = nullif(btrim(p_state), ''),
      pin_code = nullif(btrim(p_pin_code), ''),
      qualification = nullif(btrim(p_qualification), ''),
      experience_months = p_experience_months,
      skills = cleaned_skills,
      category = nullif(btrim(p_category), '')
  where profile_id = current_user_id;

  if not found then
    raise exception 'Candidate profile could not be found';
  end if;

  update public.profiles
  set full_name = btrim(p_full_name)
  where id = current_user_id;
end;
$$;

revoke all on function public.update_my_candidate_profile(
  text, text, text, date, text, text, text, text, text, text, text, text,
  integer, text[], text
) from public;
grant execute on function public.update_my_candidate_profile(
  text, text, text, date, text, text, text, text, text, text, text, text,
  integer, text[], text
) to authenticated;

create or replace function public.get_my_applications()
returns table (
  application_id uuid,
  vacancy_code text,
  job_title text,
  department text,
  employer_name text,
  location text,
  status text,
  applied_at timestamptz,
  updated_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    applications.id,
    vacancies.vacancy_code,
    vacancies.job_title,
    vacancies.department,
    vacancies.employer_name,
    vacancies.location,
    applications.status,
    applications.applied_at,
    applications.updated_at
  from public.applications
  join public.candidates on candidates.id = applications.candidate_id
  join public.vacancies on vacancies.id = applications.vacancy_id
  where candidates.profile_id = (select auth.uid())
    and exists (
      select 1
      from public.profiles
      where id = (select auth.uid())
        and role = 'candidate'
        and is_active
    )
  order by applications.applied_at desc;
$$;

revoke all on function public.get_my_applications() from public;
grant execute on function public.get_my_applications() to authenticated;
