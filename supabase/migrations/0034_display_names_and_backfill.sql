-- Editable creative names, and classification of earlier creative.
--
-- A display name lets a team call a creative what they like without losing the original file name, which stays as it was. A
-- backfilled classification is kept in its own table, so an earlier analysis record is never edited: the library reads the
-- classification stored with the analysis first, and this one only when the analysis has none. Additive. Safe to run more than once.

alter table signal_assets add column if not exists display_name text;

do $$ begin
  alter table signal_assets add constraint signal_assets_display_name_len check (display_name is null or char_length(display_name) between 1 and 120);
exception when duplicate_object then null; end $$;

create table if not exists signal_asset_classifications (
  asset_id uuid primary key references signal_assets(id) on delete cascade,
  org_id uuid not null references organisations(id) on delete cascade,
  classification jsonb not null,
  taxonomy_version integer not null default 1,
  -- How many frames the model looked at, so a thin result can be told from a full one.
  frames_used integer,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists signal_asset_classifications_org_idx on signal_asset_classifications (org_id);

alter table signal_asset_classifications enable row level security;
do $$ begin
  create policy "members read asset classifications" on signal_asset_classifications for select using (is_org_member(org_id));
exception when duplicate_object then null; end $$;
