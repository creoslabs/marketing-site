-- Revision checklist: where each recommendation on a report stands.
-- { "<recommendation id>": "outstanding" | "in_progress" | "resolved" | "dismissed" }
-- Nullable, and the app treats a missing column or value as "outstanding".
alter table signal_assets add column if not exists recommendation_status jsonb;
