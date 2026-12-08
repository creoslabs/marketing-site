# Migrations 0032 to 0034: readiness note

All three are additive and idempotent (`if not exists`, guarded constraints and policies). None rewrites, deletes or recomputes an
existing row, score, finding or recommendation. This note is written from the SQL in `supabase/migrations`; it is not a record of
any environment's state (see "Verifying an environment").

## Order and dependencies
Run in order: 0032, then 0033, then 0034. They depend on earlier migrations, not on one another, except that
0034's classification backfill is only useful once 0032 exists. Prerequisites: 0024 (organisations, `signal_clients`, `is_org_member`),
0028 to 0031 (plans and entitlements), and `signal_assets` / `signal_review_events` as created earlier.

| | 0032 library, review, classification | 0033 brand profiles | 0034 names and backfill |
|---|---|---|---|
| Purpose | Human review status and reviewer, stored strategic and technical scores, archive, revision grouping, review events, notes, tags, classification corrections | Versioned brand profiles (draft, approved, superseded), extracted document text, brand alignment results | Editable display name, backfilled classifications kept apart from the analysis record |
| Changes to existing tables | `signal_assets`: `review_status` (default `assessment_complete`), `reviewer_id`, `strategic_score`, `technical_score`, `archived_at`, `concept_id`, `version_label`; check constraint on `review_status`; 3 indexes | none | `signal_assets.display_name` (nullable, 1 to 120 characters) |
| New tables | `signal_review_events`, `signal_asset_notes`, `signal_asset_tags`, `signal_classification_overrides` | `signal_brand_profiles` (one approved per client), `signal_brand_documents`, `signal_brand_alignments` | `signal_asset_classifications` |
| Security | RLS on, members read via `is_org_member`; writes by the server with the service role after role and organisation checks | same | same |
| Existing data | Every existing asset reads as "assessment complete"; scores null, shown as unavailable and not recomputed | none | none |

## Backwards compatibility
- The application reads each new column defensively: a database without 0032 or 0034 falls back (no display name, no review status, no
  backfill) instead of failing. 0033's pages show a "database update needed" notice and refuse writes until it exists.
- Historical analyses keep their stored score and methodology version. The new context correction is stored inside the existing
  `analysis_meta` jsonb (`contextCorrection`) and needs no migration.

## Rollback and recovery
- No migration is destructive, so nothing needs restoring to run them. To reverse one, the safe route is to stop using the feature
  (the app tolerates absence) and leave the columns and tables in place. Dropping them discards review history, notes, tags,
  corrections, brand profiles and backfilled classifications, which cannot be regenerated from the analysis.
- Take a database backup or snapshot before applying to production, as for any schema change. Apply to a staging copy first and
  run `scratchpad/pgtest/mig4.mjs`-style checks (PGlite, 0001 to 0034) against it.
- A failed run is safe to repeat.

## Verifying an environment
Not done here: this environment has no database. Through the normal deployment process, in staging first:
1. Run 0032, 0033, 0034 in order.
2. Confirm: `select column_name from information_schema.columns where table_name = 'signal_assets' and column_name in ('review_status','reviewer_id','strategic_score','technical_score','archived_at','concept_id','version_label','display_name');` returns eight rows.
3. Confirm the eight new tables exist and RLS is enabled (`select relname, relrowsecurity from pg_class where relname like 'signal_%'`).
4. Open a pre-0032 report: it must render with its original score, status "assessment complete" and no errors.

## Local evidence
The PGlite migration test applies every migration 0001 to 0034 on a fresh database and exercises RLS for the new tables
(members read their organisation only, deleting an asset removes its notes, tags and backfilled classification, an empty display name is refused).
It passes. It is a test of the SQL, not of any deployed database.
