-- Onboarding and people.
--  * profiles: one row per person, holding their display name and when they
--    accepted the terms (and which version).
--  * organisations.onboarded_at: set when an owner finishes the welcome setup.
--  * organisations.onboarding_dismissed_at: set when they hide the checklist.
-- Safe to run more than once.

create table if not exists profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  terms_accepted_at timestamptz,
  terms_version text,
  created_at timestamptz not null default now()
);

alter table profiles enable row level security;

drop policy if exists "profiles read own" on profiles;
create policy "profiles read own" on profiles for select using (auth.uid() = user_id);
-- Writes go through the service role (terms acceptance should not be forgeable
-- from the browser), so there is deliberately no insert/update policy.

-- Existing people: a profile each, name taken from sign-up metadata when present.
insert into profiles (user_id, display_name)
select u.id, nullif(trim(u.raw_user_meta_data ->> 'full_name'), '')
from auth.users u
on conflict (user_id) do nothing;

alter table organisations add column if not exists onboarded_at timestamptz;
alter table organisations add column if not exists onboarding_dismissed_at timestamptz;

-- Accounts that already exist are not sent through the welcome flow.
update organisations set onboarded_at = coalesce(onboarded_at, now()) where onboarded_at is null;
