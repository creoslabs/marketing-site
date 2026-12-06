-- Agency workspaces for Signal: organisations with members, clients, share
-- links and campaigns.
--
--   organisations / organisation_members   a workspace and who is in it
--   organisation_invites                   pending invitations (server only)
--   signal_clients                         a client (brand) inside a workspace
--   signal_shares                          revocable read-only report links (server only)
--   signal_assets.org_id / client_id / campaign
--
-- Existing data is kept: every user who already has Signal assets gets a
-- personal workspace containing them, so nothing disappears and nobody has to
-- do anything. Assets are then visible to every member of their workspace
-- instead of only their uploader.
--
-- Writes to the new tables go through the server (service role) after it has
-- checked the caller's role, so these tables only get SELECT policies.
--
-- Run once in the Supabase SQL editor, BEFORE deploying the matching code.
-- Safe to re-run.

-- ---------------------------------------------------------------------
-- Workspaces and membership
-- ---------------------------------------------------------------------
create table if not exists organisations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  -- Storage path of the agency logo (in the signal-assets bucket).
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

-- ---------------------------------------------------------------------
-- Clients and share links
-- ---------------------------------------------------------------------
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

-- ---------------------------------------------------------------------
-- Assets belong to a workspace, and optionally a client and a campaign
-- ---------------------------------------------------------------------
alter table signal_assets add column if not exists org_id uuid references organisations(id) on delete set null;
alter table signal_assets add column if not exists client_id uuid references signal_clients(id) on delete set null;
alter table signal_assets add column if not exists campaign text;

create index if not exists signal_assets_org_idx on signal_assets(org_id);
create index if not exists signal_assets_client_idx on signal_assets(client_id);

-- ---------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------
-- SECURITY DEFINER so a policy on organisation_members can ask "is this
-- person a member?" without that lookup being filtered by the very policy it
-- is part of (which would recurse).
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

-- organisation_invites and signal_shares deliberately have no policies: they
-- hold secrets (invite and share tokens), so only the server can read them.

-- An asset is visible to every member of its workspace. Assets that predate
-- workspaces (org_id still null) stay visible to their uploader.
drop policy if exists "select own assets" on signal_assets;
create policy "select own assets" on signal_assets for select using (
  (org_id is not null and is_org_member(org_id)) or (org_id is null and auth.uid() = user_id)
);

-- The tables hanging off an asset follow whatever the asset policy allows:
-- RLS is applied to signal_assets inside these sub-selects, so a row is
-- visible exactly when its asset is.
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

-- signal_beats arrives with migration 0022; only touch it if it's there.
do $$
begin
  if to_regclass('public.signal_beats') is not null then
    drop policy if exists "select own beats" on signal_beats;
    create policy "select own beats" on signal_beats for select using (
      exists (select 1 from signal_assets a where a.id = asset_id)
    );
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Backfill: a personal workspace for everyone who already has assets
-- ---------------------------------------------------------------------
do $$
declare
  r record;
  new_org uuid;
begin
  for r in select distinct user_id from signal_assets where org_id is null loop
    -- Reuse a workspace they already own if one exists (so re-running is safe).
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
