# Analysis status

There is no review workflow. A creative's life is:

1. Upload it.
2. Read the report and see what needs fixing.
3. Upload a revision (a new analysis linked to the original).
4. When the score and its trade-offs are good enough, **mark the analysis complete**.

`signal_assets.review_status` holds that one decision and has two values: `in_progress` (the default) and `analysis_complete`. It is
a person's call and never set by the AI score. Anyone who can change a creative (member and above) can mark it complete or reopen it.
There are no reviewers, no approval step and no admin gate.

Where it shows:

- **Report** (`/signal/report/[id]`): a "Mark analysis complete" button beside Upload revision, Share and Export. Once marked, the
  header line reads "Analysis complete" and the button becomes "Reopen analysis". The Figma file does not draw this control; it is
  logged in `.claude/skills/signal-design/references/discrepancies-and-open-decisions.md`.
- **Overview** (`/signal/dashboard`): "Need revision" counts creatives under 70 that are not marked complete; an "Analysis complete"
  tile counts the ones that are. The attention list leaves out anything marked complete.
- **Workspaces overview**: an "Analysis complete" count per workspace and a "Analyses completed" activity series.

## Migration 0036

`supabase/migrations/0036_analysis_status.sql` replaces the eight old values with the two above:

| Old value | New value |
|---|---|
| `approved_for_testing`, `analysis_complete` | `analysis_complete` |
| everything else (`assessment_complete`, `revision_required`, `awaiting_revised`, `ready_for_review`, `uploaded`, `analysing`, `archived`) | `in_progress` |

`assessment_complete` was the old default and only meant the AI had finished, so it does not count as signed off. Nothing is deleted:
`reviewer_id`, the history table, notes, tags and classification corrections stay as they were.

Run it before or with the release. Until it has run, the app reads the old values as their new meaning (`normaliseStatus`), but
saving "analysis complete" fails against the old check constraint.

## Not shown anywhere in the live app

`LibraryGrid`, the bulk status menu, the Review panel (`report-review.tsx`) and the older `static-report` / `video-report` are not
rendered by any live route (the Figma rebuild replaced them; see RP-8 and LB-5 to LB-8 in `docs/signal-figma-removals.md`). They were
moved to the two-value model so they stay consistent if they come back.
