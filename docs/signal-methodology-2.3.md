# Signal methodology 2.3.0: placement-specific analysis

2.3.0 changes **what a creative is assessed against**, not how a check is judged. Analyses made under 2.2.0 and earlier are read
exactly as before: every rule below is gated on `versionAtLeast(version, "2.3.0")` (`PLACEMENTS_SINCE`), and nothing stored is
rewritten or recalculated.

## The problem it fixes
Before 2.3.0 a platform card stood for every placement Signal knew on that platform: YouTube meant In-Stream, Demand Gen and Shorts,
Meta meant Reels, Stories and Feed. A 16:9 testimonial meant for YouTube In-Stream was also scored for Shorts (and for Demand Gen,
which is a campaign type, not a placement), so its findings and recommendations included requirements it was never meant to meet.

## What changed
1. **Placements are chosen, one by one** (`src/app/signal/placements.ts`). Only the chosen placements are assessed: technical
   requirements, best-practice checks, aspect-ratio and duration suitability, safe zone, recommendations, per-placement readiness
   and the overall readiness. Nothing is assessed, penalised or mentioned for a placement that was not chosen
   (`src/lib/signal/placement-pipeline.test.ts` proves it for a 16:9 YouTube In-Stream video).
2. **Placements offered**: Facebook Feed, Instagram Feed, Facebook Stories, Instagram Stories, Facebook Reels, Instagram Reels
   (grouped Feeds / Stories / Reels, chosen individually); TikTok For You feed (In-Feed); YouTube In-Stream, In-Feed and Shorts.
   Demand Gen (a campaign type) and Spark Ads (an ad format) are not placements and are not offered. The combined values ("Meta",
   "Meta Stories", "Meta Feed"), "YouTube Demand Gen", Snapchat and Pinterest stay readable for earlier analyses only.
3. **Requirements re-read from official pages on 2026-12-13** (`specs.ts`; sources and reading notes in `docs/signal-placements.md`).
   Mandatory requirements (stated limits) are enforced as technical checks; recommended practice stays strategic guidance and is
   never a failure; where an official page states nothing, or two official pages disagree, the check is "Unable to verify" and the
   reason is shown. Earlier analyses keep the requirements they were assessed against (`LEGACY_SPECS`, `specFor(platform, version)`):
   for example Shorts was 6 to 60 seconds under 2.2.0 and is "up to 3 minutes, only the first 60 seconds play" under 2.3.0.
4. **Safe zone in the placement's frame, only where the platform says how it shows another shape.** Google says a horizontal
   video in Shorts is served with blurred bars above and below, so its clearance is measured in the Shorts frame (the bars count).
   Where no official page says how a shape is shown, the clearance stays measured against the creative's own frame, as before, and
   the preview says the treatment is not published. The creative is never drawn stretched or cropped.
5. **Overall readiness = the average of the chosen placements' readiness**, each counting equally (`overallReadinessOf`). Its two
   parts are averaged the same way; the technical part over the placements where something could be verified, and null when nothing
   could be verified anywhere. One placement: that placement's own numbers, exactly as before. Equal weighting is a stated
   assumption: Signal is not told how spend or delivery is split between placements. Before 2.3.0 the headline was the first
   placement's score; those analyses keep it.
6. **Critical issues** in a multi-placement analysis count a failing check once however many placements share it.

7. **Several platforms in one analysis (from 2026-12-14, no version change).** The analyse route no longer requires the chosen
   placements to come from one platform: a 9:16 video can be assessed for Meta's Stories and Reels, YouTube Shorts and TikTok's For
   You feed at once. Nothing about how a placement is scored changed: the model reads the file once (the frames already cover the
   longest hook window chosen), each placement gets its own result, and the headline is their equal-weight average (rule 5). It is
   still one analysis. The library files it under every platform it was assessed for.

## What is saved
- `signal_assets.platforms`: exactly the chosen placements (from 2.3.0).
- `analysis_meta.placements` and, once migration `0042` is applied, `signal_assets.placement_selection`: the chosen placements and
  how well the measured file suited each when it was analysed (recommended / may need adapting / not supported, with reasons).
- `analysis_meta.overall`: whether the headline is an average or the one placement's score.
- `signal_platform_scores`: each placement's own stored score (as before). From 2.3.0 the first placement's own score is read from
  its row, because the asset's headline is the average.

## Suitability (before anything is analysed)
From the file's own facts (media type, width, height, length), per placement:
- **Recommended**: the media type runs there, nothing breaks a stated requirement, and the shape is one the platform recommends.
- **May need adapting**: assessable, but it breaks a stated requirement, is not a recommended shape, or plays cut short (Shorts past
  60 seconds). A person may still choose it; the analysis says how much it costs.
- **Not supported**: the placement does not run this media type (a still image on TikTok In-Feed or YouTube), or Signal does not
  assess it there (a carousel outside Meta's feeds; see "Carousels" in `docs/signal-placements.md`). It cannot be chosen, and the
  analyse route refuses it.
Signal pre-selects the placements every waiting file suits; at least one confirmed placement is required before a run.

## Eligibility for comparison and benchmarks
Scores are set against each other only when they share the scoring method, the campaign objective and the set of assessed
placements: Compare (already), the report's and PDF's benchmark (`comparablePeers`), Insights cohorts and revision results (keyed by
the placement set from 2.3.0), and Benchmarks' per-placement medians (a 2.3.0 average of several placements belongs to none of them
and is left out).

## Revisions of earlier analyses
A revision uploaded from a pre-2.3.0 report is assessed for today's equivalents of its original's placements: the combined Meta
placements become their Facebook and Instagram placements; Demand Gen, Snapchat and Pinterest have none and are dropped. The two are
then scored under different methods, so Compare and Insights say they cannot be compared rather than showing a difference.
