# Signal methodology 3.0.0: implementation report

Status on 2026-12-14: **built, unit-tested and wired end to end; not yet validated against the live model or human ratings, and switched
off for new analyses until it is.** Every 2.x analysis keeps its score, rules and report exactly as before. This document records the
methodology, how it is stored and rolled out, what was validated, what was not, and why.

Code: `src/lib/signal/v3/` (config, evidence, prompts, judgements, scorer, findings, pipeline, view), read by `src/app/signal/live-data.ts`.

## 1. Audit summary (2.5.0, before this work)

| Area | 2.5.0 | Kept / changed in 3.0.0 |
|---|---|---|
| Scoring | `methodology.ts`: 75% strategic (Strong 1 / Opportunity 0.5 / Weak 0, objective-weighted per criterion) + 25% technical pass rate. Category weight grew with criterion count (documented as open item B2b). | Replaced for new analyses by explicit category weights in a versioned config. 2.x code untouched. |
| Model call | One vision call: verdicts, safe-zone measurements, hook times, context, classification, beats, momentum, fix plan, all from frames. Not told objective or placements. | Split into evidence (call 1, vision, no context) and assessment (call 2, mostly text, with context). |
| Placement specs | `specs.ts`, `placements.ts`, official sources in `docs/signal-placements.md`. | Reused unchanged; 3.0.0 adds file size and bitrate where an official page states them (TikTok only). |
| Applicability | `applicability.ts`: model reports facts, code decides; optional techniques; silent files. | Same principle, new rules per category (section 5). |
| Frames | Up to 14, dense opening to 3 s, even after. | Up to 16: every second to 5 s, two frames in the last seconds, body frames moved onto detected shot changes. |
| Audio | ffmpeg silence/peak; speech "not measured" (no transcription). | Reused; speech now transcribed with timestamps (Groq Whisper, the key Outlier already uses). |
| Cuts / movement | `shots.ts`, count is a minimum (detector not validated). | Reused unchanged; still a minimum. |
| Cache | `signal_analysis_cache`, keyed by workspace + file hash + AI version. | Same table; two new AI-version keys (evidence, assessment). No migration. |
| Recommendations | `presentation.ts buildRecommendations` from 2.x criteria + model fix plan; concept shifts moved to test ideas. | 3.0.0 findings built and validated at analysis time; projected into the same `Recommendation` type. `isConceptShift` reused. |
| Consumers | One loader (`loadRawAssetDetail`) feeds report, share, PDF, Compare; library/dashboard/Insights read stored scores and compare only within an exact method version. | 3.0.0 projected inside the loader, so all of them read one canonical object. |

## 2. Methodology

### Three components, kept apart
1. **Technical compliance** (per placement, never a share of the score): aspect ratio, minimum resolution, length, file size, bitrate,
   file format, encoding. Pass, Fail, Unable to verify, Not applicable. Any Fail makes the placement **Not technically ready** whatever its
   readiness. Only requirements an official page states are enforced: TikTok's 500 MB and 516 kbps are; no page Signal has read states
   accepted containers or codecs for any placement, or file size/bitrate for Meta or YouTube, so those read Unable to verify with the reason.
2. **Platform suitability** (40% of creative readiness, per placement).
3. **Creative strategy** (60%, one result for the creative, read against the objective).

`creative readiness (placement) = 0.4 × platform suitability + 0.6 × creative strategy`; the headline is the plain average over the chosen
placements (unchanged rule from 2.3.0), with each placement's own readiness, its technical gate, and the range shown beside it.

### Categories and weights (`v3/config.ts`, initial unvalidated hypotheses)

| Platform suitability | % | How | Creative strategy | % | How |
|---|---|---|---|---|---|
| Opening window and timing | 20 | measured: hook timing 60%, message timing 40% | Hook effectiveness | 15 | rubric |
| Placement framing and safe zones | 25 | measured: safe zone 65%, shape 35% | Message clarity | 20 | rubric |
| Text presentation and legibility | 15 | rubric | Value proposition | 15 | rubric |
| Sound-on and sound-off | 15 | rubric, mixed by placement profile | Product and brand presence | 10 | rubric |
| Pacing and duration suitability | 15 | duration measured 50%, pace rubric 50% | Audience relevance | 10 | rubric, verified context only |
| Platform-native execution | 10 | rubric, per placement | Credibility and persuasion | 10 | rubric |
| | | | CTA and objective alignment | 15 | rubric |
| | | | Narrative structure | 5 | rubric |

Weights are per **category**, so a category with more sub-checks never carries more weight (fixes 2.x item B2b). A category that does not
apply or cannot be verified leaves its component; the remaining categories share its weight in proportion (each category's effective share
of readiness is stored and shown).

### Rubric levels and deterministic scoring
The model gives a level 0 to 4 per category (anchored descriptors in config: Missing, Weak, Adequate, Good, Excellent), the evidence ids it
rests on, an **observation** and a separate **rationale**, and specific issues. Signal converts levels to points (0, 25, 50, 75, 100) and does
all arithmetic. Measured categories never involve the model: timing uses the evidence's first-appearance moments against the placement's
window (straddling frames are Unable to verify, as since 2.1.0), safe zones use per-frame key-content boxes against each placement's margins
(and the official Shorts letterbox), duration uses Signal's guideline per placement.

Before a level counts, `v3/judgements.ts` checks it deterministically: cited ids must exist (else Unable to verify); an issue resting only on
the absence of a face, movement in a still, continuous text, frequent cuts, social proof, or a hard CTA on awareness creative is removed, and a
level that rested only on such issues is restored to Good; a hook the evidence records as having no mechanism cannot exceed Adequate (a face,
text or sound is not proof of a hook); predicted-performance sentences (ROAS, conversion rate, uplift) are removed; generic advice is dropped.
Every change is recorded on the judgement.

### Context, inferred and verified
Users still supply only the asset, placements and objective. Creative type, messaging angle, hook type, offering, brand, primary message, value
proposition, offer, claims, persuasion, narrative and CTA are inferred from the asset and labelled as inferred. The approved brand profile (when a
workspace has one) is the only verified context. **Audience relevance is scored only against an approved profile that names audiences**;
otherwise it is Unable to verify (not penalised) and the inferred audience is reported in words.

### Format- and objective-specific rubrics
- Still image: opening window, sound and pacing do not apply; narrative does not apply; first-glance impact is judged under Hook.
- Carousel: the first card is the hook, the last card the close, the sequence is the narrative.
- Silent file: the sound category does not apply (communication is judged under Message clarity).
- Credibility does not apply when the creative makes no claims and the objective is not leads or sales.
- Objective text changes what good looks like (for awareness a brand sign-off meets CTA alignment); weights do not change by objective in 3.0.0.
- Type lines for testimonial, UGC, animation, demonstration, lifestyle, brand storytelling, direct response, static and carousel.

### Provisional
A placement's score is provisional when under 75% of the applicable readiness weight was assessed, or fewer than 2 platform categories were; the
analysis is provisional when fewer than 4 strategy categories were assessed or the creative could not be read. Reasons are shown.

### Findings (four classes)
Mandatory publishing issues (failing verified requirements, once each with every placement affected), strategic improvements, execution
refinements, alternative creative tests. Each scored finding names its category and evidence (frames, on-screen text, transcript lines,
moments) and gives an instruction. Measured categories get Signal's own instruction from the measurement, naming only the placements where that
check fell short; a shape that fails a placement's accepted ratios is not raised again as a suitability finding. Edits that would replace the
concept move to alternative tests. Ordered by class, then by the readiness points the category leaves on the table (an estimate under these
weights, never a performance prediction).

## 3. Evidence layer and caching

`AssetEvidence` (`v3/evidence.ts`): file facts (size, length, container, codecs, frame rate, bitrate, bytes), sound, transcript segments with
timestamps, cuts (a minimum), movement onset, frame coverage gaps (opening / body / ending), per-frame observations (description, every text
block with role, box, size and contrast, key elements with boxes, brand and product visibility), the inferred understanding, and the seven
first-appearance moments, each from frames (earliest sampled frame) and/or speech (transcript segment start).

| Cache entry (table `signal_analysis_cache`, scoped to the workspace) | Key | Invalidated by |
|---|---|---|
| Evidence | file content hash, `evidence:<model>/e<EVIDENCE_VERSION>/<transcriber>` | the file, the model, the evidence prompt/schema/frame plan, the transcriber |
| Assessment | sha256 of: content hash, evidence version, `assess:<model>/a<ASSESS_PROMPT_VERSION>/m3.0.0`, sorted placements, objective, approved brand profile version | any of those |

Changing the objective, placements or brand profile repeats only the assessment call; nothing repeats the evidence extraction unless the file
or evidence version changes. A repeat with nothing changed costs no model tokens and returns the identical assessment.

## 4. Storage and migration

- **No database migration.** The canonical assessment is stored in `signal_assets.analysis_meta.v3`, with `v3Evidence` (compact), `v3Judgements`
  (validated) and `v3Run` (time and tokens per stage). `score` = creative readiness; `strategic_score` = creative strategy; `technical_score` is
  null (technical compliance is a gate, not a score). `signal_criteria` and `signal_platform_scores` get one row per assessed category (named by
  its label) so surfaces that count verdicts keep working.
- `methodology_version` = `3.0.0`. Library, dashboard, Insights, Compare and the report's benchmark already compare only within an exact
  version, so 3.0.0 forms its own cohort; nothing compares a 3.0.0 score with a 2.x score. `portfolio.ts` now treats any major version other than
  the newest as "earlier method" (it hard-coded 2).
- **Historical records are never recalculated.** The loader branches on `isV3(methodology_version)`; 2.x analyses take the unchanged 2.x path.
- On every read a 3.0.0 report re-derives its assessment from the stored evidence and judgements (`assemble.ts rederiveV3`); if that ever differs
  from the stored score, the stored score is shown and the difference is kept (`derivedReadiness`), as 2.x does.
- Plan gating applies to the 3.0.0 findings by the same rule as 2.x recommendations (`entitlements.ts`).

### Rollout switch (`v3/rollout.ts`)
New analyses stay on 2.5.0 until switched: `SIGNAL_METHODOLOGY=3.0.0` in the server environment, or a `platform_settings` row
`signal_methodology` = `{"version":"3.0.0"}` (everyone) or `{"version":"2.5.0","pilotOrgs":["<org id>"]}` (named workspaces only, to validate
on real work first). Revisions follow the same switch, so a 2.x original and its 3.0.0 revision are reported as not comparable.

## 5. Surfaces

All read the same canonical object through `v3/view.ts`: report (overview card: creative readiness, platform suitability, creative strategy;
placement card: each placement's readiness and technical gate; findings by class with edit and evidence; evidence timeline), shared report, PDF
(score label and the category bars become platform suitability, creative strategy and per-placement readiness with technical status), Compare
(via the same loader), library/dashboard/Insights (stored scores, exact-version cohorts). No new pages, steps or configuration. Design notes and
the one open layout decision (the Creative/Technical/Platform tabs still group 3.0.0 categories under 2.x display groups) are in the design
skill's discrepancies file. Fixture: `/qa/report?method=3`, `&placements=feed`.

## 6. Validation

### Done
- **Unit tests** (`src/lib/signal/v3/v3.test.ts`, 27): weights sum; 40/60 combination; determinism (identical inputs, identical assessment);
  weight redistribution; audience unscored without verified context and scored with it; credibility set aside for claim-free awareness work;
  silent files and stills; placements kept apart with range; technical gate blocks a placement regardless of readiness; provisional threshold;
  safe zone from evidence boxes; evidence-id validation; never-penalise guard; hook cap; forbidden-claim removal; unchosen placements dropped;
  concept shifts become tests; findings per placement and no duplicate of a technical failure; TikTok file limits; cache keys change with every
  context element and not otherwise. Full suite: 422 tests pass; `tsc`, `eslint` and `check:design` clean.
- **Real files, deterministic stages** (`scripts/validate-v3.ts --measure-only` on three local 30 s 1080×1920 promo renders and one still):
  probe 11 to 15 ms, sound + cuts + movement 235 to 318 ms per video, 16 frames each with opening gaps of 1 s.
- **Frame coverage vs 2.5.0** (widest gap between sampled frames, seconds):

  | Clip | 2.5.0 frames, opening / body / ending gap | 3.0.0 frames, opening / body / ending gap |
  |---|---|---|
  | 15 s | 14: 1 / 2 / 2 | 15: 1 / 1 / 1 |
  | 30 s, 5 s window | 14: 2 / 3 / 3 | 16: 1 / 3 / 2 |
  | 60 s | 14: 1 / 6 / 3 | 16: 1 / 6 / 2 |
  | 90 s, 5 s window | 14: 2 / 10 / 3 | 16: 1 / 10 / 2 |

- **Report checked in the browser** on the fixture, dark and light, 1280 and 375; the 2.5.0 report fixture is unchanged.
- **Two defects found and fixed during that check**: a measured finding named every placement when only one fell short; a placement's
  unaccepted shape was raised twice (mandatory and suitability). Both have regression tests.

### Not done, and why (blocking)
No `ANTHROPIC_API_KEY` or `GROQ_API_KEY` is available in this environment, and the repository holds no human-rated creative library. Therefore
**none of the following has been run, and no result is claimed**:
1. Fresh model runs on representative creative (testimonial, UGC, animation, demonstration, lifestyle, awareness, direct response, silent and
   speech-led video, static, carousel, suitable and unsuitable placement pairs, with and without a brand profile).
2. Agreement with independent human ratings (overall and per category).
3. Repeatability of fresh uncached runs (score spread, category-level agreement).
4. Response to intentional revisions.
5. Measured model usage, cost and wall time per analysis.

`scripts/validate-v3.ts` runs all five against a manifest (fresh repeats with no cache; a warm-cache repeat that must be identical and cost zero;
a contrast objective that must reuse evidence; revision deltas; Spearman agreement with human overall ratings, exact and within-one agreement per
category; tokens and, with prices supplied, cost; time per stage). It exits 2 ("blocked") without a key, never "passed". Suggested bar before
switching 3.0.0 on for everyone: at least 30 creatives across the categories above rated by two people blind to Signal; Spearman ≥ 0.6 on overall;
category levels within one of the human rating ≥ 80%; readiness SD across 3 fresh runs ≤ 3 points; every intentional fix moves its category the
right way; no forbidden-claim or never-penalise adjustment firing on more than a handful of judgements (a sign the prompt needs work).

### Cost and time: estimate, to be replaced by the harness's measurements
Not measured (no key). From prompt sizes and image token rules (a 480×853 frame ≈ 550 tokens):

| | 2.5.0 (one call) | 3.0.0 fresh (two calls) | 3.0.0, objective or placements changed | 3.0.0 repeat |
|---|---|---|---|---|
| Input tokens | ≈ 12k (14 frames) | ≈ 21k (16 frames + text assessment with 3 frames) | ≈ 9k (assessment only) | 0 |
| Output tokens | ≈ 3.5k | ≈ 6.5k | ≈ 3k | 0 |
| Other | none | transcription of the audio (Groq) | none | none |
| Wall time | one call | + a second sequential call and transcription (estimate +10 to 25 s) | one call | deterministic stages only |

A fresh 3.0.0 analysis is therefore estimated at roughly **1.7 to 1.9× the model tokens** of 2.5.0; a change of objective or placements is
estimated at **under 2.5.0's cost**, and repeats are free. The largest lever if cost is too high: trim per-frame observation output (the
evidence call's output), or send key frames only to the evidence call for long clips. `analysis_meta.v3Run` and the `analysis_completed` event
record tokens and time per run from the first live analysis.

## 7. Known limitations
1. Weights, level anchors, placement sound profiles and provisional thresholds are hypotheses, not fitted to ratings or outcomes.
2. Rubric levels are model judgements; deterministic checks bound them but do not make them correct. Duplicate-penalty avoidance across rubric
   categories rests on scope definitions in the prompt plus issue de-duplication, not a proof.
3. Positions and timings from frames are estimates at the sampling interval; body coverage on long clips is still sparse (10 s gaps at 90 s).
4. Cut counts remain a minimum (detector not validated); pacing is judged with that caveat.
5. Speech is only as good as the transcriber; without `GROQ_API_KEY` speech is "not measured" and speech-led messages rely on frames.
6. File format and encoding are Unable to verify everywhere: no official page Signal has read states them.
7. The Creative/Technical/Platform tabs show 3.0.0 categories under 2.x display groups until a layout is decided.
8. Live validation, human agreement and measured cost are outstanding (section 6).

## 3.0.1 (2026-12-15)

One scoring change, owner brief "comprehensive product refinement": the safe-zone check counts only content a viewer would miss.

- Counts: headlines, captions, subtitles, offers, calls to action, brand names, prices and legal lines; products, packshots, logos, brand names and CTA buttons that do not fill most of the frame (`evidence.ts meaningfulBoxes`).
- No longer counts: text the evidence labels as incidental (`label`, `other`: packaging, signage), faces and people, full-bleed product imagery. Legal lines now count (3.0.0 ignored them): a disclaimer under the interface is a real problem.
- A shortfall seen in a single sampled frame, when other frames with the same content are clear, no longer decides the level: the level comes from the worst shortfall that recurs in at least two frames (or the only frame measured); a single-frame shortfall alone caps the check at Good (3). The evidence names the element, edge, moment, placement and how many frames are affected.
- Why: in one pilot workspace 10 of 11 creatives were weak on placement framing. The margins themselves (Meta 14% top / 35% bottom / 6% sides) are Meta's published guidance and are unchanged; the over-flagging came from what counted as key content and from single transient frames.
- 3.0.0 analyses keep their stored scores and are re-derived under 3.0.0's rule (`safeZoneCheck(e, p, "3.0.0")`). Compare does not set a 3.0.0 score against a 3.0.1 one. The rollout switch accepts "3", "3.0.0" and "3.0.1" and runs 3.0.1.
- Not validated against human ratings, like the rest of 3.x.

Read-time changes that do not move any score (they apply to stored 3.0.0 analyses too): file size, bitrate, file format and encoding with no recorded requirement read "Not applicable" with the measurement shown, instead of "Unable to verify"; a Meta Stories video in 9:16 passes the aspect check because every Meta page Signal has read accepts 9:16 (`specs.ts consensusAspect`, from 2.5.0). Technical status remains outside the 3.x score.

## Assessment completeness, version 1 (2026-12-15, second sprint)

Applies to every analysis of every methodology, at read time and from now on at write time (`analysis_meta.completeness`).
`src/lib/signal/completeness.ts`.

| State | Rule | Score shown |
|---|---|---|
| Complete | 80% or more of the readiness weight that applies was assessed, and nothing critical missing | Yes |
| Limited | 60-79% assessed (2.x: below 60% too, see below) | Yes, with the limitation beside it |
| Incomplete | under 60% (3.x), or no creative-strategy category assessed, or what is advertised could not be established | No |
| Failed | the model's description of the frames was empty or unreadable after the bounded retries | No |

- Coverage counts only what applies: not-applicable categories are out of the denominator; unverified ones count as not assessed and
  never as met. The 60/40 split is unchanged for supported analyses.
- The scoring calculation itself is unchanged (no methodology version bump): an unscored analysis keeps its stored number for the
  record, and every surface reads completeness first. Unscored analyses are excluded from averages, medians, distributions, trends,
  percentiles, benchmarks, ready/needs-revision counts, revision deltas, Compare and integration scorecards, and are listed in the
  library as "Analysis incomplete" (filter: Readiness → Analysis incomplete). They are never shown as 0 or as their stored number.
- 2.x analyses judged every check in one answer that had to be whole, so low coverage there is shown as Limited; a 2.x analysis with
  nothing assessed is Incomplete.
- Thresholds are starting values (owner brief) and need validation with rated creative.

### Root causes of the two audited incomplete analyses (from the code; the stored analyses were not inspected)

1. 3.x read the model's evidence and assessment answers without the guard the 2.x calls use (`tool-input.ts`): a large answer
   sometimes arrives with its lists written as JSON strings. `frames` as a string read as no frames (no text observed, offering not
   established); `judgements` as a string read as no judgements (0 of 8 strategy categories) while measured platform categories scored.
2. A frame description was kept only when its time was exactly a planned frame time as a number; a string or a near miss dropped it,
   and every judgement citing that frame was then discarded as unsupported.
3. Neither call checked for an answer cut off at the token limit.
4. Empty evidence and empty judgements were cached against the file, so re-running repeated the failure.
5. Readiness fell back to platform suitability alone when creative strategy was null, turning "0 of 7" into 100.

Fixed: both calls now use `readToolInput`, retry once (with more room) when the answer is cut off, unreadable, describes fewer than half
the frames, or assesses no strategy category; frame times are matched tolerantly; unusable readings are never cached; and completeness
withholds the score. These fixes have been verified with synthetic responses, not with live model calls.

### Recovery and credits

- Analyses that cannot be scored are not charged (`analysis_meta.creditRefunded`, subtracted in `usage.ts`).
- "Retry analysis" (POST `/api/signal/assets/[id]/retry`, `recover-run.ts`) re-runs the same row: claimed atomically (done → processing),
  child rows replaced (never duplicated), at most two manual retries, charged once only if the retry can be scored. A video's original
  is deleted after analysis, so a video must be uploaded again (as a revision); this is said plainly rather than claimed recoverable.

### Transcription timing

Groq Whisper is now asked for word timestamps in the same request (no extra cost) and given the approved brand profile's product and
category names as a spelling hint. The stored transcript is what was heard (never rewritten). A brand or product mention is timed to its
word when word times exist; otherwise the report says it was heard within a line and gives the line's span.

## Third pass (2026-12-15, pre-beta remediation)

### One eligibility decision (`completeness.ts`, `resolveEligibility`)
Whether an analysis carries a readiness score is decided in one function from one set of facts (status, methodology version, the
saved completeness, and from the stored 3.x assessment and evidence: version, coverage, strategy score, offering, whether evidence was
stored, whether it holds a frame, and the evidence problem). The facts are read the same way from a database row (`ELIGIBILITY_COLUMNS`)
or from a full analysis (`eligibilityFactsFromMeta`), so the library, dashboard, Insights, Benchmarks, Compare, percentiles, exports,
integrations, retries, the report, the shared page and the PDF cannot disagree. The data layer sets `Asset.score` to null for an
analysis without a score (never the stored number, never zero), so the type checker finds every reader.

Why the audited surfaces disagreed: the library computed eligibility from coverage, strategy score and offering only; the report
also failed an analysis whose stored evidence held no frame; Compare read the stored score directly. 984539801068114's shape (coverage,
strategy and offering present, evidence with no frame) is incomplete everywhere now. A saved decision can only make the state stricter.
A legacy analysis (2.x, 1.0, or 3.x saved before evidence was kept) is scored unless its saved completeness says otherwise.

### Text that always finishes (`editorial.ts`)
The model's summaries, problems and edits were cut at a character count when sanitised (`str(v, 400)`), so stored text can end mid-word
("…support a purchase d"). New analyses are bounded by whole sentences; stored text is repaired when read (unfinished last sentence
dropped; with nothing finished, closed at a clause or rebuilt from the findings). No ellipsis in any client-facing text.

### Claims, consolidation, conflicts, titles (`rec-refine.ts`)
Claim kinds now also cover measurable results and timeframes ("2 shades whiter in X days"), unfilled figures, comparisons, reviews and
ratings, prices and offers, and ingredients or product properties. A testing or research claim added to an existing reference becomes
"identify the test method or source alongside the existing research reference". Summaries and benefits describe, never quote, an
unobserved claim. Two recommendations are one edit when they are the same kind of edit (cut, add, move, enlarge, replace, keep) to the
same thing over overlapping moments; a restated instruction is said once, with all moments, placements, checks and evidence kept.
"Keep it at its current size" opposes "enlarge it"; a disclosure conflict resolves to "Retain the full disclosure wording and duration.
Increase its size and contrast where necessary so it remains legible on mobile." Titles reject ellipses, open quotations and generic
objects ("Add a text"); the fallback names the object from the instruction's own words. Measured findings name the on-screen text,
moment and placements their evidence recorded.

### PDF pagination
The executive summary's overflow flows onto the creative findings page; other sections continue on their own continuation pages; a
section's last continuation page that is under half full joins the top of the next section's page, which reflows. The cover shows the
full creative name (no clamp); the footer shows whole " · " parts of it.

### Transcript timing and brand spelling (`v3/view.ts`, `v3/brand-names.ts`)
Lines are half-open: a phrase that starts where one line ends belongs to the next. The moment's own words choose between neighbouring
lines; a quoted phrase is timed by its first word when word timing exists. The report says which: word timing, transcript line, or the
range of a long line. A brand written as it sounds ("High Smiles") is spelled as the creative shows it on screen, by an exact sound key
(no fuzzy matching, no case-only changes); the stored transcript is unchanged and a corrected line keeps what was heard.

## Fourth pass (2026-12-15, after the live HiSmile check)

A read-only check of the deployed third pass against the 20 HiSmile analyses confirmed the eligibility counts (20 / 3 incomplete / 14
videos / 2 statics / 1 legacy, video median 65) and found these, fixed here:

- **Claim corpus.** A claim counts as the creative's own only when the creative was observed making it (transcript, on-screen text,
  frame descriptions, the claims the evidence read). Signal's own summary, recommendations and top fix are no longer part of it: a
  suggested "tested in our in-house lab" had been passing as already made. Suggestions to add study details (number of patients,
  sample size, trial data) or "a stat" are claims too.
- **Headings.** A stored title cut at a character limit ("...so view"), one ending on a connective or participle, a generic object
  ("Add a text overlay", "Add a logo", "Move a condensed version") or only the check's name ("Improve platform-native execution") is
  passed over for the instruction's own first clause, then the instruction's stated purpose. Acronyms keep their capitals and "and/or"
  is never glued into one word.
- **Consolidation.** The verb that decides the kind of edit is read after any lead-in ("Within 0:10-0:21, insert..."), so the Reels and
  Stories cutaway is one recommendation. A disclosure-legibility edit joins "Keep the disclosure fully legible". The bottom-of-frame
  resolution is one instruction written from what was asked, never the original instructions listed beneath it, and keeps safety and
  label text.
- **Measured findings.** Safe-zone edits name the on-screen words a frame recorded, or the edge content is closest to; length edits
  name the creative's length and the target the guideline gives ("Cut a version of 60 seconds or less").
- **Stored text.** Left-over reference fragments ("( (at 0:57), (at 1:00))", "at S5", "0:60") are tidied when read.
- **Incomplete reports.** The Creative tab shows no category numbers or bands for an analysis without a readiness score.
- **Compare.** The picker's light fill is set with a doubled class: in the production build the shared field style loaded later and
  overrode it.

Second live check (same day, after deploying the above): eligibility, Compare (16:1 picker, incomplete side, disabled export), the
claim rewrites, Insights, Benchmarks and Opportunities were confirmed live. Fixed afterwards: bracketed moment lists are tidied where ids
are resolved (`humaniseRefs`), not only in stored text; measured findings read their measurement from the finding's problem as well as
its evidence; a recommendation joins its closest match, and adding different things (a text line, a visual cutaway) is never one edit;
a disclaimer-contrast edit is recognised by its wording and joins "Keep the disclosure fully legible"; a saved heading of three words or
fewer gives way to the instruction's own words.

## Final pre-commercial pass (2026-12-16)

- **Claims (`rec-refine.ts`, `prompt-safeguards.ts`).** Claim families now cover independent, third-party, in-house and lab testing and
  test references, efficacy measurements, professional credentials, scarcity and urgency, rankings (including "#1") and testimonials.
  Every conditional rewrite ends with an alternative that needs no new claim ("Otherwise, let the demonstration show..."). Promises of
  campaign results ("to boost conversions", "will increase CTR") are rewritten as what the edit does. The prompt rule says the same;
  `PROMPT_VERSION` 11, `ASSESS_PROMPT_VERSION` 3 and `CAROUSEL_PROMPT_VERSION` 3 (cache keys only).
- **Evidence integrity (`live-data.ts`).** When the completeness reasons say the sampled frames were not read, recommendations that rest
  on what is on screen are withheld (`restsOnUnreadVisuals`); technical, file-measured and transcript-only ones stay. No "seen" moment,
  "working well" verdict, visual-momentum peak, frame-inferred label or creative experiment is shown, and category observations say they
  were not assessed. Such analyses are left off the opportunity map. Absence is said as what the sampled evidence covers
  (`editorial.ts sampledAbsence`). The incomplete reason now says the transcript and file measurements are what remain.
- **Headings.** Stored titles that stop mid-word or mid-phrase, or name a different action than their instruction (`contradictsInstruction`)
  are replaced from the instruction; fixed phrases ("call to action") are never split; acronyms and platforms are formatted
  (`formatTitle`).
- **PDF (`report-html-figma.ts`, `report-data.ts`).** "Include frames and findings" now changes the document (off: no frame pictures,
  safe-zone diagram, findings or evidence lines). Page 1 has a card for every scoring placement. Priority steps are one sentence pointing
  to the numbered change. White-label rewording keeps sentence capitals and never touches the stylesheet or script.
- **Compare (`compare-select.ts`).** With nothing chosen, Compare opens on two scored analyses of one format, most alike by method,
  placements and objective; an incomplete one is never the default.
- **Sharing and errors.** The share route refuses an incomplete analysis on the server too. API routes return plain messages and log
  the underlying error (`public-error.ts`).

## 3.0.2 (2026-12-16): safe zones from the placement layouts

On the owner's decision, Meta's Reels and Stories and TikTok are measured against their safe-zone layouts on a 1080 x 1920 screen, traced
to the pixel from the owner's layout files
(`app/signal/safe-zone-guides.ts`), the same stepped shape the report and the PDF draw:

| Placement | Top | Bottom | Sides | Beside the buttons |
|---|---|---|---|---|
| Meta Reels and Stories | 269px | 677px | 63px left, 66px right | 230px on the right, from 1,151px down |
| TikTok | 240px | 660px | 120px | 300px on the right, from 840px down |

Each meaningful element (the 3.0.1 counting rules are unchanged) is checked against the top, bottom and left margins, and against the
right margin, which is the wider button margin when the element reaches below the step. Shortfalls are compared in percent of the
screen, as before, so the level bands (`safeZoneLevel`) are unchanged; the evidence states them in pixels ("sits 54px from the right,
beside the buttons at 0:21, inside the 100px Meta Reels keeps clear there"). Feeds and YouTube keep their margins. Analyses made under
3.0.0 and 3.0.1 keep their stored scores and are re-derived under their own rules; the advice text and the drawn guides use the layouts
for every analysis. New analyses are 3.0.2, so like-for-like groups (Insights, Benchmarks, Compare) start a 3.0.2 group.

## Commercial readiness remediation (2026-12-16)

Every defect in the remediation brief was traced to the stage that produces it before it was changed. Nothing here changes a score, a
weight, a stored analysis or a date; every repair below is applied when a report is read, so old and new analyses read the same.

### Where text comes from (pipeline map)

1. **Generation** (model calls, once per analysis): `pipeline.ts` / `carousel-pipeline.ts` (2.x) or `v3/pipeline.ts` (3.x) produce the
   criteria, findings, recommendations and summary. Stored in `signal_assets.analysis_meta`, `signal_criteria`, `signal_findings`.
   Cached by `AI_VERSION`, `EVIDENCE_AI_VERSION` and `ASSESS_AI_VERSION`; from 2026-12-16 each analysis also records them in
   `analysis_meta.versions` (methodology, judge, evidence, assess, recordedAt).
2. **Read-time post-processing** (every page view, no model call, no write): `live-data.ts` `withRecommendations` → `briefOf` →
   `refineRecommendations` (`rec-refine.ts`: claims, consolidation, conflicts, titles, moments) → `forDisplay` (references, tidying,
   raw findings removed) → the frames-unread post-process. The screen, the share page and the PDF all read this one result.
3. **Rendering**: `figma-report.tsx` (screen), `report-data.ts` + `report-html-figma.ts` (PDF model and HTML), headless Chrome (PDF).

### Defects, by origin

| Defect | Origin | Fix |
|---|---|---|
| Corrupted sentences ("…evidenceenceence…") | Current post-processing: `withoutUnsupportedClaims` spliced text with a window regex and re-ran on its own output | Sentence-level: a sentence suggesting a claim the creative does not make is removed whole; idempotent |
| Transcript ids (S13-S17, S3, S20/S12, word-S4) | Current post-processing: ids were deleted early or left unresolved; stored text has them | Resolved to the moments they name when the transcript is present, never guessed; a removed id takes a dangling word with it |
| "the frame at 0:01-the frame at 0:05", "0:19.3", "0:60" | Current post-processing | One span "0:01–0:05"; whole-second clocks |
| Two recommendations about one disclaimer | Current post-processing (merge rule too narrow) | Overlapping disclosure-legibility tasks merge into the higher-priority one |
| A moment that disagrees with the instruction (0:36 vs 1:05) | Current post-processing | The instruction's own lead time is the primary moment; times past the end are dropped |
| "Replace or add to X a Y" headings | Current generation wording, read-time heading rule | Read as "Pair X with a Y" |
| Visual claims on an analysis whose frames were unread | Current post-processing | One availability record (`availabilityOf`: file, duration, frames, transcript, audio) read by the report, the labels and the assessed list |
| Readiness heading repeated in the summary; first change repeated (PDF) | Current export (`report-data.ts` fallback) | Leading heading sentence dropped; nothing appended to a summary |
| Placement readiness rows overlapping at 1024/1100 | Current layout (fixed row height) | Rows grow with their note |
| Insights "weak in 16 of the 19" | Current aggregation: unscored analyses counted in workspace patterns | Workspace patterns, coverage, recurring passes and streaks count scored analyses only (`scoredScope`) |
| Reduced PDF using an extra page | Current export (diagram minimum height without a diagram) | Minimum height only beside the diagram |

Historical analyses need no migration: each fix applies on read. Fresh generation was not run (no model credits were used), so the
generation side of these fixes is unverified until a new analysis is made.

## Second remediation pass (2026-12-16, after the 8.9 audit)

Each defect was reproduced on the live HiSmile reports (read only) before it was changed, and each change has a failing-first test
(`src/lib/signal/remediation-2.test.ts`, `dashboard-methods.test.ts`, `e2e/viewport-matrix.spec.ts`).

| Defect | Origin | Cause | Fix |
|---|---|---|---|
| "Support the statistic with its source" on a creative with no statistic (fruit) | Current post-processing | The refine step rewrote an instruction that added a statistic into a conditional "If a verified statistic is available…" and kept a statistic heading and material severity | An instruction asking for a kind of claim the creative never makes is left out; a recommendation with nothing left is removed. The conditional form is kept only for the creative's own claims |
| "The original suggestion introduced…" shown to customers | Current presentation | The refine step's audit notes were attached to the recommendation and printed as "Note" | Only notes that explain the recommendation (why optional, why framed as a test) are shown; repair notes stay in the returned audit list; stored repair notes are filtered |
| "No supporting visual (e.g. clinical setting…)" beside a frame of a clinic (dentist) | Historical generation, current validation gap | Model wording; nothing checked a stated absence against the attached evidence | An example listed as missing is removed when the recommendation's own evidence names it (outside a negation) |
| "Between 0:47 and 0:56 … the shot at 0:57" (video70) | Historical generation | The range came from the cut cluster, the example from the next sampled frame | A range widens to a moment its own instruction names within 3 s; further moments are left alone |
| "…survey of 2,000 America" (mouthwash, also in a fresh 3.0.2 run) | Current generation and presentation | `text.slice(0, 40)` inside quotation marks (`v3/evidence.ts`, `v3/view.ts`) | One quotation rule (`quoteText`: whole, or cut at a word with an ellipsis); stored cut quotations completed at read time from the recorded on-screen text, only when exactly one recorded line begins with them |
| "the on-screen text at 0:00-#7" (static66) | Current presentation | A range of text ids ("T@0#1-#7") converted one id at a time; stills given a video time | Text-block ranges read as one reference; stills name the text or image with no time |
| "Use that instead while keeping…" heading (mouthwash) | Current presentation | The heading kept the clause after a dropped condition | The pronoun is replaced by what the condition names; context-dependent headings are rejected |
| Length guideline filed under a not-assessed pacing check (fruit) | Current presentation | Recommendations kept the check they were generated under | When frames are unread, checks shown as not assessed are removed from recommendations |
| "Static 55 (1) … Method v3.0.0" (dashboard) | Current presentation | Per-format averages labelled with the first format's method | Each format names its own method when they differ; the distribution uses its own cohort's method |
| Verdict clipped at 912; Platform badge off screen at 320 | Current layout | Viewport breakpoints for a card whose width depends on the sidebar; a header that could not wrap | The verdict wraps under the ring when its column would be under 160px; the header and chips wrap |
| "The other 1 placement are previewed" | Current export | Fixed verb | Agreement by count |
| Priority step repeating change 01 | Current export | Step body was the first sentence of the edit | The step adds a reason only when it is an excerpt the change does not print in full |
| Co-branded PDF identical to Signal-branded | Current export | The masthead only distinguished "Signal shown" from "not" | Co-branded shows the agency's logo and name with "Powered by Signal" |
| Library "Analysis incomplete" beside a scored report (mouthwash) | Not a status defect | The analysis was re-run: it is scored under 3.0.2, which first existed on 16 December (commit e19812a), though created on 15 December | A library page restored from history refreshes once on arrival and after the window returns; status extraction made identical for library and report |

Generation instructions gained rules (8)–(11) (`prompt-safeguards.ts`): no criticism of claims the creative does not make, no stated
absence the cited evidence contradicts, self-contained titles and whole quotations, ranges covering their moments. Prompt versions:
PROMPT_VERSION 12, ASSESS_PROMPT_VERSION 4 (cache keys; about 120 more input tokens per analysis, and a file re-run after this change is
read afresh rather than from the cache once).
