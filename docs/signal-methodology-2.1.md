# Signal scoring methodology 2.1.0

Approved corrections B1 to B4 from `docs/signal-engine-audit.md`. Everything below was measured in this repository on 2026-12-08. Nothing is deployed. Items that could not be measured say so.

## Changelog (2.0.0 to 2.1.0)

| Area | Change |
|---|---|
| B1 | Creative context is recorded (what is promoted, how it is made). Rules in code decide which criteria apply; inapplicable criteria are Not applicable with a stated reason and leave the denominator. Where an equivalent exists (service, role or workplace, event, brand) the criterion is kept and read as that. |
| B1 | Scores are shown as **Provisional** when too little was assessed or too little applies. |
| B2 | Four overlapping text/communication checks share one bounded weight (formula below). Each stays a separate finding. Opening message clarity is not in the group. |
| B3 | Evidence-aware hook checks: confirmed presence, not observed (dense frames), insufficient evidence, unable to verify, not applicable are distinct. Absent face, movement or text can be at most an Opportunity. Wording is "First observed at 0:05 in the sampled frames". |
| B3 | Movement is measured between consecutive frames, not read from a still. A message probably carried by speech is Unable to verify, not Weak. |
| B3 | Frames are placed densely through the hook window (see audit A2). |
| B4 | Cut detection replaced (structure + colour + region change on small frames, flash suppression). Cut counts remain a minimum: only a fast pace is scored, a slower one is Unable to verify, until validated on representative footage. |
| Versioning | New analyses are 2.1.0. Analyses made under 2.0.0 and 1.0.0 are read under their own rules, unchanged. Benchmarks compare only within a method. Prompt version 5. |

Historical analyses: nothing stored was modified or recalculated. An older analysis renders exactly as before (tested: the Nicole fixture reads 65 under 2.0.0 before and after). To see an asset under 2.1.0, upload the original file as a revision; the original analysis stays.

## B1. Root cause and rules

Root cause: `methodology.ts` never produced Not applicable for a strategic criterion, the model's verdict enum had no N/A, and nothing recorded what the creative was. Every creative was scored against the same product-centred list.

The model now reports facts only (`creativeContext`: creative type, offering, how it is made, a short label, the basis). **Rules in `src/lib/signal/applicability.ts` decide what follows**; the model never sets a criterion aside.

| Criterion | Rule |
|---|---|
| Product first appearance | Always applies. Read as: product (physical product, software), service first shown, role or workplace first shown, brand first appearance, event first shown, subject first shown. |
| Product visible duration | Not applicable only when the creative promotes only a brand, or shares information with no offering (reason stated; brand first appearance is still assessed). Otherwise read as the offering kept in view. |
| Product framing and legibility (static) | Always applies, read as the offering. |
| Hook window face detected | Not applicable for animation or graphics, screen recordings and product-only creative. Applies to people-led or mixed. |
| Message clarity, sound-off, text coverage and legibility, safe zone, duration, aspect ratio, resolution | Always apply. |

There is no direct-response CTA criterion, so awareness creative is not penalised for one; CTAs appear in recommendations only when the objective is an action (earlier work, tested).

Statuses are distinct: assessed (Strong/Opportunity/Weak), Not applicable (with rationale), Unable to verify (applies, evidence could not settle it, carries no weight), and Insufficient evidence (stated within Unable to verify, with the gap). Not applicable is never used for a weakness: a recruitment ad's weak "role first shown" stays weak (tested).

Normalisation: Not applicable and Unable to verify are excluded from the weighted mean, so remaining checks are re-weighted in proportion. To stop that inflating a score, the score is **Provisional** when fewer than 4 strategic checks were assessed, when fewer than 60% of the checks that apply were assessed, or when 70% or fewer of the standard checks apply. The reasons are shown in the app and the PDF. The score itself is not changed by this, and is never presented without the qualification.

Not done: user-supplied creative type, business type, audience and brand context. Signal has no fields for them yet; the context is read from the creative alone. This is the main limit of B1.

## B2. Root cause, weighting, sensitivity

Root cause: weights were per criterion (the category's weight), so five closely related text checks together carried 31% to 35% of strategic weight. The four that largely measure "can this be understood without sound" are In the group; message clarity can come from picture and speech and is separate.

Group (communication): On-screen text coverage, Sound-off redundancy, Text legibility and hold time, Hook window text on screen.

Weight rule: n related checks, each pair correlated by ρ, carry `n / (1 + (n - 1) ρ)` independent checks' worth of information. Each assessed member's weight is multiplied by `1 / (1 + (n - 1) ρ)`. ρ = 0.6 is **an assumption**, not an estimate: the members track one property, set between the plausible 0.4 and 0.8, and to be re-estimated from human-rated data.

| Members assessed | Weight each at ρ = 0.4 / 0.6 / 0.8 | Group total |
|---|---|---|
| 1 | 1.000 | 1.00 |
| 2 | 0.714 / 0.625 / 0.556 | 1.43 / 1.25 / 1.11 |
| 3 | 0.556 / 0.455 / 0.385 | 1.67 / 1.36 / 1.15 |
| 4 | 0.455 / 0.357 / 0.294 | 1.82 / 1.43 / 1.18 |

Sensitivity (readiness, all other checks passing, audio and platform fit clean):

| Change | 2.0.0 | 2.1.0 |
|---|---|---|
| Only text coverage fails (General) | 100 to 96 | 100 to 98 |
| All four text checks fail (General / Leads / Sales) | 81 / 82 / 84 | 93 / 93 / 94 |
| Message clarity fails alone | full weight 1 | full weight 1 (unchanged) |

The penalty for the four related failures falls from 19 points to 7 (General), and still falls with each added failure. On the Nicole structure, fixing all four text checks is worth +15 under 2.0.0 and +7 under 2.1.0. Captions still matter; they are no longer counted four times. Failing captions does not make the message-clarity check fail (tested).

**Not changed, still open (B2b).** Because weight is per criterion, a category with more criteria dominates regardless of its objective weight. Standard video checks per category: Hook 4, Craft 3, Platform fit 3, Product 2, Sound-off 2, Message 1, Pacing 1. Under General, Hook is 25% of the score and Message 6%; the objective weights adjust within that, so "Message counts for more" under Leads moves it from 6% to about 11%. Giving each category an equal share would make single criteria such as pace carry 14% each, which is large while pace cannot be verified. That is a wider change than B2 and needs a decision and a validation run.

## B3. Root cause and classification

Root cause: the model reported hook times as unconstrained numbers read from frames up to 5 s apart; "not seen" meant Fail; motion was inferred from stills.

| Situation | Classification |
|---|---|
| Seen in a sampled frame inside the window | Confirmed presence (Strong or Opportunity by how early) |
| Not seen in any frame, frames at most 1 s apart through the window | Not observed in the sampled frames. A finding, but at most an Opportunity for face, movement and text |
| Not seen, frames further apart than that | Insufficient evidence: Unable to verify |
| First seen after the window, previous frame inside it | Insufficient evidence: Unable to verify, with the gap stated |
| First seen after the window, previous frame also after | Confirmed outside |
| Does not apply to the creative | Not applicable (B1) |

Movement: measured between consecutive frames at 15 fps (not from a still), so "no movement" is a measured absence. A fixed camera on a still scene measures exactly 0; camera movement and a moving subject measure as movement; a flash of light and its return are excluded. The threshold (0.002 mean change, two of three consecutive pairs) was set from the synthetic still (exactly 0) and the distributions on real footage (median 0.002 to 0.006); it has not been validated against labelled motion.

## B4. Cut detection

Root cause: ffmpeg's `scene` score is dominated by brightness change. Two different shots of similar brightness score near zero. It also fires on every frame of a lighting flicker (4 false cuts on the lighting clips). The earlier "5 of 32" came from flat colours of similar brightness; on real footage the old detector was already good (31 of 33), so the real gain is smaller than that figure suggested.

Approach selected (measured, below): 15 fps small colour frames; a cut is a jump in the picture's layout (brightness-normalised correlation) or colour histogram across most of the frame, that stands out from its neighbours, and does not return within 3 frames (flash). Camera movement keeps the layout; a lighting change keeps the layout; neither is a cut. Cost: one decode, also used for movement. No new dependency.

Rejected: lower `scene` thresholds (0.1 and 0.05 raise recall by 3 and 5 cuts but add 2 and 29 false cuts on handheld footage). Gradual-transition detection was built: it found 3 of 4 dissolves but also 3 false cuts on slow lighting changes, and a phantom cut makes an edit look faster than it is, so it was removed. Dissolves are counted as part of their shot.

### Results

Synthetic annotated set: 15 clips, 49 cuts (high-contrast, similar-brightness, camera movement, lighting change, dissolves, jump cuts, talking head, fast-paced, slow-paced, handheld, product demo, still).

| Detector | TP | FP | FN | Precision | Recall | F1 | Median timing error | Time (15 clips) |
|---|---|---|---|---|---|---|---|---|
| Previous (`scene` > 0.3) | 33 | 4 | 16 | 0.89 | 0.67 | 0.77 | 0.000 s | 1810 ms |
| `scene` > 0.1 | 36 | 6 | 13 | 0.86 | 0.73 | 0.79 | 0.000 s | 1809 ms |
| `scene` > 0.05 | 38 | 33 | 11 | 0.54 | 0.78 | 0.63 | 0.000 s | 1813 ms |
| **New** | 43 | 0 | 6 | 1.00 | 0.88 | 0.93 | 0.033 s | 610 ms |

New detector by category (TP/FP/FN): high-contrast 5/0/0, similar-brightness 7/0/1, camera movement 0/0/0, lighting change 0/0/0, dissolve 0/0/4, jump cut 2/0/1, talking head 3/0/0, fast-paced 19/0/0, slow-paced 2/0/0, handheld 3/0/0, product demo 2/0/0, still 0/0/0. Timing is limited by 15 fps (0.067 s).

Real footage (locally processed, nothing uploaded): three BaptistCare testimonials (Nicole, Valerie, Delwyn), 33 annotated cuts, plus three single-shot product reels (no cuts).

| Detector | TP | FP | FN | Precision | Recall | F1 | Median timing error | Time (6 files) |
|---|---|---|---|---|---|---|---|---|
| Previous (`scene` > 0.3) | 31 | 1 | 2 | 0.97 | 0.94 | 0.95 | 0.020 s | 3727 ms |
| `scene` > 0.1 | 33 | 8 | 0 | 0.80 | 1.00 | 0.89 | 0.020 s | 3643 ms |
| **New** | 33 | 0 | 0 | 1.00 | 1.00 | 1.00 | 0.003 s | 2158 ms |

### Why this is still not "validated"

- Annotation is by one person from before/after thumbnails of every candidate plus 1 fps contact sheets. Cuts missed by both detectors, and sub-second inserts, may be unlabelled; one such cut (Nicole, 6.1 s) was found during review and added.
- The real set is narrow: three testimonials from one client and editor, and single-shot reels. There is no real UGC, fast-paced, interview or dissolve footage.
- Two rules were adjusted after inspecting real-footage misses (end cards, wide to close-up cuts). The real numbers are therefore not a blind test.
- Synthetic misses remain: dissolves (0 of 4), one jump cut (same scene re-cropped), one near-grey flat-colour cut.

Therefore `CUT_DETECTOR_VALIDATED = false` in `src/lib/signal/shots.ts`: the count is a minimum, `duration / (cuts + 1)` is an upper bound on the true average shot, so a fast pace can be confirmed and a slow pace cannot. Fast: scored. Otherwise: Unable to verify, with the count stated as a minimum. Proposed bar to flip it: at least 8 sources and 150 annotated cuts including UGC, interview, fast-paced and dissolves, annotated by two people with thresholds frozen first, precision and recall both at least 0.95.

## Before and after (Nicole structure, General)

This is a re-derivation of the stored Nicole criteria, not a fresh analysis (no API key here).

| Objective | 2.0.0 | 2.1.0, same criteria + recruitment context | 2.1.0 as the new pipeline would store it |
|---|---|---|---|
| General | 65 | 69 | 75 |
| Awareness | 68 | 73 | 78 |
| Engagement | 69 | 75 | 79 |
| Traffic | 64 | 68 | 75 |
| Leads | 63 | 67 | 75 |
| Sales | 63 | 67 | 73 |
| Retargeting | 61 | 65 | 71 |

The rise is explained, not a goal: about +4 comes from the bounded text group and the Opportunity cap on absent face/text; about +6 more because two checks that were scored Fail rested on evidence Signal does not have (message clarity for speech it cannot hear; slow pace from a minimum cut count) and are now Unable to verify. Three of 16 checks are unverified (completeness 0.81). Recruitment context did **not** remove product checks: they are kept as role/workplace checks and the weak results remain. A higher score is not evidence of better accuracy; the evidence for that is the measured detector results and the tests.

A real end-to-end run of the pipeline on the actual Nicole file (AI answer canned, so no API call): 14 frames at 0, 1, 2, 3, 5, 11, 17, 23, 29, 36, 42, 48, 54, 60 s; 11 cuts counted (all 11 annotated cuts); movement from 0.1 s; audio from 0:00; the stored score equals the recomputed score; 1.0 s total without the model call.

## Cost and time

- Processing: the shot pass costs about 0.7 s per minute of 1080p video (2158 ms for six files totalling about 3.3 minutes, replacing 3727 ms), and gives movement as well. The AI call dominates and was not measured.
- Model cost: not measured (no API key). Estimated, to be confirmed: the context schema and rules add on the order of 300 input and 80 output tokens per analysis (a few percent of the observed A$0.045), and the earlier two extra frames add about 17% of image input on clips over 11 s. The earlier A$0.045 came from four analyses and is not an operating average.
- Repeatability of the AI judgements, including the new context fields, was not measured. Deterministic stages were identical across 5 runs.

## Regression tests (57 + 76 + 30 + earlier suites, all passing)

`m21-check` (57): inapplicable product criteria; service and recruitment creative; awareness creative; weight normalisation; insufficient applicable criteria; overlapping text penalties; missing sampled evidence; unsupported first-appearance wording; motion (still, camera, subject); flash of light; similar-brightness cuts; camera movement without cuts; pace arithmetic and one-sidedness; historical compatibility (2.0.0 and 1.0.0 ignore context, 2.0.0 Nicole = 65); benchmarks compare only within a method. `engine-check` (76), `valset-run` (30), `audit-regression` (28), `audio-integrity` (52), `ent-check` (86), recommendations (34), presentation (34). Subscription tiers share one scoring path (entitlements gate presentation only; unchanged and tested). `tsc`, `eslint`, `next build` clean. Standard, co-branded, static, dark and technical white-label PDFs render, A4, and the white-label PDF has no Signal or Creos text.

## Remaining limitations

1. Cut detection is not validated on representative real footage; counts stay a minimum. Dissolves are not detected.
2. Creative context comes from the model's reading of the frames only. No user-supplied business type, audience or brand context exists yet; the AI's reading can be wrong. The rules are code, but their inputs are not verified.
3. ρ = 0.6 is an assumption. The weighting should be re-estimated from human-rated data.
4. Category weighting by criterion count (B2b) is unchanged and needs a decision.
5. Movement threshold is not validated against labelled motion.
6. Fresh AI analyses (including repeatability, cost and the new context fields) have not been run; this needs `ANTHROPIC_API_KEY`.
7. Library and recurring-themes views that use a median over all scores (`getRecurringPasses`) still mix methods; individual reports, PDFs, the workspace percentile, the benchmarks page and Insights are method-aware.
8. The BaptistCare assets were used locally for detector testing; their stored criteria for the other two testimonials are not in this repository, so only Nicole's structure was re-derived.
