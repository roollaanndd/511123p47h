-- =============================================================================
-- SurePath 22-Point Production Readiness Hardening Migration
-- Date: 2026-12-07
--
-- Scope (non-destructive):
--   1. Lock down `public.backups` so authenticated non-service clients cannot
--      read or insert database backup snapshots directly.
--   2. Drop unrestricted anonymous INSERT policy `sp_quotes_anon_insert` on
--      `public.sp_quotes` (all quote writes go through validated Edge Functions).
--   3. Enforce `file_size_limit` and explicit `allowed_mime_types` (excluding
--      `image/svg+xml` and `text/html`) on all legacy Supabase Storage buckets.
--
-- Rollback plan:
--   - Re-create dropped policies if ever required for legacy clients.
--   - `UPDATE storage.buckets SET allowed_mime_types = NULL WHERE id IN (...);`
-- =============================================================================

-- 1. Lock down public.backups (if table exists)
DO $$
BEGIN
  IF to_regclass('public.backups') IS NOT NULL THEN
    ALTER TABLE public.backups ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "backups_auth_select" ON public.backups;
    DROP POLICY IF EXISTS "backups_auth_insert" ON public.backups;
    DROP POLICY IF EXISTS "backups_deny_client" ON public.backups;
    REVOKE ALL PRIVILEGES ON TABLE public.backups FROM PUBLIC, anon, authenticated;
    CREATE POLICY "backups_deny_client"
      ON public.backups
      FOR ALL
      TO anon, authenticated
      USING (false)
      WITH CHECK (false);
  END IF;
END $$;

-- 2. Remove unrestricted anon WITH CHECK (true) insert on public.sp_quotes
DO $$
BEGIN
  IF to_regclass('public.sp_quotes') IS NOT NULL THEN
    DROP POLICY IF EXISTS "sp_quotes_anon_insert" ON public.sp_quotes;
  END IF;
END $$;

-- 3. Cap upload size and safe MIME allowlists on legacy Storage buckets
--    (explicitly excludes image/svg+xml and text/html to prevent stored XSS)
UPDATE storage.buckets
SET
  file_size_limit = COALESCE(file_size_limit, 5242880),
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/heic']
WHERE id IN ('agent-profiles', 'website-assets', 'insurer-logos', 'claim-photos', 'vehicle-images');

UPDATE storage.buckets
SET
  file_size_limit = COALESCE(file_size_limit, 10485760),
  allowed_mime_types = ARRAY[
    'application/pdf',
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/heic',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-excel',
    'text/csv'
  ]
WHERE id IN ('b2b-documents', 'policy-documents', 'agent-docs');
