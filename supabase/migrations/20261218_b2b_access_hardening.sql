-- v2.30.1 — Audit B2B 2026-12-13: tutup akses lintas klien di data B2B.
--
-- 1. storage `b2b_storage_upload` membolehkan SIAPA PUN yang login (agen,
--    nasabah, mitra) menulis ke folder klien B2B mana pun di bucket
--    b2b-documents. `b2b_docs_owner_insert` sudah menutup unggahan pemilik,
--    jadi kebijakan longgar ini dihapus.
-- 2. Staf perusahaan asuransi (INSURANCE_ADMIN yang ditautkan ke satu insurer
--    lewat app_metadata.insurer_id, v2.18.6) lolos semua kebijakan "admin" B2B:
--    membaca/mengubah semua pengajuan, penawaran dan dokumen semua klien.
--    Kebijakan admin kini mensyaratkan akun TIDAK ditautkan ke insurer.
--    Staf SurePath tidak berubah. Gateway memakai pemeriksaan yang sama
--    (supabase/functions/_shared/b2bAccess.ts).
-- 3. Baris sp_b2b_documents yang ditulis klien wajib menunjuk berkas di
--    folder `<uid>/<submission_id>/`, supaya jalur milik klien lain tidak bisa
--    ditempel ke pengajuan sendiri lalu ditandatangani server untuk insurer.
-- 4. Berkas sumber impor massal (`<uid>/bulk-source/...`) adalah bukti audit:
--    pemilik tidak lagi bisa menimpa atau menghapusnya setelah diunggah.
--
-- Klaim JWT app_metadata baru terbaca setelah token diperbarui (maks. 1 jam);
-- gateway sudah memeriksa getUser() segar di setiap panggilan.

CREATE OR REPLACE FUNCTION public.jwt_insurer_linked()
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT COALESCE(NULLIF(btrim(auth.jwt() -> 'app_metadata' ->> 'insurer_id'), ''), '') <> '';
$$;

COMMENT ON FUNCTION public.jwt_insurer_linked() IS
  'True bila sesi milik staf perusahaan asuransi yang ditautkan (app_metadata.insurer_id). Dipakai kebijakan B2B agar mereka tidak membaca data lintas klien.';

-- ── 1 & 4: storage.objects, bucket b2b-documents ─────────────────────────────
DROP POLICY IF EXISTS b2b_storage_upload ON storage.objects;

DROP POLICY IF EXISTS b2b_storage_select ON storage.objects;
CREATE POLICY b2b_storage_select ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'b2b-documents'
    AND (
      (storage.foldername(name))[1] = (auth.uid())::text
      OR (
        EXISTS (SELECT 1 FROM public.sp_users u
                 WHERE u.id = auth.uid()
                   AND u.role = ANY (ARRAY['MASTER_ADMIN','ADMIN','INSURANCE_ADMIN']))
        AND NOT public.jwt_insurer_linked()
      )
    )
  );

DROP POLICY IF EXISTS b2b_docs_owner_select ON storage.objects;
CREATE POLICY b2b_docs_owner_select ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'b2b-documents'
    AND (
      (storage.foldername(name))[1] = (auth.uid())::text
      OR (public.is_admin() AND NOT public.jwt_insurer_linked())
    )
  );

DROP POLICY IF EXISTS b2b_docs_owner_update ON storage.objects;
CREATE POLICY b2b_docs_owner_update ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'b2b-documents'
    AND (
      ((storage.foldername(name))[1] = (auth.uid())::text
        AND COALESCE((storage.foldername(name))[2], '') <> 'bulk-source')
      OR (public.is_admin() AND NOT public.jwt_insurer_linked())
    )
  )
  WITH CHECK (
    bucket_id = 'b2b-documents'
    AND (
      ((storage.foldername(name))[1] = (auth.uid())::text
        AND COALESCE((storage.foldername(name))[2], '') <> 'bulk-source')
      OR (public.is_admin() AND NOT public.jwt_insurer_linked())
    )
  );

DROP POLICY IF EXISTS b2b_storage_delete ON storage.objects;
CREATE POLICY b2b_storage_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'b2b-documents'
    AND (storage.foldername(name))[1] = (auth.uid())::text
    AND COALESCE((storage.foldername(name))[2], '') <> 'bulk-source'
  );

DROP POLICY IF EXISTS b2b_docs_admin_delete ON storage.objects;
CREATE POLICY b2b_docs_admin_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'b2b-documents' AND public.is_admin() AND NOT public.jwt_insurer_linked());

-- ── 2: kebijakan admin di tabel B2B ─────────────────────────────────────────
DROP POLICY IF EXISTS b2b_sub_admin_all ON public.sp_b2b_submissions;
CREATE POLICY b2b_sub_admin_all ON public.sp_b2b_submissions
  FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.sp_users u
             WHERE u.id = (SELECT auth.uid())
               AND u.role = ANY (ARRAY['MASTER_ADMIN','ADMIN','INSURANCE_ADMIN']))
    AND NOT public.jwt_insurer_linked()
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.sp_users u
             WHERE u.id = (SELECT auth.uid())
               AND u.role = ANY (ARRAY['MASTER_ADMIN','ADMIN','INSURANCE_ADMIN']))
    AND NOT public.jwt_insurer_linked()
  );

DROP POLICY IF EXISTS b2b_quote_admin_all ON public.sp_b2b_quotes;
CREATE POLICY b2b_quote_admin_all ON public.sp_b2b_quotes
  FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.sp_users u
             WHERE u.id = (SELECT auth.uid())
               AND u.role = ANY (ARRAY['MASTER_ADMIN','ADMIN','INSURANCE_ADMIN']))
    AND NOT public.jwt_insurer_linked()
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.sp_users u
             WHERE u.id = (SELECT auth.uid())
               AND u.role = ANY (ARRAY['MASTER_ADMIN','ADMIN','INSURANCE_ADMIN']))
    AND NOT public.jwt_insurer_linked()
  );

DROP POLICY IF EXISTS b2b_doc_admin_all ON public.sp_b2b_documents;
CREATE POLICY b2b_doc_admin_all ON public.sp_b2b_documents
  FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.sp_users u
             WHERE u.id = (SELECT auth.uid())
               AND u.role = ANY (ARRAY['MASTER_ADMIN','ADMIN','INSURANCE_ADMIN']))
    AND NOT public.jwt_insurer_linked()
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.sp_users u
             WHERE u.id = (SELECT auth.uid())
               AND u.role = ANY (ARRAY['MASTER_ADMIN','ADMIN','INSURANCE_ADMIN']))
    AND NOT public.jwt_insurer_linked()
  );

DROP POLICY IF EXISTS sp_b2b_documents_admin_all ON public.sp_b2b_documents;
CREATE POLICY sp_b2b_documents_admin_all ON public.sp_b2b_documents
  FOR ALL TO authenticated
  USING (public.is_admin() AND NOT public.jwt_insurer_linked())
  WITH CHECK (public.is_admin() AND NOT public.jwt_insurer_linked());

-- ── 3: baris dokumen klien wajib menunjuk foldernya sendiri ─────────────────
DROP POLICY IF EXISTS b2b_doc_client_ins ON public.sp_b2b_documents;
CREATE POLICY b2b_doc_client_ins ON public.sp_b2b_documents
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.sp_b2b_submissions s
             WHERE s.id = sp_b2b_documents.submission_id
               AND s.client_id = (SELECT auth.uid()))
    AND file_path LIKE ((SELECT auth.uid())::text || '/' || submission_id::text || '/%')
    AND position('..' IN file_path) = 0
  );
