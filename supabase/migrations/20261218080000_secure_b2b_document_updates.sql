-- B2B document uploads now pass through authenticated data-gateway validation.
-- Remove the remaining direct UPDATE policy so upsert cannot replace an object
-- with bytes that bypass signature checks and image normalization.
DROP POLICY IF EXISTS "b2b_docs_owner_update" ON storage.objects;
