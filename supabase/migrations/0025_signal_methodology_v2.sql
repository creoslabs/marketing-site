-- Signal methodology v2: campaign objective, executive summary text, richer top
-- fix, analysis cache, and report branding entitlements.
--
-- Every column is nullable or defaulted, and the app falls back when they are
-- missing, so this can be run before or after the code that uses it. Existing
-- analyses keep working: a null methodology_version means "scored under 1.0".

-- ---------------------------------------------------------------------
-- Assets
-- ---------------------------------------------------------------------
alter table signal_assets add column if not exists objective text
  check (objective is null or objective in ('general','awareness','engagement','traffic','leads','sales','retargeting'));
-- sha256 of the uploaded file. Identifies the creative across revisions and,
-- later, links it to an ad in a connected ad account. No media is stored here.
alter table signal_assets add column if not exists content_hash text;
-- How the analysis was produced: methodology and AI versions, whether the AI
-- judgement was reused, how many frames were sampled, how cuts were counted.
alter table signal_assets add column if not exists analysis_meta jsonb;
alter table signal_assets add column if not exists methodology_version text;
-- One or two sentences for the executive summary.
alter table signal_assets add column if not exists assessment text;
-- The top fix: where it applies, what should improve, how much it matters.
alter table signal_assets add column if not exists top_fix_timestamps jsonb;
alter table signal_assets add column if not exists top_fix_benefit text;
alter table signal_assets add column if not exists top_fix_priority text
  check (top_fix_priority is null or top_fix_priority in ('high','medium','low'));

create index if not exists signal_assets_content_hash_idx on signal_assets(content_hash) where content_hash is not null;

-- ---------------------------------------------------------------------
-- Analysis cache
-- ---------------------------------------------------------------------
-- The model's structured answer for a file, so analysing the same file again
-- costs nothing and returns the same result. Scoped to a workspace (or to a
-- person who has none) so one client's work is never served to another, and
-- keyed on the AI version so a changed prompt never serves a stale answer.
create table if not exists signal_analysis_cache (
  id uuid primary key default gen_random_uuid(),
  scope_id uuid not null,
  content_hash text not null,
  ai_version text not null,
  payload jsonb not null,
  created_at timestamptz not null default now(),
  unique (scope_id, content_hash, ai_version)
);

-- Server-side only: row level security on, no policies, so only the service
-- role can read or write it.
alter table signal_analysis_cache enable row level security;

-- ---------------------------------------------------------------------
-- Workspaces: plan and report branding
-- ---------------------------------------------------------------------
-- What the workspace is entitled to. trial and team can export Signal-branded
-- and co-branded reports; agency can also export fully white-labelled ones.
-- Existing workspaces become 'team'; set an agency customer's to 'agency'.
alter table organisations add column if not exists plan text not null default 'team'
  check (plan in ('trial','team','agency'));
-- Report preferences: { mode, accent, footer, contact, name }. The logo itself
-- is organisations.logo_path.
alter table organisations add column if not exists report_branding jsonb;

-- A client's own logo, for reports made for them.
alter table signal_clients add column if not exists logo_path text;
