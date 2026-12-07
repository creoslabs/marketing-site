-- Library, review workflow and classification.
--
-- Everything here is additive. No existing row is changed: new columns are nullable or take a default
-- that matches how the app already treated an asset (an analysed creative is "assessment complete"),
-- and no historical score, finding or recommendation is touched. Safe to run more than once.
--
-- Reads go through row-level security (members of the organisation). Writes are made by the server with the
-- service role after it has checked the person's role and that the asset belongs to their organisation,
-- the same way every other Signal write works.

-- ---------------------------------------------------------------------------
-- Assets
-- ---------------------------------------------------------------------------

-- Review: where the creative stands in a human review. Distinct from the AI assessment.
alter table signal_assets add column if not exists review_status text not null default 'assessment_complete';
alter table signal_assets add column if not exists reviewer_id uuid references auth.users(id) on delete set null;

do $$ begin
  alter table signal_assets add constraint signal_assets_review_status_check check (review_status in (
    'uploaded', 'analysing', 'assessment_complete', 'revision_required', 'awaiting_revised',
    'ready_for_review', 'approved_for_testing', 'archived'
  ));
exception when duplicate_object then null; end $$;

-- The two parts of the readiness score, kept so the library can show and sort them without
-- re-deriving every asset. Null for analyses made before this migration: they are shown as unavailable, not recomputed.
alter table signal_assets add column if not exists strategic_score integer;
alter table signal_assets add column if not exists technical_score integer;

-- Removed from the library without deleting anything.
alter table signal_assets add column if not exists archived_at timestamptz;

-- Revisions of one creative idea (V1, V2, V3). `revision_of` stays the link between a revision and its parent.
alter table signal_assets add column if not exists concept_id uuid;
alter table signal_assets add column if not exists version_label text;

create index if not exists signal_assets_org_client_created_idx on signal_assets (org_id, client_id, created_at desc);
create index if not exists signal_assets_org_review_idx on signal_assets (org_id, review_status) where archived_at is null;
create index if not exists signal_assets_concept_idx on signal_assets (concept_id) where concept_id is not null;

-- ---------------------------------------------------------------------------
-- Review history, notes, tags
-- ---------------------------------------------------------------------------

create table if not exists signal_review_events (
  id uuid primary key default gen_random_uuid(),
  asset_id uuid not null references signal_assets(id) on delete cascade,
  org_id uuid references organisations(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  kind text not null default 'status' check (kind in ('status', 'reviewer', 'approval')),
  from_value text,
  to_value text,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists signal_review_events_asset_idx on signal_review_events (asset_id, created_at desc);

create table if not exists signal_asset_notes (
  id uuid primary key default gen_random_uuid(),
  asset_id uuid not null references signal_assets(id) on delete cascade,
  org_id uuid references organisations(id) on delete cascade,
  author_id uuid references auth.users(id) on delete set null,
  body text not null check (char_length(body) between 1 and 4000),
  -- Internal notes never appear on a shared report or PDF unless someone selects them.
  internal boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists signal_asset_notes_asset_idx on signal_asset_notes (asset_id, created_at desc);

create table if not exists signal_asset_tags (
  asset_id uuid not null references signal_assets(id) on delete cascade,
  org_id uuid references organisations(id) on delete cascade,
  tag text not null check (char_length(tag) between 1 and 40),
  created_at timestamptz not null default now(),
  primary key (asset_id, tag)
);
create index if not exists signal_asset_tags_org_tag_idx on signal_asset_tags (org_id, tag);

-- ---------------------------------------------------------------------------
-- Classification corrections
-- ---------------------------------------------------------------------------

-- What the analysis inferred is stored with the analysis (analysis_meta.classification) and is never edited. A person's
-- correction is stored here, per dimension, and wins when both exist. The inferred value stays visible.
create table if not exists signal_classification_overrides (
  asset_id uuid not null references signal_assets(id) on delete cascade,
  org_id uuid references organisations(id) on delete cascade,
  dimension text not null check (char_length(dimension) between 1 and 40),
  value text,
  set_by uuid references auth.users(id) on delete set null,
  set_at timestamptz not null default now(),
  primary key (asset_id, dimension)
);

-- ---------------------------------------------------------------------------
-- Row-level security: members of the organisation can read; the server writes.
-- ---------------------------------------------------------------------------

alter table signal_review_events enable row level security;
alter table signal_asset_notes enable row level security;
alter table signal_asset_tags enable row level security;
alter table signal_classification_overrides enable row level security;

do $$ begin
  create policy "members read review events" on signal_review_events for select using (org_id is not null and is_org_member(org_id));
exception when duplicate_object then null; end $$;
do $$ begin
  create policy "members read asset notes" on signal_asset_notes for select using (org_id is not null and is_org_member(org_id));
exception when duplicate_object then null; end $$;
do $$ begin
  create policy "members read asset tags" on signal_asset_tags for select using (org_id is not null and is_org_member(org_id));
exception when duplicate_object then null; end $$;
do $$ begin
  create policy "members read classification overrides" on signal_classification_overrides for select using (org_id is not null and is_org_member(org_id));
exception when duplicate_object then null; end $$;
