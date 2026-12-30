-- A selfie taken with the camera in My profile, which staff verify like a
-- document.

alter table public.candidate_documents add column if not exists live_capture boolean not null default false;
alter table public.candidate_documents drop constraint if exists candidate_documents_category_check;
alter table public.candidate_documents add constraint candidate_documents_category_check
  check (category in ('Passport', 'CDC', 'INDoS', 'Certificate of Competency', 'STCW Certificate', 'Medical Certificate',
    'Aadhaar Card', 'PAN Card', 'Voter ID', 'Educational Certificate', 'Experience Certificate', 'Address Proof', 'Other', 'Live Selfie'));
