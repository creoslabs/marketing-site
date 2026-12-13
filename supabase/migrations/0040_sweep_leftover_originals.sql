-- Never keep a creative's original file once nothing needs it. Safe to run more than once.
--
-- A video's original is deleted as soon as its frames are saved (run-analysis.ts), and a run that fails for good now deletes its
-- upload straight away. This widens the daily cleanup (public.abandoned_uploads, from 0039) so it also sweeps what slipped
-- through: originals left behind by older failures, a crash that never reached the delete, or a delete that errored.
--
-- Listed, when older than the given age and shaped <user id>/<upload id>/<file>:
--   - files no signal_assets row names, and
--   - files whose every row is a finished video (its frames are the record) or a run that failed with no retry queued.
-- Never listed: a still image from a finished analysis (that file is the report's image), anything still processing, anything with a
-- retry queued, frames, and logos.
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
    and not exists (
      select 1 from public.signal_assets a
      where a.storage_path = o.name
        and not (
          (a.format = 'video' and a.status = 'done')
          or (a.status = 'failed' and a.retry_after is null)
        )
    )
  order by o.created_at
  limit greatest(1, least(max_rows, 1000));
$$;

revoke all on function public.abandoned_uploads(interval, integer) from public, anon, authenticated;
grant execute on function public.abandoned_uploads(interval, integer) to service_role;
