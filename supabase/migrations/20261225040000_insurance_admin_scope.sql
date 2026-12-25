-- 20261225040000_insurance_admin_scope.sql
-- Akun Admin Perusahaan Asuransi (INSURANCE_ADMIN) bukan staf SurePath.
--
-- Temuan 25 Des 2026: peran itu ikut dihitung admin oleh is_admin(), jadi
-- sesinya bisa membaca langsung profil mitra (sp_users: nama, telepon, NIK,
-- pin_hash), perjanjian mitra (nama dan NIK), nasabah, dan komisi. Aturan
-- pemilik: asuransi hanya menerima kode agen. Keputusan pemilik 25 Des 2026:
-- aksesnya dibatasi, akunnya tetap hidup.
--
-- Peran itu bekerja di /insurerapp dengan token asuransi yang diperiksa per
-- insurer_id di data-gateway (service_role), jadi order dan klaimnya tidak
-- memakai aturan di bawah ini dan tetap berjalan.
--
-- Isi sama dengan langkah 1 dan 2 di 20261224093000_access_control_hardening.sql
-- (PR #585). Keduanya idempoten: yang dijalankan belakangan tidak mengubah apa pun.
--   1. is_admin() tanpa INSURANCE_ADMIN. is_staff(), can_access_order_documents(),
--      force_delete() dan trigger penjaga sp_users ikut menyempit karena
--      memanggil is_admin(). Peran lain tidak berubah.
--   2. Kebijakan RLS yang menyebut INSURANCE_ADMIN langsung: peran itu dikeluarkan.
--
-- ROLLBACK
--   1. CREATE OR REPLACE FUNCTION public.is_admin() dengan 'INSURANCE_ADMIN' di
--      daftar peran (definisi lama: 20260704_security_hardening_phase1.sql).
--   2. ALTER POLICY ... USING (...) WITH CHECK (...) dengan 'INSURANCE_ADMIN'
--      dikembalikan. Kebijakan yang diubah: sp_agent_agreements.agent_or_admin_select,
--      sp_b2b_documents.b2b_doc_admin_all, sp_b2b_quotes.b2b_quote_admin_all,
--      sp_b2b_submissions.b2b_sub_admin_all, sp_endorsements.admin_all_endorsements,
--      sp_life_applications.life_app_admin_all, sp_renewals.admin_all_renewals,
--      storage.objects.b2b_storage_select. Definisi lama juga dicetak sebagai NOTICE.

SET lock_timeout = '5s';

-- ── 1. is_admin() ───────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.sp_users
    WHERE id = auth.uid()
      AND role IN ('MASTER_ADMIN','ADMIN','FINANCE','FINANCE_MANAGER','FINANCE_DIRECTOR')
  );
$function$;

COMMENT ON FUNCTION public.is_admin() IS
  'Staf SurePath (tanpa OPERATOR). INSURANCE_ADMIN sengaja tidak termasuk: peran itu hanya memakai /insurerapp.';

-- ── 2. Kebijakan yang menyebut INSURANCE_ADMIN langsung ─────────────────────
-- Dibaca dari pg_policies, bukan dari repo, karena sebagian kebijakan produksi
-- dibuat di luar migrasi. Hanya daftar izin (`= ANY (ARRAY[...])`) yang diubah.
DO $$
DECLARE
  p record;
  new_using text;
  new_check text;
  strip CONSTANT text := ',\s*''INSURANCE_ADMIN''(::(text|character varying))?|''INSURANCE_ADMIN''(::(text|character varying))?\s*,\s*';
BEGIN
  FOR p IN
    SELECT schemaname, tablename, policyname, qual, with_check
    FROM pg_policies
    -- Basis data ini juga dipakai aplikasi lain: hanya tabel sp_* dan storage.objects.
    WHERE ((schemaname = 'public' AND starts_with(tablename, 'sp_'))
           OR (schemaname = 'storage' AND tablename = 'objects'))
      AND (coalesce(qual, '') LIKE '%INSURANCE_ADMIN%'
           OR coalesce(with_check, '') LIKE '%INSURANCE_ADMIN%')
  LOOP
    new_using := regexp_replace(p.qual, strip, '', 'g');
    new_check := regexp_replace(p.with_check, strip, '', 'g');

    IF concat(p.qual, p.with_check) LIKE '%<> ALL%'
       OR concat(new_using, new_check) LIKE '%INSURANCE_ADMIN%' THEN
      RAISE EXCEPTION 'Periksa manual: %.% kebijakan "%" masih menyebut INSURANCE_ADMIN. USING: % CHECK: %',
        p.schemaname, p.tablename, p.policyname, p.qual, p.with_check;
    END IF;

    RAISE NOTICE 'Sebelum: %.% "%" USING (%) WITH CHECK (%)',
      p.schemaname, p.tablename, p.policyname, p.qual, p.with_check;
    IF new_using IS NOT NULL THEN
      EXECUTE format('ALTER POLICY %I ON %I.%I USING (%s)', p.policyname, p.schemaname, p.tablename, new_using);
    END IF;
    IF new_check IS NOT NULL THEN
      EXECUTE format('ALTER POLICY %I ON %I.%I WITH CHECK (%s)', p.policyname, p.schemaname, p.tablename, new_check);
    END IF;
  END LOOP;
END $$;

RESET lock_timeout;
