-- 20261219_claims_policy_fk_orders.sql
--
-- sp_claims.policy_id must point at sp_policy_orders (the table that holds
-- every policy SurePath issues), not the legacy sp_policies table.
--
-- Why: the data-gateway submit_claim action writes an sp_policy_orders id into
-- sp_claims.policy_id, but production still carries the original
-- sp_claims_policy_id_fkey → sp_policies(id). Any claim linked to a real
-- issued policy therefore fails with a foreign-key violation.
-- 20260714_integrity_hardening.sql meant to add sp_claims_policy_fk →
-- sp_policy_orders, but its EXCEPTION block swallowed the error and the old
-- constraint stayed.
--
-- Safe to re-run. sp_claims had 0 rows on 2026-12-16; any policy_id that does
-- not exist in sp_policy_orders is set to NULL first so the new constraint
-- validates (the claim keeps its policy_number text).

BEGIN;

ALTER TABLE public.sp_claims DROP CONSTRAINT IF EXISTS sp_claims_policy_id_fkey;
ALTER TABLE public.sp_claims DROP CONSTRAINT IF EXISTS sp_claims_policy_fk;

UPDATE public.sp_claims c
   SET policy_id = NULL
 WHERE c.policy_id IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM public.sp_policy_orders o WHERE o.id = c.policy_id);

ALTER TABLE public.sp_claims
  ADD CONSTRAINT sp_claims_policy_fk
  FOREIGN KEY (policy_id) REFERENCES public.sp_policy_orders(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS sp_claims_policy_id_idx ON public.sp_claims (policy_id);

COMMIT;
