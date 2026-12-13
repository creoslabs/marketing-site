-- Placement-specific analysis (methodology 2.3.0, docs/signal-methodology-2.3.md). Additive and optional; safe to run more than once,
-- and safe to run before or after 0039 to 0041. Nothing existing is rewritten: earlier analyses keep their placements, scores and
-- methodology version exactly as stored.
--
-- 1. The placements a person chose for an analysis, and how well the measured file suited each when it was analysed:
--      { "version": 1, "selected": [...], "suitability": { "<placement>": { "level": "recommended" | "adapt" | "unsupported",
--        "reasons": [...] } }, "detected": { "format", "width", "height", "durationSeconds" } }
--    Null for analyses made before 2.3.0, whose placements came with the platform card rather than from a choice. The app writes the
--    same record into analysis_meta.placements, so it works before this migration is run; this column makes it queryable.
alter table signal_assets add column if not exists placement_selection jsonb;
comment on column signal_assets.placement_selection is
  'Placements chosen for the analysis and each one''s suitability for the measured file (methodology 2.3.0+). Null before 2.3.0.';

-- 2. Comparison and benchmark eligibility read the assessed placements (signal_assets.platforms, which from 2.3.0 holds exactly the
--    chosen placements) together with the objective and the methodology version. An index for "analyses assessed for this placement".
create index if not exists signal_assets_platforms_gin on signal_assets using gin (platforms);
