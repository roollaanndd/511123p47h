-- Profile images are written only by the authenticated data-gateway, which
-- decodes and re-encodes each upload. Direct browser writes could otherwise
-- bypass the decoder and store arbitrary bytes in this public bucket.

UPDATE storage.buckets
SET public = true,
    file_size_limit = 2097152,
    allowed_mime_types = ARRAY['image/jpeg']
WHERE id = 'agent-profiles';

-- Insurer signed uploads land in a private staging bucket. The gateway only
-- copies re-encoded images into the public insurer-logos bucket after review.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('insurer-logo-staging', 'insurer-logo-staging', false, 2097152, ARRAY['image/jpeg','image/png','image/webp'])
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = 2097152,
  allowed_mime_types = ARRAY['image/jpeg','image/png','image/webp'];

DROP POLICY IF EXISTS "agent_profiles_owner_insert" ON storage.objects;
DROP POLICY IF EXISTS "agent_profiles_owner_update" ON storage.objects;
DROP POLICY IF EXISTS "agent_profiles_owner_delete" ON storage.objects;
DROP POLICY IF EXISTS "agent_profiles_admin_all" ON storage.objects;

-- These customer upload helpers now use data-gateway, which checks ownership
-- and normalizes image bytes before writing with service_role. Remove the
-- authenticated direct-upload policies so callers cannot bypass those checks.
DROP POLICY IF EXISTS "order_documents_insert_own" ON storage.objects;
DROP POLICY IF EXISTS "order_documents_update_own" ON storage.objects;
DROP POLICY IF EXISTS "claim_photos_owner_insert" ON storage.objects;
DROP POLICY IF EXISTS "vehicle_images_insert" ON storage.objects;

-- B2B documents and public branding images also use validated gateway writes.
DROP POLICY IF EXISTS "b2b_docs_owner_insert" ON storage.objects;
DROP POLICY IF EXISTS b2b_storage_upload ON storage.objects;
DROP POLICY IF EXISTS "website_assets_admin_write" ON storage.objects;
DROP POLICY IF EXISTS "insurer_logos_admin_write" ON storage.objects;
DROP POLICY IF EXISTS "policy_docs_admin_insert" ON storage.objects;
DROP POLICY IF EXISTS "policy_docs_admin_update" ON storage.objects;
DROP POLICY IF EXISTS "agent_docs_owner_insert" ON storage.objects;
DROP POLICY IF EXISTS "agent_docs_owner_update" ON storage.objects;
