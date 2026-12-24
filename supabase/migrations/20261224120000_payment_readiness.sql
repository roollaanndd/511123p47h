-- Persiapan pembayaran (lihat docs/PAYMENT_READINESS.md).
--
-- STATUS: BELUM DITERAPKAN. Terapkan sebelum menyalakan PAYMENT_PROVIDER atau
-- MANUAL_TRANSFER_ENABLED. Selama belum diterapkan, RPC sp_payment_readiness
-- tidak ada, sehingga server menjawab 503 PAYMENT_NOT_AVAILABLE.
--
-- PRASYARAT: trigger sp_orders_payment_lifecycle dan fungsi
-- sp_settle_order_earnings SUDAH ada di produksi, tetapi tidak ada di migrasi
-- repo ini. Migrasi ini tidak membuat atau mengubahnya; ia hanya memeriksanya.
--
-- Aman diulang. Hanya menambah kolom, tabel, indeks, satu trigger dan satu RPC.
--
-- ROLLBACK (matikan dulu PAYMENT_PROVIDER dan MANUAL_TRANSFER_ENABLED):
--   DROP TRIGGER IF EXISTS sp_orders_paid_cancel_refund ON public.sp_policy_orders;
--   DROP FUNCTION IF EXISTS public.sp_orders_paid_cancel_refund();
--   DROP FUNCTION IF EXISTS public.sp_payment_readiness();
--   DROP INDEX IF EXISTS public.sp_payments_one_live_bill_order,
--     public.sp_payments_one_live_bill_batch, public.sp_payments_one_settling_order,
--     public.sp_payments_one_settling_batch, public.sp_payments_external_id_key_ready;
--   Kolom sp_payments.provider/expires_at/applied_at dan tabel sp_refund_tasks,
--   sp_manual_transfers boleh dibiarkan. Jangan DROP bila sudah berisi data:
--   isinya catatan uang.

-- ── 1. sp_payments ──────────────────────────────────────────────────────────
ALTER TABLE public.sp_payments
  ADD COLUMN IF NOT EXISTS provider text,
  ADD COLUMN IF NOT EXISTS expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS applied_at timestamptz;

-- Baris ditulis sebelum gateway dipanggil, jadi tautan bayar menyusul.
ALTER TABLE public.sp_payments ALTER COLUMN invoice_url DROP NOT NULL;
ALTER TABLE public.sp_payments ALTER COLUMN xendit_invoice_id DROP NOT NULL;

COMMENT ON COLUMN public.sp_payments.provider IS 'Gateway penerbit tagihan (doku, xendit) atau manual_transfer.';
COMMENT ON COLUMN public.sp_payments.applied_at IS 'Diisi pada satu pembayaran yang melunasi order/batch.';

CREATE UNIQUE INDEX IF NOT EXISTS sp_payments_external_id_key_ready
  ON public.sp_payments (external_id);

-- Satu tagihan hidup per order/batch: dua permintaan bersamaan tidak
-- menghasilkan dua tagihan. Hanya tagihan gateway dari alur baru (provider terisi).
CREATE UNIQUE INDEX IF NOT EXISTS sp_payments_one_live_bill_order
  ON public.sp_payments (order_id)
  WHERE order_id IS NOT NULL AND provider <> 'manual_transfer' AND deleted_at IS NULL AND status IN ('PENDING', 'INVOICED');
CREATE UNIQUE INDEX IF NOT EXISTS sp_payments_one_live_bill_batch
  ON public.sp_payments (batch_id)
  WHERE batch_id IS NOT NULL AND provider <> 'manual_transfer' AND deleted_at IS NULL AND status IN ('PENDING', 'INVOICED');

-- Satu pembayaran pelunas per order/batch: pembayaran kedua ditolak dan
-- menjadi tugas refund.
CREATE UNIQUE INDEX IF NOT EXISTS sp_payments_one_settling_order
  ON public.sp_payments (order_id) WHERE order_id IS NOT NULL AND applied_at IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS sp_payments_one_settling_batch
  ON public.sp_payments (batch_id) WHERE batch_id IS NOT NULL AND applied_at IS NOT NULL;

-- ── 2. Tugas refund / pencocokan uang ───────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.sp_refund_tasks (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reason_code         text NOT NULL CHECK (reason_code IN ('ORDER_CANCELLED', 'PAID_AFTER_CANCEL', 'DUPLICATE_PAYMENT', 'AMOUNT_MISMATCH')),
  reason_text         text NOT NULL,
  amount              numeric CHECK (amount IS NULL OR amount >= 0),
  order_id            uuid REFERENCES public.sp_policy_orders (id),
  batch_id            uuid REFERENCES public.sp_b2b_batches (id),
  payment_id          uuid REFERENCES public.sp_payments (id),
  commission_credited boolean NOT NULL DEFAULT false,
  status              text NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'DONE', 'NOT_NEEDED')),
  created_by          uuid,
  created_at          timestamptz NOT NULL DEFAULT now(),
  resolved_by         uuid,
  resolved_at         timestamptz,
  resolution_note     text,
  CHECK (order_id IS NOT NULL OR batch_id IS NOT NULL)
);

CREATE UNIQUE INDEX IF NOT EXISTS sp_refund_tasks_one_per_payment
  ON public.sp_refund_tasks (payment_id, reason_code) WHERE payment_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS sp_refund_tasks_one_per_cancelled_order
  ON public.sp_refund_tasks (order_id) WHERE reason_code = 'ORDER_CANCELLED' AND status = 'OPEN';
CREATE INDEX IF NOT EXISTS sp_refund_tasks_open_idx
  ON public.sp_refund_tasks (created_at) WHERE status = 'OPEN';

-- ── 3. Transfer manual (pencatat dan penyetuju harus dua orang) ─────────────
CREATE TABLE IF NOT EXISTS public.sp_manual_transfers (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id       uuid NOT NULL REFERENCES public.sp_policy_orders (id),
  amount         numeric NOT NULL CHECK (amount > 0),
  transfer_date  date NOT NULL,
  bank_reference text NOT NULL,
  proof_path     text NOT NULL,
  status         text NOT NULL DEFAULT 'WAITING' CHECK (status IN ('WAITING', 'APPROVED', 'REJECTED')),
  created_by     uuid NOT NULL,
  created_at     timestamptz NOT NULL DEFAULT now(),
  decided_by     uuid,
  decided_at     timestamptz,
  decision_note  text,
  CHECK (decided_by IS NULL OR decided_by <> created_by),
  CHECK (status = 'WAITING' OR decided_by IS NOT NULL)
);

-- Satu referensi mutasi bank hanya bisa dipakai sekali.
CREATE UNIQUE INDEX IF NOT EXISTS sp_manual_transfers_reference_once
  ON public.sp_manual_transfers (upper(bank_reference)) WHERE status <> 'REJECTED';
CREATE UNIQUE INDEX IF NOT EXISTS sp_manual_transfers_one_waiting
  ON public.sp_manual_transfers (order_id) WHERE status = 'WAITING';

-- Hanya service_role (lewat data-gateway).
ALTER TABLE public.sp_refund_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sp_manual_transfers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sp_refund_tasks, public.sp_manual_transfers FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.sp_refund_tasks, public.sp_manual_transfers TO service_role;

-- ── 4. Jaring pengaman: order lunas dibatalkan lewat jalur mana pun ─────────
-- Gateway sudah membuat tugas ini di admin_update_order. Trigger menutup jalur
-- lain (keputusan penanggung, API mitra, SQL manual). Tidak memindahkan uang.
CREATE OR REPLACE FUNCTION public.sp_orders_paid_cancel_refund()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO sp_refund_tasks (reason_code, reason_text, amount, order_id, commission_credited)
  VALUES ('ORDER_CANCELLED',
    'Order ' || COALESCE(NEW.order_number, NEW.id::text) || ' sudah lunas lalu berstatus ' || NEW.status || '.',
    NEW.total_premium, NEW.id, NEW.commission_credited_at IS NOT NULL)
  ON CONFLICT DO NOTHING;
  IF FOUND THEN
    INSERT INTO sp_admin_notifications (type, title, body, order_id, metadata, read)
    VALUES ('REFUND_TASK',
      'Perlu refund: order lunas dibatalkan (' || COALESCE(NEW.order_number, '') || ')',
      'Order yang sudah lunas berstatus ' || NEW.status || '. Periksa pengembalian dana.',
      NEW.id, jsonb_build_object('reason', 'ORDER_CANCELLED'), false);
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.sp_orders_paid_cancel_refund() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS sp_orders_paid_cancel_refund ON public.sp_policy_orders;
CREATE TRIGGER sp_orders_paid_cancel_refund
  AFTER UPDATE OF status ON public.sp_policy_orders
  FOR EACH ROW
  WHEN (NEW.status IN ('CANCELLED', 'REJECTED') AND OLD.status IS DISTINCT FROM NEW.status AND NEW.payment_status = 'PAID')
  EXECUTE FUNCTION public.sp_orders_paid_cancel_refund();

-- ── 5. Apakah pencairan komisi oleh database aktif? ─────────────────────────
CREATE OR REPLACE FUNCTION public.sp_payment_readiness()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT jsonb_build_object('settlement_trigger',
    EXISTS (
      SELECT 1 FROM pg_trigger t
       WHERE t.tgrelid = 'public.sp_policy_orders'::regclass
         AND t.tgname = 'sp_orders_payment_lifecycle'
         AND t.tgenabled IN ('O', 'A')
         AND NOT t.tgisinternal)
    AND EXISTS (
      SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'public' AND p.proname = 'sp_settle_order_earnings'));
$$;
REVOKE ALL ON FUNCTION public.sp_payment_readiness() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sp_payment_readiness() TO service_role;
