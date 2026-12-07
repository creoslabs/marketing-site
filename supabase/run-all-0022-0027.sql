-- ===== 0022 =====
alter table signal_assets add column if not exists fix_plan jsonb;

alter table signal_frames add column if not exists momentum int;

create table if not exists signal_beats (
  id uuid primary key default gen_random_uuid(),
  asset_id uuid not null references signal_assets(id) on delete cascade,
  name text not null,
  start_s numeric not null,
  end_s numeric not null,
  score int not null check (score between 0 and 100),
  summary text not null,
  sort_order int not null default 0
);

create index if not exists signal_beats_asset_id_idx on signal_beats(asset_id);

alter table signal_beats enable row level security;

drop policy if exists "select own beats" on signal_beats;
create policy "select own beats" on signal_beats for select using (
  exists (select 1 from signal_assets a where a.id = asset_id and a.user_id = auth.uid())
);

-- ===== 0023 =====
alter table outlier_handles add column if not exists consecutive_failures int not null default 0;
alter table outlier_handles add column if not exists cadence text not null default 'auto';

alter table outlier_handles drop constraint if exists outlier_handles_cadence_check;
alter table outlier_handles add constraint outlier_handles_cadence_check
  check (cadence in ('auto', 'daily', 'weekly'));

alter table outlier_handles drop constraint if exists outlier_handles_status_check;
alter table outlier_handles add constraint outlier_handles_status_check
  check (status in ('active', 'pulling', 'error', 'paused'));

-- ===== 0024 =====
create table if not exists organisations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  logo_path text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists organisation_members (
  org_id uuid not null references organisations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'member', 'viewer')),
  created_at timestamptz not null default now(),
  primary key (org_id, user_id)
);

create index if not exists organisation_members_user_idx on organisation_members(user_id);

create table if not exists organisation_invites (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations(id) on delete cascade,
  email text not null,
  role text not null check (role in ('admin', 'member', 'viewer')),
  token text not null unique,
  invited_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '14 days'),
  accepted_at timestamptz
);

create index if not exists organisation_invites_org_idx on organisation_invites(org_id);

create table if not exists signal_clients (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations(id) on delete cascade,
  name text not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create unique index if not exists signal_clients_org_name_idx on signal_clients(org_id, lower(name));

create table if not exists signal_shares (
  id uuid primary key default gen_random_uuid(),
  token text not null unique,
  asset_id uuid not null references signal_assets(id) on delete cascade,
  org_id uuid references organisations(id) on delete cascade,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  revoked_at timestamptz,
  views int not null default 0,
  last_viewed_at timestamptz
);

create index if not exists signal_shares_asset_idx on signal_shares(asset_id);

alter table signal_assets add column if not exists org_id uuid references organisations(id) on delete set null;
alter table signal_assets add column if not exists client_id uuid references signal_clients(id) on delete set null;
alter table signal_assets add column if not exists campaign text;

create index if not exists signal_assets_org_idx on signal_assets(org_id);
create index if not exists signal_assets_client_idx on signal_assets(client_id);

create or replace function public.is_org_member(p_org uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from organisation_members m
    where m.org_id = p_org and m.user_id = auth.uid()
  );
$$;

alter table organisations enable row level security;
alter table organisation_members enable row level security;
alter table organisation_invites enable row level security;
alter table signal_clients enable row level security;
alter table signal_shares enable row level security;

drop policy if exists "members read org" on organisations;
create policy "members read org" on organisations for select using (is_org_member(id));

drop policy if exists "members read members" on organisation_members;
create policy "members read members" on organisation_members for select using (is_org_member(org_id));

drop policy if exists "members read clients" on signal_clients;
create policy "members read clients" on signal_clients for select using (is_org_member(org_id));

drop policy if exists "select own assets" on signal_assets;
create policy "select own assets" on signal_assets for select using (
  (org_id is not null and is_org_member(org_id)) or (org_id is null and auth.uid() = user_id)
);

drop policy if exists "select own criteria" on signal_criteria;
create policy "select own criteria" on signal_criteria for select using (
  exists (select 1 from signal_assets a where a.id = asset_id)
);

drop policy if exists "select own findings" on signal_findings;
create policy "select own findings" on signal_findings for select using (
  exists (select 1 from signal_assets a where a.id = asset_id)
);

drop policy if exists "select own frames" on signal_frames;
create policy "select own frames" on signal_frames for select using (
  exists (select 1 from signal_assets a where a.id = asset_id)
);

drop policy if exists "select own platform scores" on signal_platform_scores;
create policy "select own platform scores" on signal_platform_scores for select using (
  exists (select 1 from signal_assets a where a.id = asset_id)
);

do $$
begin
  if to_regclass('public.signal_beats') is not null then
    drop policy if exists "select own beats" on signal_beats;
    create policy "select own beats" on signal_beats for select using (
      exists (select 1 from signal_assets a where a.id = asset_id)
    );
  end if;
end $$;

do $$
declare
  r record;
  new_org uuid;
begin
  for r in select distinct user_id from signal_assets where org_id is null loop
    select m.org_id into new_org
    from organisation_members m
    where m.user_id = r.user_id and m.role = 'owner'
    order by m.created_at
    limit 1;

    if new_org is null then
      insert into organisations (name, created_by) values ('My workspace', r.user_id) returning id into new_org;
      insert into organisation_members (org_id, user_id, role) values (new_org, r.user_id, 'owner');
    end if;

    update signal_assets set org_id = new_org where user_id = r.user_id and org_id is null;
  end loop;
end $$;

-- ===== 0025 =====
alter table signal_assets add column if not exists objective text
  check (objective is null or objective in ('general','awareness','engagement','traffic','leads','sales','retargeting'));
alter table signal_assets add column if not exists content_hash text;
alter table signal_assets add column if not exists analysis_meta jsonb;
alter table signal_assets add column if not exists methodology_version text;
alter table signal_assets add column if not exists assessment text;
alter table signal_assets add column if not exists top_fix_timestamps jsonb;
alter table signal_assets add column if not exists top_fix_benefit text;
alter table signal_assets add column if not exists top_fix_priority text
  check (top_fix_priority is null or top_fix_priority in ('high','medium','low'));

create index if not exists signal_assets_content_hash_idx on signal_assets(content_hash) where content_hash is not null;

create table if not exists signal_analysis_cache (
  id uuid primary key default gen_random_uuid(),
  scope_id uuid not null,
  content_hash text not null,
  ai_version text not null,
  payload jsonb not null,
  created_at timestamptz not null default now(),
  unique (scope_id, content_hash, ai_version)
);

alter table signal_analysis_cache enable row level security;

alter table organisations add column if not exists plan text not null default 'team'
  check (plan in ('trial','team','agency'));
alter table organisations add column if not exists report_branding jsonb;

alter table signal_clients add column if not exists logo_path text;

-- ===== 0026 =====
alter table signal_assets add column if not exists recommendation_status jsonb;

-- ===== 0027 =====
create table if not exists customer_invites (
  id uuid primary key default gen_random_uuid(),
  token text not null unique,
  email text not null,
  plan text not null default 'trial' check (plan in ('trial','team','agency')),
  workspace_name text,
  note text,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  accepted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists customer_invites_email_idx on customer_invites(lower(email));
alter table customer_invites enable row level security;

alter table organisations add column if not exists monthly_analysis_limit integer
  check (monthly_analysis_limit is null or monthly_analysis_limit >= 0);

create index if not exists signal_assets_org_created_idx on signal_assets(org_id, created_at desc);
