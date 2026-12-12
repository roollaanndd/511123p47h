-- Claim photos are private. Before this, the claim-photos bucket was public and
-- any object could be read by anyone who had (or guessed) its URL.
-- Owners read their own folder ({auth.uid()}/...), staff read all; the browser
-- gets short-lived signed URLs via resolveDocumentUrl(). analyze-claim-photos
-- reads with the service role after an ownership check.

update storage.buckets set public = false where id = 'claim-photos';

drop policy if exists claim_photos_public_select on storage.objects;
drop policy if exists claim_photos_owner_select on storage.objects;
create policy claim_photos_owner_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'claim-photos'
    and ((storage.foldername(name))[1] = (auth.uid())::text or public.is_staff())
  );
