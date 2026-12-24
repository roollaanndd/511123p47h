-- 30-day Agent Outstanding Billing fields on sp_policy_orders
-- Additive, non-destructive migration with safe backfill from existing sp_payments.

ALTER TABLE public.sp_policy_orders
  ADD COLUMN IF NOT EXISTS payment_due_at timestamptz,
  ADD COLUMN IF NOT EXISTS payment_status text NOT NULL DEFAULT 'UNPAID';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'sp_policy_orders_payment_status_check'
  ) THEN
    ALTER TABLE public.sp_policy_orders
      ADD CONSTRAINT sp_policy_orders_payment_status_check
      CHECK (payment_status IN ('UNPAID', 'PENDING', 'PAID', 'OVERDUE', 'WAIVED'));
  END IF;
END $$;

-- Backfill payment_due_at = created_at + 30 days where missing
UPDATE public.sp_policy_orders
SET payment_due_at = created_at + INTERVAL '30 days'
WHERE payment_due_at IS NULL
  AND created_at IS NOT NULL;

-- Backfill payment_status from sp_payments where already paid or pending
UPDATE public.sp_policy_orders o
SET payment_status = 'PAID'
WHERE o.payment_status <> 'PAID'
  AND EXISTS (
    SELECT 1
    FROM public.sp_payments p
    WHERE p.order_id = o.id
      AND p.status = 'PAID'
  );

UPDATE public.sp_policy_orders o
SET payment_status = 'PENDING'
WHERE o.payment_status = 'UNPAID'
  AND EXISTS (
    SELECT 1
    FROM public.sp_payments p
    WHERE p.order_id = o.id
      AND p.status = 'PENDING'
  );

-- Index for Agent outstanding billing & Admin Finance receivables queries
CREATE INDEX IF NOT EXISTS idx_sp_policy_orders_agent_billing
  ON public.sp_policy_orders (agent_id, payment_status, payment_due_at)
  WHERE agent_id IS NOT NULL;
