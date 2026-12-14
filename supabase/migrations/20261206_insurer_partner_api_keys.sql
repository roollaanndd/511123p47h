-- Add per-insurer inbound Partner API key hash columns to sp_insurer_api_configs.
-- Raw partner API keys (`sp_ins_live_...`) are NEVER stored in the database;
-- only their SHA-256 hex hash and non-secret display prefix are persisted.
--
-- Rollback:
--   DROP INDEX IF EXISTS public.idx_sp_insurer_api_configs_partner_key_hash;
--   ALTER TABLE public.sp_insurer_api_configs
--     DROP COLUMN IF EXISTS partner_key_rotated_at,
--     DROP COLUMN IF EXISTS partner_key_prefix,
--     DROP COLUMN IF EXISTS partner_key_hash;

ALTER TABLE public.sp_insurer_api_configs
  ADD COLUMN IF NOT EXISTS partner_key_hash text,
  ADD COLUMN IF NOT EXISTS partner_key_prefix text,
  ADD COLUMN IF NOT EXISTS partner_key_rotated_at timestamptz;

CREATE UNIQUE INDEX IF NOT EXISTS idx_sp_insurer_api_configs_partner_key_hash
  ON public.sp_insurer_api_configs (partner_key_hash)
  WHERE partner_key_hash IS NOT NULL;
