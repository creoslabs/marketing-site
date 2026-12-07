-- Invite-only accounts, and per-workspace usage limits.

-- ---------------------------------------------------------------------
-- Customer invites
-- ---------------------------------------------------------------------
-- A platform invitation, created by the operator (see scripts/invite-customer.ts)
-- for one email address. Whoever holds the link can create their account and a
-- brand-new workspace of their own with the plan named here. They are never added
-- to the operator's workspace. Server-side only: row level security is on with
-- no policies, so only the service role can read or write it.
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

-- ---------------------------------------------------------------------
-- Usage limits
-- ---------------------------------------------------------------------
-- Analyses a workspace may run per calendar month (UTC). Null means the plan's
-- default (see src/lib/signal/usage.ts); set it to give one workspace more or
-- less. Usage itself is counted from signal_assets, so nothing else is stored.
alter table organisations add column if not exists monthly_analysis_limit integer
  check (monthly_analysis_limit is null or monthly_analysis_limit >= 0);

create index if not exists signal_assets_org_created_idx on signal_assets(org_id, created_at desc);
