-- v2.105.0 — sidik berkas persis (SHA-256, 64 bit pertama) untuk foto survei.
-- Dipakai verify-survey-photos untuk menangkap foto yang persis sama di order
-- lain walau hash visual gagal. Tidak ada kolom atau tabel baru: hanya nilai
-- source_type baru 'SURVEY_SHA'. Baris ini tidak pernah dibandingkan dengan
-- hash visual (fungsi menyaringnya).
--
-- Batal (undo):
--   delete from public.sp_photo_hashes where source_type = 'SURVEY_SHA';
--   alter table public.sp_photo_hashes drop constraint sp_photo_hashes_source_type_check;
--   alter table public.sp_photo_hashes add constraint sp_photo_hashes_source_type_check
--     check (source_type in ('CLAIM', 'SURVEY'));

alter table public.sp_photo_hashes drop constraint if exists sp_photo_hashes_source_type_check;
alter table public.sp_photo_hashes add constraint sp_photo_hashes_source_type_check
  check (source_type in ('CLAIM', 'SURVEY', 'SURVEY_SHA'));
