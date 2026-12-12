-- Tenant-isolation hardening found in the isolation audit. Safe to run more than once.
--
-- 1. signal_assets could be written from the browser. The original policies (0001) let any signed-in user insert, update or delete
--    a row where user_id is theirs, with no check of organisation, workspace or role. That allowed planting a row in another
--    organisation, moving a row between organisations, and editing or deleting their own rows to reset the monthly usage count
--    (usage is counted from these rows). Every write the app makes goes through the server with the service role, which bypasses
--    row-level security, so no policy is needed for it: with none, the browser cannot write at all. Reads (0024) are unchanged.
drop policy if exists "insert own assets" on signal_assets;
drop policy if exists "update own assets" on signal_assets;
drop policy if exists "delete own assets" on signal_assets;

-- 2. Outlier shared scripts could be listed by anyone. The policy let the public (anon) key read EVERY row where is_public is true,
--    all columns, so a shared link was not a secret. The share page now reads the one script it is asked for on the server, so
--    the policy goes. Owners still read their own rows through "select own repurposes".
drop policy if exists "select public repurposes" on outlier_repurposes;

-- 3. outlier_handles: an owner could repoint creator_id at another user's creator row (the insert policy checked this, the
--    update policy did not).
drop policy if exists "update own handles" on outlier_handles;
create policy "update own handles" on outlier_handles for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id and exists (select 1 from outlier_creators c where c.id = creator_id and c.user_id = auth.uid()));

-- 4. Storage. Direct uploads were open to any signed-in user, including a viewer (the server's upload route already refuses
--    viewers, this policy did not). Require a role above viewer in at least one organisation, and cap object size at the 500 MB
--    the app accepts. Reads and deletes stay limited to the user's own folder. Uploads made with a signed URL from the server
--    do not go through this policy.
drop policy if exists "upload own signal assets" on storage.objects;
create policy "upload own signal assets" on storage.objects for insert
  with check (
    bucket_id = 'signal-assets'
    and (storage.foldername(name))[1] = auth.uid()::text
    and exists (select 1 from organisation_members m where m.user_id = auth.uid() and m.role <> 'viewer')
  );
update storage.buckets set file_size_limit = 524288000 where id = 'signal-assets';
