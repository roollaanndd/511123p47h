-- 20261202_tc_acceptances.sql
-- Terms & Conditions acceptance tracking table.
--
-- Tracks when users accept the T&C, so the T&C modal only appears once
// per user per app version. Used by services/tnc.ts.

CREATE TABLE IF NOT EXISTS public.sp_tc_acceptances (
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id          UUID NOT NULL REFERENCES public.sp_users(id) ON DELETE CASCADE,
  tnc_version      TEXT NOT NULL DEFAULT '1.0.0',
  reference_number TEXT NOT NULL UNIQUE,
  accepted_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_sp_tc_acceptances_user_id
  ON public.sp_tc_acceptances (user_id);
CREATE INDEX IF NOT EXISTS idx_sp_tc_acceptances_reference
  ON public.sp_tc_acceptances (reference_number);

-- RLS: service_role writes; users can read their own
ALTER TABLE public.sp_tc_acceptances ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "sp_tc_acceptances_service_only" ON public.sp_tc_acceptances;
DROP POLICY IF EXISTS "sp_tc_acceptances_owner_read" ON public.sp_tc_acceptances;
CREATE POLICY "sp_tc_acceptances_service_only" ON public.sp_tc_acceptances
  FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "sp_tc_acceptances_owner_read" ON public.sp_tc_acceptances
  FOR SELECT USING (auth.uid() = user_id);
