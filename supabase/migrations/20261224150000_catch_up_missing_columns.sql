-- 20261224150000_catch_up_missing_columns.sql
-- Mengejar kolom dan tabel yang sudah dipakai kode tetapi belum ada di produksi.
--
-- BELUM DITERAPKAN. Hanya menambah dan aman dijalankan ulang (idempoten).
-- Jalankan SEBELUM men-deploy data-gateway versi ini. Setelah diterapkan:
-- perbarui supabase/schema/production-columns.json dan kosongkan izinnya di
-- pending-columns.json (cara: docs/DATABASE_STATE.md, "Snapshot kolom produksi").
--
-- Berkas asal tidak perlu dijalankan lagi untuk objek di bawah ini.
--
--  Bagian                          Fitur yang selama ini selalu gagal
--  1. sp_policy_orders.promo_code  Order dengan kode promo ditolak saat disimpan.
--     (tidak pernah ada migrasinya)
--  2. sp_b2b_batch_items           SEMUA impor massal dan order unit B2B gagal
--     (20261113120000)             disimpan. `commercial_body` baru: dasar tarif
--                                  bak/niaga, dibaca lagi saat asuransi ditugaskan.
--  3. sp_b2b_batches               Batalkan batch (klien dan admin) dan sapu batch
--     (20261124120000)             lama yang tidak dibayar.
--  4. sp_b2b_plans.pros/cons       Admin menyimpan paket B2B. Isi contoh dari
--     (20261114120000)             berkas asal sengaja TIDAK diisikan: teksnya
--                                  menjanjikan layanan yang belum tentu ada.
--  5. sp_wacrm_webhook_events      Pesan WhatsApp masuk dari CRM: setiap kiriman
--     (20261201)                   ditolak, admin tidak mendapat notifikasi.
--                                  sp_wacrm_contact_links tidak dibuat: tidak ada
--                                  kode yang memakainya.
--  6. sp_audit_log                 Kejadian keamanan (rute jebakan) dan jejak batch.
--     a. CHECK pada `action` hanya mengenal 4 nilai, jadi nama kejadian lain
--        (DECOY_ACCESS, ROLE_CHANGE dari 20260803) ditolak.
--     b. Fungsi trigger dari 20260714 dan 20261118 menulis ke record_id,
--        old_values, new_values yang tidak ada. Trigger seperti itu membatalkan
--        setiap UPDATE/DELETE di tabelnya. Hanya nama kolom pada INSERT yang
--        diganti, dan hanya bila fungsinya memang ada.
--
-- ROLLBACK (urutan bebas; kode lama tidak membaca objek baru ini)
--  1. ALTER TABLE public.sp_policy_orders DROP COLUMN promo_code;
--  2. ALTER TABLE public.sp_b2b_batch_items DROP COLUMN addons, DROP COLUMN addon_premium,
--       DROP COLUMN plan_id, DROP COLUMN plan_loading, DROP COLUMN commercial_body;
--  3. ALTER TABLE public.sp_b2b_batches DROP COLUMN cancelled_at, DROP COLUMN cancelled_by, DROP COLUMN cancel_reason;
--     DROP INDEX public.idx_sp_b2b_batches_stale, public.idx_sp_b2b_batch_items_coverage_end;
--  4. ALTER TABLE public.sp_b2b_plans DROP COLUMN pros, DROP COLUMN cons;
--  5. DROP TABLE public.sp_wacrm_webhook_events;
--  6. ALTER TABLE public.sp_audit_log DROP CONSTRAINT sp_audit_log_action_named; lalu pasang lagi
--     definisi lama yang dicetak sebagai NOTICE, dengan NOT VALID.
--  DROP COLUMN membuang isinya: ekspor dulu bila sudah terisi.

-- ── 1. Kode promo di order ──────────────────────────────────────────────────
ALTER TABLE public.sp_policy_orders ADD COLUMN IF NOT EXISTS promo_code text;
COMMENT ON COLUMN public.sp_policy_orders.promo_code IS
  'Kode promo yang dipakai order ini. Ditulis server setelah kuotanya diklaim (claim_promo_code).';

-- ── 2. Perluasan dan paket per unit B2B ─────────────────────────────────────
ALTER TABLE public.sp_b2b_batch_items
  ADD COLUMN IF NOT EXISTS addons          jsonb          NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS addon_premium   numeric(15, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS plan_id         uuid REFERENCES public.sp_b2b_plans(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS plan_loading    numeric(15, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS commercial_body boolean        NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS sp_b2b_batch_items_plan_id_idx ON public.sp_b2b_batch_items (plan_id);

COMMENT ON COLUMN public.sp_b2b_batch_items.addons IS
  'Pilihan perluasan per unit: {flood, earthquake, srcc, terrorism, tplLimit, authorizedWorkshop, paDriver, paPassengerSeats}';
COMMENT ON COLUMN public.sp_b2b_batch_items.addon_premium IS 'Total premi perluasan, dihitung server.';
COMMENT ON COLUMN public.sp_b2b_batch_items.plan_loading IS 'Rupiah loading paket (bisa negatif).';
COMMENT ON COLUMN public.sp_b2b_batch_items.commercial_body IS 'Unit dinilai dengan tarif bak/niaga.';

-- ── 3. Pembatalan batch B2B ─────────────────────────────────────────────────
ALTER TABLE public.sp_b2b_batches
  ADD COLUMN IF NOT EXISTS cancelled_at  timestamptz,
  ADD COLUMN IF NOT EXISTS cancelled_by  uuid REFERENCES public.sp_users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS cancel_reason text;

CREATE INDEX IF NOT EXISTS idx_sp_b2b_batches_stale
  ON public.sp_b2b_batches (status, created_at) WHERE status IN ('SUBMITTED', 'INVOICED');
CREATE INDEX IF NOT EXISTS idx_sp_b2b_batch_items_coverage_end
  ON public.sp_b2b_batch_items (coverage_end_date) WHERE coverage_end_date IS NOT NULL;

-- ── 4. Kelebihan dan batasan paket B2B ──────────────────────────────────────
ALTER TABLE public.sp_b2b_plans
  ADD COLUMN IF NOT EXISTS pros jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS cons jsonb NOT NULL DEFAULT '[]'::jsonb;

-- ── 5. Catatan webhook WA CRM ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.sp_wacrm_webhook_events (
  id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  webhook_event_id text        NOT NULL UNIQUE,
  event            text        NOT NULL,
  occurred_at      timestamptz,
  wacrm_account_id text,
  payload          jsonb       NOT NULL DEFAULT '{}'::jsonb,
  received_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_sp_wacrm_webhook_events_received_at
  ON public.sp_wacrm_webhook_events (received_at DESC);

-- Isi pesan pelanggan: hanya service_role (gateway). RLS tanpa kebijakan = tolak.
ALTER TABLE public.sp_wacrm_webhook_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sp_wacrm_webhook_events FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.sp_wacrm_webhook_events TO service_role;

-- ── 6a. sp_audit_log.action menerima nama kejadian apa pun ──────────────────
DO $$
DECLARE c record;
BEGIN
  FOR c IN
    SELECT conname, pg_get_constraintdef(oid) AS def FROM pg_constraint
    WHERE conrelid = 'public.sp_audit_log'::regclass AND contype = 'c'
      AND pg_get_constraintdef(oid) LIKE '%FORCE_DELETE%'
  LOOP
    RAISE NOTICE 'sp_audit_log sebelum: % %', c.conname, c.def;
    EXECUTE format('ALTER TABLE public.sp_audit_log DROP CONSTRAINT %I', c.conname);
  END LOOP;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                 WHERE conrelid = 'public.sp_audit_log'::regclass AND conname = 'sp_audit_log_action_named') THEN
    ALTER TABLE public.sp_audit_log
      ADD CONSTRAINT sp_audit_log_action_named CHECK (action ~ '^[A-Z][A-Z0-9_]{1,63}$') NOT VALID;
  END IF;
END $$;

-- ── 6b. Fungsi yang menulis ke kolom audit yang tidak ada ───────────────────
DO $$
DECLARE
  f record;
  ins text[];
  def text;
BEGIN
  FOR f IN
    SELECT p.oid, p.oid::regprocedure::text AS name, p.prosrc
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.prokind IN ('f', 'p')
      AND p.prosrc ~* 'INSERT\s+INTO\s+(public\.)?sp_audit_log\s*\([^)]*\m(record_id|old_values|new_values)\M'
  LOOP
    def := pg_get_functiondef(f.oid);
    FOR ins IN
      SELECT regexp_matches(f.prosrc, '(INSERT\s+INTO\s+(?:public\.)?sp_audit_log\s*\([^)]*\))', 'gi')
    LOOP
      def := replace(def, ins[1], regexp_replace(regexp_replace(regexp_replace(
        ins[1], '\mrecord_id\M', 'row_id', 'gi'), '\mold_values\M', 'old_data', 'gi'), '\mnew_values\M', 'new_data', 'gi'));
    END LOOP;
    EXECUTE def;
    RAISE NOTICE 'Diperbaiki: % kini menulis ke row_id/old_data/new_data', f.name;
  END LOOP;
END $$;

-- PostgREST menyimpan daftar kolom di memori; tanpa ini kolom baru belum dikenal.
NOTIFY pgrst, 'reload schema';
