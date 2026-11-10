-- Signal: beat-by-beat scoring and a concrete fix plan.
--
-- A video ad is split into consecutive beats (hook, problem, demonstration,
-- proof, offer, call to action), each scored on how well it does its job.
-- Every sampled keyframe also carries a "momentum" estimate — Signal's read
-- of how well that moment holds a viewer. It is a judgement from the frame,
-- not measured retention, and the report says so.
--
-- fix_plan holds the concrete edits and alternative hook / CTA lines the
-- analysis wrote alongside the top fix.
--
-- Run once in the Supabase SQL editor. Analysis keeps working without it —
-- the new data is simply not saved until this has run.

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

-- Only ever written by the server (service role) during analysis, same as
-- signal_criteria / signal_findings — no client insert policy.
