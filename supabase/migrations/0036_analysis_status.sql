-- One decision instead of a review pipeline: a creative is "in progress" until a person marks its analysis complete.
--
-- signal_assets.review_status had eight values (uploaded, analysing, assessment_complete, revision_required, awaiting_revised,
-- ready_for_review, approved_for_testing, archived). It now has two: in_progress and analysis_complete.
--
-- What happens to existing rows:
--   approved_for_testing  -> analysis_complete   (a person had signed it off)
--   every other value     -> in_progress          (the old default, assessment_complete, only meant the AI had finished)
--
-- Nothing else is removed. reviewer_id, signal_review_events (including old reviewer and approval events), notes, tags and
-- classification overrides stay as they are; the app simply no longer writes or shows reviewers or approvals.
--
-- Run this before (or with) the release that sets the new values. The app reads the old values as their new meaning until then,
-- but cannot save "analysis complete" while the old check constraint is in place. Safe to run more than once.

alter table signal_assets drop constraint if exists signal_assets_review_status_check;

update signal_assets
set review_status = case when review_status in ('approved_for_testing', 'analysis_complete') then 'analysis_complete' else 'in_progress' end
where review_status is distinct from case when review_status in ('approved_for_testing', 'analysis_complete') then 'analysis_complete' else 'in_progress' end;

alter table signal_assets alter column review_status set default 'in_progress';

alter table signal_assets add constraint signal_assets_review_status_check check (review_status in ('in_progress', 'analysis_complete'));
