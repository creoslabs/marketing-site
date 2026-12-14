# Signal scoring methodology, v2.0.0

Code: `src/app/signal/methodology.ts` (weights and rules), `specs.ts` (platform requirements). Pure and deterministic: the same inputs always give the same output.

## Two kinds of result, kept apart

| | Technical requirements | Strategic best practice |
|---|---|---|
| What | Facts measured from the file, checked against a platform's published spec | Judgement about how likely the creative is to work |
| Statuses | Pass, Fail, Not applicable, Unable to verify | Strong, Opportunity, Weak, Not applicable, Unable to verify |
| Can it "fail"? | Only when a requirement confirmed on an official page is objectively not met | Never definitively. Weak is a judgement; length and ratio can only be Opportunity |

Currently technical: aspect ratio, minimum resolution, video length limits. Everything else is strategic (hook timing, cut pace, safe zone, product and message clarity, sound-off, craft, platform fit).

## Where a number came from

Every strategic result carries a provenance: **measured** (read from the file by code: audio onset, cuts counted by scene detection, dimensions), **sampled** (the AI read the sampled frames: reported as "N of M sampled frames", never a percentage of runtime), **ai** (AI judgement), **guideline** (compared with a Signal guideline that is advice, not a platform rule: safe zones, ideal length).

## Readiness score

`readiness = 0.75 × strategic + 0.25 × technical pass rate` (strategic only if no technical check could be verified).
Strategic = weighted mean of Strong 1 / Opportunity 0.5 / Weak 0, excluding Not applicable and Unable to verify.

Objective weights (strategic categories; technical checks are never re-weighted):

| Objective | Hook | Message | Product | Pacing | Sound-off | Craft | Platform fit |
|---|---|---|---|---|---|---|---|
| General | 1 | 1 | 1 | 1 | 1 | 1 | 1 |
| Awareness | 1.5 | 1 | .75 | 1.25 | 1 | 1.25 | 1 |
| Engagement | 1.5 | .75 | .5 | 1.5 | 1 | 1.5 | 1 |
| Traffic | 1.25 | 1.5 | 1 | 1 | 1 | .75 | 1 |
| Lead generation | 1 | 1.75 | 1 | .75 | 1 | 1 | 1 |
| Sales | 1.25 | 1.5 | 1.75 | 1 | 1 | .75 | 1 |
| Retargeting | .75 | 1.5 | 1.5 | .75 | 1 | .75 | 1 |

Changing any weight or threshold is a version bump. Assets analysed earlier keep their stored score and are labelled with their method version (1.0.0).

## Consistency

- Cut pace is counted from the file (ffmpeg scene detection, threshold 0.3; dissolves and match cuts are not counted).
- Safe zone is measured per sampled frame and the worst frame is taken in code; the evidence names the moment.
- The model's answer for a file is cached per workspace, keyed on file hash and AI version, so re-analysing returns identical results at no AI cost. The objective only re-weights, so it does not invalidate the cache.
- Narrated findings that claim a failure for something rated Strong are shown as observations.
- A median or percentile needs at least 3 other assets of the same format.

## Platform requirements

Verified against official pages on 2026-12-07 (links in `specs.ts` and in each report): TikTok In-Feed video, Facebook Feed (video and image), Snapchat, YouTube Shorts (video). **Not verified, so reported as Unable to verify:** Meta Reels, Meta Stories, Pinterest, and any static image against TikTok or YouTube. Snapchat's 720×1280 is not enforced because the page does not say whether it is a minimum. Re-check before relying on any value.

## Version 2.1.0

Analyses made from 2026-12-08 onward are scored under 2.1.0: creative applicability, a bounded weight for overlapping text checks, evidence-aware hook checks with measured movement, a new cut detector (counts treated as a minimum), and provisional scores. Earlier analyses keep the rules above unchanged. The full rules, rationale, validation and limits are in [signal-methodology-2.1.md](signal-methodology-2.1.md).

## Version 3.0.0

Built on 2026-12-14 and switched off for new analyses until it is validated: technical compliance as a per-placement gate, creative readiness
= 40% platform suitability + 60% creative strategy, explicit category weights in a versioned config, a cached evidence layer separate from the
contextual assessment, rubric levels scored deterministically, and four classes of findings. 2.x analyses are unchanged. Methodology, storage,
rollout, validation status and limits: [signal-methodology-3.0.md](signal-methodology-3.0.md).
