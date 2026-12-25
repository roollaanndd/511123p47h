-- v2.90.0 — order B2B menunjuk ke daftar asuransi.
--
-- sp_b2b_batches.insurer_id diisi server dengan id dari sp_insurers (penugasan
-- asuransi oleh Admin, polis induk, Portal Asuransi), tetapi foreign key-nya
-- masih ke sp_users sejak tabelnya dibuat, sehingga penugasannya selalu gagal.
-- Belum ada order yang ditugaskan, jadi tidak ada data yang berubah.
ALTER TABLE public.sp_b2b_batches
  DROP CONSTRAINT IF EXISTS sp_b2b_batches_insurer_id_fkey;
ALTER TABLE public.sp_b2b_batches
  ADD CONSTRAINT sp_b2b_batches_insurer_id_fkey
  FOREIGN KEY (insurer_id) REFERENCES public.sp_insurers(id) ON DELETE SET NULL;

NOTIFY pgrst, 'reload schema';
