-- Outlier: per-handle pull cadence and automatic pausing of failing handles.
--
-- cadence: how often the scheduled pull re-scrapes this handle. 'auto' (the
-- default) pulls daily when the creator is posting a lot and weekly when
-- they're quiet; 'daily' and 'weekly' force one or the other.
--
-- consecutive_failures / status = 'paused': a handle that fails several pulls
-- in a row (private, renamed, deleted) is paused instead of being re-scraped
-- every day. A manual pull resumes it.
--
-- Run once in the Supabase SQL editor. Pulls keep working without it — the
-- new behaviour just stays off until it has run.

alter table outlier_handles add column if not exists consecutive_failures int not null default 0;
alter table outlier_handles add column if not exists cadence text not null default 'auto';

alter table outlier_handles drop constraint if exists outlier_handles_cadence_check;
alter table outlier_handles add constraint outlier_handles_cadence_check
  check (cadence in ('auto', 'daily', 'weekly'));

alter table outlier_handles drop constraint if exists outlier_handles_status_check;
alter table outlier_handles add constraint outlier_handles_status_check
  check (status in ('active', 'pulling', 'error', 'paused'));
