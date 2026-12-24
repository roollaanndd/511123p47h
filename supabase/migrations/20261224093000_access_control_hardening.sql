-- 20261224093000_access_control_hardening.sql
-- SEC-02 / SEC-10: samakan aturan basis data dengan gateway.
--
-- BELUM DITERAPKAN. Aman dijalankan ulang (idempoten). Jalankan SETELAH
-- data-gateway versi yang memuat _shared/actionAccess.ts ter-deploy, atau
-- sebelumnya; urutannya tidak saling bergantung.
--
-- Isi:
--   1. is_admin() tanpa INSURANCE_ADMIN (peran itu hanya memakai /insurerapp,
--      yang tidak memakai sesi Supabase). is_staff() ikut menyempit.
--   2. Kebijakan RLS yang menyebut INSURANCE_ADMIN langsung (dokumen dan
--      pengajuan B2B) dan sp_b2b_is_admin(): peran itu dikeluarkan.
--   3. DELETE dan TRUNCATE dicabut dari anon/authenticated di tabel sensitif.
--      Penghapusan sah berjalan lewat gateway (service_role).
--   4. sp_page_views: hanya staf yang membaca, dan token di jalur halaman
--      disamarkan untuk kiriman bundle lama. Baris lama disamarkan migrasi
--      terpisah 20261224170000 supaya kunci di sini tidak ditahan lama.
--
-- Kebijakan RLS (termasuk storage.objects) butuh kunci eksklusif sebentar.
-- lock_timeout membuat migrasi gagal cepat bila tabelnya sedang sibuk, bukan
-- mengantre dan menahan semua permintaan. Bila gagal: ulangi, tidak ada sisa.
--
-- Efek langkah 1 untuk INSURANCE_ADMIN (dari repo; tidak ada peran lain yang
-- berubah). Mereka kehilangan akses REST langsung ke:
--   baca + tulis : sp_claims, sp_ojk_rate_sets, sp_promo_codes, sp_agent_tiers,
--                  sp_review_tokens, sp_documents, bucket media, website-assets,
--                  insurer-logos, policy-documents, agent-profiles, b2b-documents
--   hapus        : sp_users
--   baca         : sp_agent_agreements, sp_audit_log, sp_referral_rewards,
--                  sp_user_sessions (milik orang lain), sp_contact_leads,
--                  sp_pathy_messages, sp_pathy_errors, analisis foto klaim,
--                  sp_admin_notifications (lewat is_staff), bucket agent-docs
--   fungsi       : force_delete(); pengecualian di trigger penjaga sp_users
--   Data miliknya sendiri (id = auth.uid()) tetap bisa dibaca.
--
-- ROLLBACK
--   1. CREATE OR REPLACE FUNCTION public.is_admin() dengan 'INSURANCE_ADMIN' di
--      daftar peran (definisi lama: 20260704_security_hardening_phase1.sql);
--      sama untuk sp_b2b_is_admin() (20261111140000_...).
--   2. Definisi lama tiap kebijakan dicetak sebagai NOTICE saat migrasi jalan;
--      kembalikan dengan ALTER POLICY ... USING (...) WITH CHECK (...).
--   3. GRANT DELETE ON <tabel> TO authenticated;
--   4. DROP TRIGGER trg_sp_page_views_redact ON public.sp_page_views;
--      DROP FUNCTION public.sp_redact_page_view();
--      DROP POLICY sp_page_views_staff_select ON public.sp_page_views;
--      CREATE POLICY ... FOR SELECT TO authenticated USING (true);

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

DO $$
BEGIN
  IF to_regprocedure('public.sp_b2b_is_admin()') IS NOT NULL THEN
    EXECUTE $sql$
      CREATE OR REPLACE FUNCTION public.sp_b2b_is_admin() RETURNS boolean
      LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $fn$
        SELECT EXISTS (
          SELECT 1 FROM public.sp_users u
          WHERE u.id = auth.uid()
            AND u.role IN ('MASTER_ADMIN', 'ADMIN', 'FINANCE', 'FINANCE_MANAGER',
                           'FINANCE_DIRECTOR', 'OPERATOR')
        )
      $fn$
    $sql$;
  END IF;
END $$;

-- ── 2. Kebijakan yang menyebut INSURANCE_ADMIN langsung ─────────────────────
-- Dibaca dari pg_policies, bukan dari repo, karena sebagian kebijakan produksi
-- dibuat di luar migrasi. Hanya daftar izin (`= ANY (ARRAY[...])`) yang diubah.
-- Bentuk lain dibiarkan dan dilaporkan sebagai WARNING untuk diperiksa manual.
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
      RAISE WARNING 'Periksa manual: %.% kebijakan "%" masih menyebut INSURANCE_ADMIN. USING: % CHECK: %',
        p.schemaname, p.tablename, p.policyname, p.qual, p.with_check;
      CONTINUE;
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

-- ── 3. Tidak ada penghapusan langsung dari klien ────────────────────────────
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'sp_users', 'sp_claims', 'sp_documents', 'sp_agent_wallets',
    'sp_withdrawals', 'sp_wallet_transactions'
  ] LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('REVOKE DELETE, TRUNCATE ON TABLE public.%I FROM PUBLIC, anon, authenticated', t);
    ELSE
      RAISE WARNING 'Tabel public.% tidak ada, dilewati', t;
    END IF;
  END LOOP;
END $$;

-- ── 4. sp_page_views ────────────────────────────────────────────────────────
-- Aturan penyamaran sama dengan redactPath() di services/analytics.ts.
CREATE OR REPLACE FUNCTION public.sp_redact_page_view()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE p text := split_part(split_part(NEW.page, '?', 1), '#', 1);
BEGIN
  p := regexp_replace(p, '^/(sppa|polis|review|q|payment)/(?!(?:success|failed)/?$)[^/]+', '/\1/:token', 'i');
  p := regexp_replace(p, '/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}(?=/|$)', '/:token', 'gi');
  -- Segmen 20 karakter ke atas adalah token, kecuali slug artikel (kata-kata-kecil).
  p := regexp_replace(p, '/(?![a-z0-9]+(?:-[a-z0-9]+)+(?:/|$))[A-Za-z0-9_-]{20,}(?=/|$)', '/:token', 'g');
  NEW.page := left(p, 300);
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_sp_page_views_redact ON public.sp_page_views;
CREATE TRIGGER trg_sp_page_views_redact
  BEFORE INSERT OR UPDATE OF page ON public.sp_page_views
  FOR EACH ROW EXECUTE FUNCTION public.sp_redact_page_view();

ALTER TABLE public.sp_page_views ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE p record;
BEGIN
  -- Nama kebijakan produksi tidak tercatat di repo, jadi semua dibuang lalu
  -- dibuat ulang dengan dua kebijakan yang diketahui.
  FOR p IN SELECT policyname, cmd, roles, qual, with_check FROM pg_policies
           WHERE schemaname = 'public' AND tablename = 'sp_page_views' LOOP
    RAISE NOTICE 'sp_page_views sebelum: "%" % TO % USING (%) WITH CHECK (%)',
      p.policyname, p.cmd, p.roles, p.qual, p.with_check;
    EXECUTE format('DROP POLICY %I ON public.sp_page_views', p.policyname);
  END LOOP;
END $$;

CREATE POLICY sp_page_views_insert ON public.sp_page_views
  FOR INSERT TO anon, authenticated
  WITH CHECK (true);

CREATE POLICY sp_page_views_staff_select ON public.sp_page_views
  FOR SELECT TO authenticated
  USING (public.is_admin() OR EXISTS (
    SELECT 1 FROM public.sp_users u WHERE u.id = auth.uid() AND u.role = 'OPERATOR'
  ));

REVOKE ALL ON public.sp_page_views FROM PUBLIC, anon, authenticated;
GRANT INSERT ON public.sp_page_views TO anon, authenticated;
GRANT SELECT ON public.sp_page_views TO authenticated;

RESET lock_timeout;
