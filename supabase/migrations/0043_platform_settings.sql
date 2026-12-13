-- Platform-wide switches the operator sets from the admin panel (Admin > Outlier). The first is "pause Outlier pulls": while it is on, no
-- scheduled or manual pull fetches posts from Apify (the paid scrape). Additive; safe to run more than once. Read and written only by the server
-- (service role), so row-level security is on with no policies: nothing in the browser can read or change it.
create table if not exists platform_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
alter table platform_settings enable row level security;
comment on table platform_settings is 'Operator switches, server-only. outlier_pulls_paused: { "paused": boolean, "note": string | null }.';
