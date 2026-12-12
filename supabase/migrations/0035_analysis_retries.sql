-- Automatic re-runs of analyses that failed for a reason that is likely to pass on a second try.
--
-- Additive and safe to run more than once. No existing row changes: a failed run keeps its status and message,
-- and these columns are only filled for runs that fail from now on. The app reads and writes them defensively, so
-- until this is applied failed runs simply behave as they did (the person retries by hand).

-- How many times this upload has been analysed (1 = the first run), when the next automatic try is due, and a
-- coarse class of the failure (timeout, provider, download...) that decides whether another try is worth it.
alter table signal_assets add column if not exists attempts integer not null default 1;
alter table signal_assets add column if not exists retry_after timestamptz;
alter table signal_assets add column if not exists error_class text;

-- The retry job looks for failed runs that are due. Partial, so it stays tiny.
create index if not exists signal_assets_retry_due_idx on signal_assets (retry_after) where status = 'failed' and retry_after is not null;
