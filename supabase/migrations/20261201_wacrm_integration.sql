-- 20261201_wacrm_integration.sql
-- SurePath ↔ wacrm (WhatsApp CRM) integration tables.
--
-- Stores wacrm webhook events for audit + idempotency, and links
-- SurePath B2B clients to their wacrm contact records so agents can
-- message fleet clients via WhatsApp from the B2B portal.

-- ─── sp_wacrm_webhook_events ─────────────────────────────────────────────
-- Idempotency log: every wacrm webhook event is recorded here with its
-- webhook_event_id so duplicate deliveries are ignored by the
-- `wacrm_webhook_event` data-gateway action.
CREATE TABLE IF NOT EXISTS public.sp_wacrm_webhook_events (
  id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  webhook_event_id TEXT NOT NULL UNIQUE,
  event           TEXT NOT NULL,
  occurred_at     TIMESTAMPTZ,
  wacrm_account_id TEXT,
  payload         JSONB DEFAULT '{}',
  received_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sp_wacrm_webhook_events_event_id
  ON public.sp_wacrm_webhook_events (webhook_event_id);
CREATE INDEX IF NOT EXISTS idx_sp_wacrm_webhook_events_received_at
  ON public.sp_wacrm_webhook_events (received_at DESC);

-- RLS: service_role only (edge functions write; admins read via gateway)
ALTER TABLE public.sp_wacrm_webhook_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "sp_wacrm_webhook_events_service_only" ON public.sp_wacrm_webhook_events;
CREATE POLICY "sp_wacrm_webhook_events_service_only" ON public.sp_wacrm_webhook_events
  FOR ALL USING (auth.role() = 'service_role');

-- ─── sp_wacrm_contact_links ──────────────────────────────────────────────
-- Links SurePath B2B clients (sp_users with role='B2B_CLIENT') to their
-- wacrm contact records so agents can send WhatsApp messages from the
-- B2B portal via the wacrm public API.
CREATE TABLE IF NOT EXISTS public.sp_wacrm_contact_links (
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  b2b_client_id    UUID NOT NULL REFERENCES public.sp_users(id) ON DELETE CASCADE,
  wacrm_contact_id TEXT NOT NULL,
  wacrm_account_id TEXT,
  phone            TEXT NOT NULL,
  name             TEXT,
  company          TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (b2b_client_id),
  UNIQUE (wacrm_contact_id)
);

CREATE INDEX IF NOT EXISTS idx_sp_wacrm_contact_links_b2b_client
  ON public.sp_wacrm_contact_links (b2b_client_id);
CREATE INDEX IF NOT EXISTS idx_sp_wacrm_contact_links_wacrm_contact
  ON public.sp_wacrm_contact_links (wacrm_contact_id);

-- RLS: service_role + the B2B client themselves can read their own link
ALTER TABLE public.sp_wacrm_contact_links ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "sp_wacrm_contact_links_service_only" ON public.sp_wacrm_contact_links;
DROP POLICY IF EXISTS "sp_wacrm_contact_links_owner_read" ON public.sp_wacrm_contact_links;
CREATE POLICY "sp_wacrm_contact_links_service_only" ON public.sp_wacrm_contact_links
  FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "sp_wacrm_contact_links_owner_read" ON public.sp_wacrm_contact_links
  FOR SELECT USING (auth.uid() = b2b_client_id);

-- ─── Updated-at trigger for contact links ────────────────────────────────
DROP TRIGGER IF EXISTS set_updated_at ON public.sp_wacrm_contact_links;
CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.sp_wacrm_contact_links
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
