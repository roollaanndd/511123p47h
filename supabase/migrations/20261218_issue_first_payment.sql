-- v2.31.0 — "Terbit dulu, lalu bayar" (Roland, 13 Des 2026)
--
-- Urutan order sekarang:
--   SUBMITTED → (review operator/insurer) → APPROVED → ISSUED → dibayar
-- Pembayaran di awal tetap boleh (bayar lebih cepat), tetapi tidak wajib.
--
-- 1. Kolom pembayaran di sp_policy_orders, supaya semua aplikasi membaca satu
--    sumber: payment_status (UNPAID/PAID), paid_at, payment_due_at,
--    payment_reminder_count, commission_credited_at, cancel_reason.
-- 2. Trigger sp_orders_payment_lifecycle (BEFORE UPDATE; order selalu dibuat
--    SUBMITTED, penerbitan selalu lewat UPDATE):
--    a. Saat order menjadi ISSUED dan belum lunas → tagihan berjalan:
--       payment_due_at = sekarang + sp_payment_term_days() hari, dan baris
--       komisi PENDING dibuat untuk agen penjual (bila belum ada).
--    b. Saat order ISSUED dan PAID (urutan mana pun) → komisi, override L1/L2
--       dan koin dicairkan SEKALI (commission_credited_at). Bila pencairan
--       gagal, perubahan order tetap tersimpan, pencairan dibatalkan utuh, dan
--       admin diberi notifikasi. Ulangi dengan menyentuh baris order
--       (UPDATE ... SET updated_at = now()).
--    c. Saat order CANCELLED/REJECTED sebelum komisi cair → baris komisi
--       PENDING ikut dibatalkan.
-- 3. Backfill dari sp_payments PAID. Webhook lama mencairkan komisi saat
--    bayar, jadi order yang sudah lunas ditandai commission_credited_at agar
--    tidak dicairkan dua kali.

-- ── 1. Kolom ────────────────────────────────────────────────────────────────
ALTER TABLE public.sp_policy_orders
  ADD COLUMN IF NOT EXISTS payment_status text NOT NULL DEFAULT 'UNPAID',
  ADD COLUMN IF NOT EXISTS paid_at timestamptz,
  ADD COLUMN IF NOT EXISTS payment_due_at timestamptz,
  ADD COLUMN IF NOT EXISTS payment_reminder_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS commission_credited_at timestamptz,
  ADD COLUMN IF NOT EXISTS cancel_reason text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'sp_policy_orders_payment_status_check'
       AND conrelid = 'public.sp_policy_orders'::regclass
  ) THEN
    ALTER TABLE public.sp_policy_orders
      ADD CONSTRAINT sp_policy_orders_payment_status_check
      CHECK (payment_status IN ('UNPAID', 'PAID'));
  END IF;
END $$;

-- Cron mencari order terbit yang belum lunas; indeks parsial menjaga kueri itu murah.
CREATE INDEX IF NOT EXISTS sp_policy_orders_unpaid_issued_idx
  ON public.sp_policy_orders (payment_due_at)
  WHERE status = 'ISSUED' AND payment_status = 'UNPAID' AND deleted_at IS NULL;

-- ── 2. Masa bayar ───────────────────────────────────────────────────────────
-- Satu tempat untuk lamanya masa bayar setelah polis terbit. Ubah lewat
-- migrasi bila kebijakan berubah.
CREATE OR REPLACE FUNCTION public.sp_payment_term_days()
RETURNS integer
LANGUAGE sql
IMMUTABLE
AS $$ SELECT 14 $$;

-- ── 3. Pencairan komisi, override dan koin (sekali per order) ───────────────
CREATE OR REPLACE FUNCTION public.sp_settle_order_earnings(p_order public.sp_policy_orders)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_seller        record;
  v_l1            record;
  v_l2            record;
  v_default_code  text;
  v_def_l1        numeric;
  v_def_l2        numeric;
  v_rate          numeric;
  v_override      bigint;
  v_commission    bigint := GREATEST(COALESCE(p_order.commission_amount, 0), 0);
  v_coins         bigint := GREATEST(COALESCE(p_order.coin_reward, 0), 0);
  v_comm_id       uuid;
  v_comm_status   text;
  v_product_type  text;
BEGIN
  IF p_order.agent_id IS NULL THEN RETURN; END IF;

  SELECT id, role, upline_id, tier INTO v_seller FROM sp_users WHERE id = p_order.agent_id;
  -- Komisi dan koin hanya untuk penjual ber-role AGENT (aturan v2.22.1).
  IF v_seller.id IS NULL OR v_seller.role IS DISTINCT FROM 'AGENT' THEN RETURN; END IF;

  SELECT code, COALESCE(l1_override_rate, 0), COALESCE(l2_override_rate, 0)
    INTO v_default_code, v_def_l1, v_def_l2
    FROM sp_agent_tiers WHERE is_default IS TRUE LIMIT 1;
  IF v_default_code IS NULL THEN v_def_l1 := 0.02; v_def_l2 := 0; END IF;

  IF v_commission > 0 THEN
    v_product_type := CASE
      WHEN p_order.coverage_type IN ('TRAVEL', 'PA', 'MPAR', 'LIFE') THEN p_order.coverage_type
      ELSE COALESCE(p_order.vehicle_type, p_order.product_code, 'CAR') END;

    SELECT id, status INTO v_comm_id, v_comm_status FROM sp_commissions
     WHERE order_id = p_order.id AND status <> 'CANCELLED' AND deleted_at IS NULL
     ORDER BY created_at LIMIT 1;

    -- a. Dompet agen penjual. Bila baris komisinya sudah PAID (mis. ditandai
    --    manual oleh finance, yang sudah mengkreditkan dompet), jangan dua kali.
    IF v_comm_status IS DISTINCT FROM 'PAID' THEN
      PERFORM credit_agent_wallet(
        p_order.agent_id, v_commission, p_order.id, 'ORDER',
        'Komisi order ' || COALESCE(p_order.order_number, '') || ' telah dikreditkan');
    END IF;

    -- b. Buku komisi: baris PENDING dari penerbitan menjadi PAID, atau baris baru.
    IF v_comm_id IS NOT NULL AND v_comm_status = 'PAID' THEN
      NULL;
    ELSIF v_comm_id IS NOT NULL THEN
      UPDATE sp_commissions
         SET status = 'PAID', paid_at = now(),
             commission_amount = v_commission,
             premium_amount = p_order.total_premium,
             commission_rate = p_order.commission_rate,
             coin_reward = v_coins
       WHERE id = v_comm_id;
    ELSE
      INSERT INTO sp_commissions (agent_id, order_id, order_number, client_name, product_type,
        premium_amount, commission_rate, commission_amount, discount_rate, coin_reward, status, paid_at)
      VALUES (p_order.agent_id, p_order.id, p_order.order_number, p_order.client_name, v_product_type,
        p_order.total_premium, p_order.commission_rate, v_commission, COALESCE(p_order.discount_rate, 0),
        v_coins, 'PAID', now());
    END IF;

    -- c. Override upline L1 (tarif tier upline L1) dan L2 (tarif tier upline L2).
    IF v_seller.upline_id IS NOT NULL THEN
      SELECT id, upline_id, tier INTO v_l1 FROM sp_users WHERE id = v_seller.upline_id;
      IF v_l1.id IS NOT NULL THEN
        SELECT l1_override_rate INTO v_rate FROM sp_agent_tiers WHERE code = v_l1.tier;
        v_override := round(v_commission * COALESCE(v_rate, v_def_l1));
        IF v_override > 0 THEN
          PERFORM credit_override_commission(v_l1.id, v_override, p_order.id,
            'Override L1 dari downline – order ' || COALESCE(p_order.order_number, ''));
        END IF;

        IF v_l1.upline_id IS NOT NULL THEN
          SELECT id, tier INTO v_l2 FROM sp_users WHERE id = v_l1.upline_id;
          IF v_l2.id IS NOT NULL THEN
            v_rate := NULL;
            SELECT l2_override_rate INTO v_rate FROM sp_agent_tiers WHERE code = v_l2.tier;
            v_override := round(v_commission * COALESCE(v_rate, v_def_l2));
            IF v_override > 0 THEN
              PERFORM credit_override_commission(v_l2.id, v_override, p_order.id,
                'Override L2 dari downline – order ' || COALESCE(p_order.order_number, ''));
            END IF;
          END IF;
        END IF;
      END IF;
    END IF;
  END IF;

  -- d. Koin tier agen, sekali per order.
  IF v_coins > 0 AND NOT EXISTS (
    SELECT 1 FROM sp_coin_ledger
     WHERE agent_id = p_order.agent_id AND order_id = p_order.id AND type = 'EARNED'
  ) THEN
    INSERT INTO sp_coin_ledger (agent_id, type, coins, rp_value, order_id, description)
    VALUES (p_order.agent_id, 'EARNED', v_coins, v_coins * 1000, p_order.id,
      'Koin dari order ' || COALESCE(p_order.order_number, '') || ' – ' || COALESCE(p_order.client_name, ''));
    PERFORM increment_coins_balance(p_order.agent_id, v_coins);
  END IF;

  -- e. Kabar ke agen.
  IF v_commission > 0 OR v_coins > 0 THEN
    INSERT INTO sp_notifications (agent_id, type, title, body, metadata)
    VALUES (p_order.agent_id, 'COMMISSION_EARNED', 'Komisi & Koin Cair',
      'Premi order ' || COALESCE(p_order.order_number, '') || ' sudah lunas. Komisi Rp ' ||
      to_char(v_commission, 'FM999G999G999G990') || CASE WHEN v_coins > 0 THEN ' dan ' || v_coins || ' koin' ELSE '' END ||
      ' masuk ke dompet Anda.',
      jsonb_build_object('order_id', p_order.id, 'link', 'wallet'));
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.sp_settle_order_earnings(public.sp_policy_orders) FROM PUBLIC, anon, authenticated;

-- ── 4. Trigger siklus pembayaran ────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.sp_orders_payment_lifecycle()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text;
BEGIN
  IF NEW.payment_status = 'PAID' AND NEW.paid_at IS NULL THEN
    NEW.paid_at := now();
  END IF;

  -- a. Polis terbit, belum lunas → tagihan berjalan + komisi PENDING.
  IF NEW.status = 'ISSUED'
     AND OLD.status IS DISTINCT FROM 'ISSUED'
     AND NEW.payment_status <> 'PAID' THEN
    IF NEW.payment_due_at IS NULL THEN
      NEW.payment_due_at := now() + make_interval(days => sp_payment_term_days());
    END IF;
    NEW.payment_reminder_count := 0;

    IF NEW.agent_id IS NOT NULL AND COALESCE(NEW.commission_amount, 0) > 0 THEN
      SELECT role INTO v_role FROM sp_users WHERE id = NEW.agent_id;
      IF v_role = 'AGENT' AND NOT EXISTS (
        SELECT 1 FROM sp_commissions
         WHERE order_id = NEW.id AND status <> 'CANCELLED' AND deleted_at IS NULL
      ) THEN
        INSERT INTO sp_commissions (agent_id, order_id, order_number, client_name, product_type,
          premium_amount, commission_rate, commission_amount, discount_rate, coin_reward, status)
        VALUES (NEW.agent_id, NEW.id, NEW.order_number, NEW.client_name,
          CASE WHEN NEW.coverage_type IN ('TRAVEL', 'PA', 'MPAR', 'LIFE') THEN NEW.coverage_type
               ELSE COALESCE(NEW.vehicle_type, NEW.product_code, 'CAR') END,
          NEW.total_premium, NEW.commission_rate, NEW.commission_amount,
          COALESCE(NEW.discount_rate, 0), COALESCE(NEW.coin_reward, 0), 'PENDING');
      END IF;
    END IF;
  END IF;

  -- b. Terbit + lunas → cairkan sekali. Gagal tidak menggagalkan order.
  IF NEW.status = 'ISSUED' AND NEW.payment_status = 'PAID' AND NEW.commission_credited_at IS NULL THEN
    BEGIN
      PERFORM sp_settle_order_earnings(NEW);
      NEW.commission_credited_at := now();
    EXCEPTION WHEN others THEN
      INSERT INTO sp_admin_notifications (type, title, body, order_id, metadata)
      VALUES ('COMMISSION_SETTLE_FAILED',
        'Komisi gagal dicairkan – ' || COALESCE(NEW.order_number, ''),
        'Polis sudah terbit dan premi lunas, tetapi pencairan komisi/koin gagal dan dibatalkan utuh. Ulangi setelah penyebabnya diperbaiki.',
        NEW.id, jsonb_build_object('sqlstate', SQLSTATE));
    END;
  END IF;

  -- c. Order batal/ditolak sebelum komisi cair → komisi PENDING ikut batal.
  IF NEW.status IN ('CANCELLED', 'REJECTED')
     AND OLD.status IS DISTINCT FROM NEW.status
     AND NEW.commission_credited_at IS NULL THEN
    UPDATE sp_commissions SET status = 'CANCELLED'
     WHERE order_id = NEW.id AND status = 'PENDING';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.sp_orders_payment_lifecycle() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS sp_orders_payment_lifecycle ON public.sp_policy_orders;
CREATE TRIGGER sp_orders_payment_lifecycle
  BEFORE UPDATE ON public.sp_policy_orders
  FOR EACH ROW EXECUTE FUNCTION public.sp_orders_payment_lifecycle();

-- ── 5. Backfill ─────────────────────────────────────────────────────────────
-- Order yang sudah lunas: tandai lunas, dan komisinya dianggap sudah cair
-- (webhook lama mencairkan saat bayar). Trigger memeriksa commission_credited_at
-- di baris baru, jadi kolom itu diisi di UPDATE yang sama.
UPDATE public.sp_policy_orders o
   SET payment_status = 'PAID',
       paid_at = p.paid_at,
       commission_credited_at = COALESCE(p.paid_at, now())
  FROM (
    SELECT order_id, max(COALESCE(paid_at, updated_at)) AS paid_at
      FROM public.sp_payments
     WHERE status = 'PAID' AND order_id IS NOT NULL
     GROUP BY order_id
  ) p
 WHERE p.order_id = o.id AND o.payment_status <> 'PAID';
