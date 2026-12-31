-- Who a vacancy is open to. 'VLC' means both GP Rating and Open CDC.
alter table public.vacancies add column if not exists open_to text
  check (open_to in ('GP Rating', 'Open CDC', 'VLC'));
