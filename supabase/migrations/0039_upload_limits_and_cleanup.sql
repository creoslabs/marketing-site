-- Upload limits and abandoned-upload cleanup. Safe to run more than once.
--
-- 1. The storage bucket only takes the file types Signal uses: the creative types (MP4, MOV, WebM, JPG, PNG, GIF, WebP) plus
--    SVG for workspace logos. Frames saved from a video are JPEG. The 500 MB size limit came in with 0037. If an upload that
--    should work is refused after this, add its media type here.
update storage.buckets
set allowed_mime_types = array['video/mp4', 'video/quicktime', 'video/webm', 'image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml']
where id = 'signal-assets';

-- 2. Uploads nobody used. A creative is uploaded to storage before its analysis starts, so closing the tab (or a failed start)
--    leaves a file no analysis row points at. This lists them: objects shaped <user id>/<upload id>/<file> that are older than the
--    given age and that no signal_assets row names as its storage_path. Frames, logos and anything else are not that shape, so
--    they are never listed. Only the server (service role) may call it, and the cron job does the deleting.
create or replace function public.abandoned_uploads(older_than interval, max_rows integer)
returns table (name text)
language sql
stable
security definer
set search_path = ''
as $$
  select o.name
  from storage.objects o
  where o.bucket_id = 'signal-assets'
    and o.created_at < now() - older_than
    and o.name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[^/]+$'
    and not exists (select 1 from public.signal_assets a where a.storage_path = o.name)
  order by o.created_at
  limit greatest(1, least(max_rows, 1000));
$$;

revoke all on function public.abandoned_uploads(interval, integer) from public, anon, authenticated;
grant execute on function public.abandoned_uploads(interval, integer) to service_role;
