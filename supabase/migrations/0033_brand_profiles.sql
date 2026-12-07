-- Brand profiles and brand alignment.
--
-- A brand profile describes a client workspace's brand. A draft (from the website, from documents, or typed) has no authority until a
-- person reviews and approves it; only the approved version is ever used as context for an assessment. Every version is kept.
-- A brand alignment result is stored against the profile version it was made with, so it never silently changes when the profile does.
-- Additive. Safe to run more than once. Reads are for members of the organisation; the server writes.

create table if not exists signal_brand_profiles (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references signal_clients(id) on delete cascade,
  org_id uuid not null references organisations(id) on delete cascade,
  version integer not null,
  status text not null default 'draft' check (status in ('draft', 'approved', 'superseded')),
  website text,
  -- The profile itself: description, products and services, positioning, colours, tone of voice, value propositions, claims, requirements...
  fields jsonb not null default '{}'::jsonb,
  -- Fields that were inferred (from a website or document) and not stated by a person. Cleared when a person edits or confirms the field.
  inferred text[] not null default '{}',
  -- Where each part came from: [{ "kind": "website" | "document" | "manual", "url": "...", "retrieved_at": "..." }]
  sources jsonb not null default '[]'::jsonb,
  created_by uuid references auth.users(id) on delete set null,
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  unique (client_id, version)
);
create index if not exists signal_brand_profiles_client_idx on signal_brand_profiles (client_id, version desc);
-- At most one approved version per workspace.
create unique index if not exists signal_brand_profiles_one_approved on signal_brand_profiles (client_id) where status = 'approved';

create table if not exists signal_brand_documents (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references signal_clients(id) on delete cascade,
  org_id uuid not null references organisations(id) on delete cascade,
  filename text not null,
  -- Only the text is kept (as untrusted data), never the file.
  text_content text not null check (char_length(text_content) <= 40000),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists signal_brand_documents_client_idx on signal_brand_documents (client_id, created_at desc);

create table if not exists signal_brand_alignments (
  id uuid primary key default gen_random_uuid(),
  asset_id uuid not null references signal_assets(id) on delete cascade,
  org_id uuid not null references organisations(id) on delete cascade,
  profile_id uuid not null references signal_brand_profiles(id) on delete cascade,
  result jsonb not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists signal_brand_alignments_asset_idx on signal_brand_alignments (asset_id, created_at desc);

alter table signal_brand_profiles enable row level security;
alter table signal_brand_documents enable row level security;
alter table signal_brand_alignments enable row level security;

do $$ begin
  create policy "members read brand profiles" on signal_brand_profiles for select using (is_org_member(org_id));
exception when duplicate_object then null; end $$;
do $$ begin
  create policy "members read brand documents" on signal_brand_documents for select using (is_org_member(org_id));
exception when duplicate_object then null; end $$;
do $$ begin
  create policy "members read brand alignments" on signal_brand_alignments for select using (is_org_member(org_id));
exception when duplicate_object then null; end $$;
