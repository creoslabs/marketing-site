# Signal analysis engine: integrity audit

Scope: asset upload to report/PDF, as implemented in this repository on 2026-12-08. Everything here is from reading the code and running it. Where something could not be measured it says so. Nothing was deployed. No data was changed.

## 1. Headline

- The deterministic measurements (dimensions, duration, audio onset, cut detection, frame extraction) are accurate and repeatable on a synthetic ground-truth set (section 5).
- The weakest area is **evidence overstated from sampled frames**. Three confirmed defects were fixed in this pass (A1 to A3). Four methodology weaknesses are documented with a proposed change and are **not** applied, because they change scores and need your approval (section 4).
- Not measured, and therefore not claimed: repeat-analysis variation of the AI model, accuracy against human judgement, real per-analysis cost, whether platform thresholds still match current platform documents. Section 8 says what is needed for each.

## 2. Pipeline map

| # | Stage | Code | Determined by |
|---|---|---|---|
| 1 | Upload, validation | `api/signal/upload-url`, `api/signal/analyze/route.ts` | code |
| 2 | Format detection (video/static) | analyze route, `media.ts` | code |
| 3 | Metadata | `media.ts` `probeVideo`/`probeImage` (ffprobe) | code |
| 4 | Frame extraction | `hook-evidence.ts` `planFrameTimes` then `media.ts` `extractFrames` | code |
| 5 | Audio | `criteria.ts` `detectAudioEvidence` (ffmpeg silencedetect + volumedetect), `audio-evidence.ts` | code |
| 6 | Transcription | **none**. Speech onset is recorded as "not measured" | n/a |
| 7 | Cuts, beats | `criteria.ts` `detectCutTimes` (scene 0.3); beats are the model's | code / AI |
| 8 | Visual analysis | `claude.ts` `judgeVideoCriteria` / `judgeStaticCriteria`, one call, `claude-sonnet-5`, tool-forced JSON | AI |
| 9 | Strategic interpretation | same call: 6 video / 4 static judged criteria, hook timestamps, safe-zone clearances, findings, beats, momentum, top fix, fix plan | AI |
| 10 | Platform assessment | `criteria.ts` per-placement criteria from thresholds in `data.ts`; `methodology.ts` `assessTechnical` from `specs.ts` | business rules |
| 11 | Objective weighting | `methodology.ts` `OBJECTIVE_WEIGHTS` | business rules |
| 12 | Score | `methodology.ts` `assess`, `readinessOf` | code |
| 13 | Findings | model, then `reconcileFailure` against authoritative result | AI + code |
| 14-15 | Recommendations, consolidation | `presentation.ts` `buildRecommendations` | code |
| 16 | Validation | `integrity.ts`, `audio-evidence.ts` `reconcileAudio` | code |
| 17 | Persistence | analyze route: `signal_assets`, `signal_criteria`, `analysis_meta` | code |
| 18-20 | UI, PDF, plan gating | `live-data.ts` `loadAssetDetail` (single loader), `entitlements.ts`, `report-html.ts` | code |

One model call per analysis, cached by (workspace, content hash, `AI_VERSION`). Scores are re-derived on every read from stored criteria plus `analysis_meta`, so the stored record is never rewritten.

Points where an inaccurate output can enter: (a) the model's hook timestamps and safe-zone clearances, treated as measurements; (b) any criterion the model scores that does not apply to the creative's genre; (c) the single model call being both observer and strategist.

## 3. Scoring, as implemented

`readiness = round(0.75 x strategic + 0.25 x technical pass rate)`; if no technical check could be verified, readiness = strategic.
Strategic = weighted mean over assessed checks of Strong 1, Opportunity 0.5, Weak 0. Weight of a check = its category weight under the objective (1 under General). Not applicable and Unable to verify are excluded from the denominator. Technical = pass share of Pass/Fail checks (aspect ratio, minimum resolution, length limit); never objective-weighted. Reproducible from stored criteria + `analysis_meta`: yes, every read.

Objective weights are in `methodology.ts` and `docs/signal-methodology.md`. Technical results are identical across objectives (tested). On the Nicole fixture the readiness spread across all seven objectives is 61 to 69.

## 4. Issues

Classes: CD confirmed defect, MW strategic methodology weakness, UA unsupported assumption, SV statistical validity, DT documentation/transparency, PO optimisation. Priority P0 to P2 as in the brief.

### Fixed in this pass

**A1 (CD, P0) Hook timings stated more precisely than the evidence allows.**
Stage 9-10. `claude.ts` hook schema (unconstrained numbers), `criteria.ts` `hookMomentCriterion`, `pipeline.ts`.
Before: frames sampled at 0 and 5 s; the model could report a face at "0:03" (a frame it never saw) and the code treated it as exact. A face first seen in the 0:05 frame was recorded as outside a 3 s window (Fail) although it may have appeared at 0:01.
After: the prompt requires the earliest provided frame; `snapToFrame` moves any other time to a frame the model saw; `resolveHookMoment` returns within / outside / ambiguous / not observed; ambiguous (the frame before was inside the window, this one outside) becomes **Unable to verify** with the gap stated, and carries no weight. Evidence text says "First seen in the sampled frame at ...". Verdicts for clear cases are unchanged.
Tests: `hook-evidence`/`engine-check` (76 checks) including the 0:05 case that previously failed.
Cost: none for the check itself.

**A2 (CD, P1) Opening coverage too sparse to support second-specific claims.**
`pipeline.ts` used 12 evenly spaced frames: on a 60 s ad the widest gap inside a 3 s window was 5 s, 11 s on 2 minutes.
After: `planFrameTimes` places frames every second to 0:03 then at the window edge (5 s for In-Stream), the rest evenly, up to 14. Measured widest gap inside the window: 5 s to 1 s (60 s ad, 3 s window), 11 s to 1 s (120 s ad); In-Stream 5 s window 6 s to 2 s. Gap after the window is unchanged to 1 s (60 s ad: 6 s to 6 s, 7 s for the 5 s case). Clips of 11 s or less are unchanged.
Trade-off: +2 frames (+17% image input) on clips over 11 s. The accuracy gain is measured as evidence coverage, not as model accuracy; the latter could not be measured (section 8).

**A3 (CD, P0) No evidence still produced a precise-looking score.**
`strategicScoreOf` returns 0 when nothing could be assessed, which reads as a measured Weak.
After: every assessment carries `evidence {assessed, unverified, notApplicable, completeness, insufficient}`; below 4 assessed strategic checks, the summary, app and PDF say "Limited evidence" with the counts. The score itself is not altered (no methodology change); the readiness number is no longer presented without that qualification.

**A4 (UA, P1) Prompt assumed every video is "short-form vertical" and every static ad 4:5.**
A 16:9 testimonial was judged under that frame. Prompt now states the real dimensions/orientation and tells the model not to assume a genre. Prompt also states that creative content is data, not instruction (prompt-injection hygiene). `PROMPT_VERSION` 3 to 4, so cached p3 judgements are not reused for new analyses.

### Confirmed, not changed (need your approval; each alters scores)

**B1 (MW, P1) No concept of creative genre or criterion applicability.**
`methodology.ts` never emits Not applicable for a strategic criterion, and the model's verdict enum has no N/A. A recruitment, service or testimonial ad is scored on "Product first appearance" and "Product visible duration" (Product category, weight 1 to 1.75), "Hook window face detected" is a Fail for a product demo with no face, and an awareness film is not exempt from message/CTA-type checks. Expected: marked Not applicable when the creative type or objective makes it irrelevant. Proposal: add an `applicable` flag to the judged-criterion schema (the model states, with a reason, whether the criterion applies to this creative), score N/A as excluded. Needs a methodology version bump to 2.1.0 and a validation run. Effect on cost: none. Not implemented because it changes scores.

**B2 (MW, P1) One design decision is counted several times.**
Measured on the Nicole structure with every other check passing: failing only "On-screen text coverage" costs 6 strategic points; failing the five text-related checks (text coverage, sound-off redundancy, message clarity in hook window, hook-window text, text legibility) costs 31 (100 to 69 under General; 100 to 65 under Lead generation). That cluster is 31% to 35% of strategic weight. The checks are conceptually distinct but largely co-determined by "has captions". Proposal: treat the cluster as one family with a capped combined weight (for example equal to two checks). Not applied: choosing the cap is a judgement that needs validation against human ratings.

**B3 (SV, P1) Absence in a sample is scored as a Fail.**
A face, motion or text never seen in the sampled frames is "No face detected": Fail. A face is not essential to a good ad (brief section 3). Also motion is inferred from stills (no frame differencing is used for that criterion; scene detection is used only for cut pace). Proposal: classify hook face/motion/text as Opportunity-capped (like Duration), and derive motion from consecutive frame differences. Not applied.

**B4 (MW, P2) Cut counts are a lower bound.**
Scene detection at 0.3 found 11 of 11, 9 of 9, 7 of 7, 5 of 5 cuts on high-contrast synthetic cuts (timing error 0.00 s), but only 5 of 32 (2 of 9, 1 of 7, 0 of 5, 2 of 11) when consecutive shots had near-equal brightness (flat colours of similar luma). Real footage differs from either, so the real miss rate is unknown. Because average shot length is duration / (cuts + 1), missed cuts make edits look slower than they are. Proposal: validate the threshold on a real authorised corpus before changing it; until then the evidence text already says "cuts counted in the file".

### Documented, no code change

- **C1 (UA, P1) Platform thresholds are mostly Level 4.** See section 6. Hook windows, ideal lengths, cut pace and safe-zone percentages are Signal heuristics unless an official page is cited; none are used as technical requirements (good). Safe-zone percentages were **not re-verified against platform documents in this audit** (no live verification was performed); they should be re-verified and the unverified ones qualified or removed.
- **C2 (DT) Speech onset is not measured; there is no transcription.** The model can see a speaker, not hear one; the reconciliation step already prevents a visual speaker from contradicting a measured onset.
- **C3 (SV) Safe-zone clearance is a model estimate per frame**, aggregated by taking the worst frame. Decorative or non-essential elements can produce false positives; frames are 1 to 2 s apart in the opening and up to ~7 s later. The evidence text already says "estimated from sampled frames".
- **C4 (DT) Momentum ("Creative momentum") is an AI reading of sampled frames.** The chart label already says "not measured viewer retention". `estimateAfter` is labelled an estimate, not a revised score. No CTR/CPA/ROAS is predicted anywhere.
- **C5 (SV) Benchmarks** compare only within client, format, placement, objective and method; medians need 3 peers and trends more. Three peers is a small sample; percentiles are suppressed below that. Raising the minimum is a product decision.
- **C6 (PO) Model separation.** One model call is observer and strategist. Splitting extraction from reasoning could improve consistency but cannot be justified without repeatability data (section 8). No change.

### Already resolved earlier (same workstream)

Audio onset "1:00" defect (root cause: first `silence_end` anywhere picking up a tail silence), seven audio states, speech/audio kept separate, reconciliation with bounded re-measure; recommendation title/edit mismatch (structured recommendation object, title-clause coverage, validated criteria counts, integrity validator, Brand/Agency gating). See `docs/signal-sprint-report.md`.

## 5. Measured results (synthetic ground truth)

`valset`: five generated videos with known duration, dimensions, cut times and audio onset (portrait, landscape and square; with and without audio track). Each run 5 times.

| Measurement | Result |
|---|---|
| Dimensions, duration | exact on all (5 of 5) |
| Audio onset | within 0.0002 s of the truth (0, 1, 2, 4 s); no-track file reported `no_track` |
| Cut detection, high contrast | 32 of 32 cuts, timing error 0.00 s |
| Cut detection, near-equal luma | 5 of 32 (limitation B4) |
| Planned frames extracted at the planned seconds | 100% (14/14, 13/13) |
| Repeat variation, 5 runs each | none: all deterministic outputs byte-identical |

This establishes the deterministic stage only. It says nothing about the AI stage.

## 6. Criterion classification (source hierarchy)

L1 published technical requirement, L2 published platform recommendation, L3 evidence-supported principle, L4 Signal heuristic, L5 unverified assumption.

| Criterion | Kind | Level | Measured by | Reliability |
|---|---|---|---|---|
| Aspect ratio, minimum resolution, length limit (technical) | requirement | L1 where `specs.ts` has an official source; otherwise Unable to verify | code | high |
| Aspect ratio fit, Resolution quality | guideline | L2/L4 (platform preferences; 1080 px guidance is Signal's) | code | high |
| Duration | guideline, capped at Opportunity | L2 for Demand Gen (10 to 60 s recommended) and In-Stream skip at 5 s; L4 for the rest | code | high |
| Hook window audio onset | guideline | L4 | code (ffmpeg) | high |
| Cut frequency vs pacing | guideline | L4 (numeric thresholds); L3 for "faster pace suits short-form" | code (scene detection) | medium (B4) |
| Hook window face / motion / text; Message clarity in hook | guideline | L3 for early hook; L4 for the second thresholds | AI over sampled frames | medium after A1/A2 |
| Safe-zone overlap | guideline | L2 where a platform publishes margins; the percentages here are L4/L5 until verified (C1) | AI estimate | low to medium |
| On-screen text coverage, Text legibility, Sound-off redundancy | guideline | L3 (many viewers watch muted) | AI | medium; clustered (B2) |
| Product first appearance / visible duration | guideline | L4; not applicable to some genres (B1) | AI over sampled frames, reported as "N of M frames" | medium |
| Native feel vs polished ad | judgement | L4 | AI | low |
| Static: legibility, product framing, scroll-stopping composition, message clarity | judgement | L3/L4 | AI | medium to low; none assessable as objective measurements |

No criterion is classified L5 outright. Safe-zone percentages and "Native feel" are the closest and are the first candidates for qualification.

## 7. Cost and time

- Added by this pass: +2 frames on clips over 11 s (about +17% of image input tokens for those calls), no extra model calls, no extra ffmpeg passes beyond the one `volumedetect` added earlier.
- Observed average A$0.045 per video came from four analyses; it is a small initial observation, not an operating average. The real figure can be computed from stored usage; every analysis records `tokens_input`/`tokens_output` (analytics event `analysis_completed`, and `meta.tokens` in `analysis_meta`). Cost across short/long/static/multi-placement and failed/retried runs was **not measured here**: no API key is configured in this environment, so no fresh analysis could be made.
- Latency of the deterministic stage on a 30 s 1080p file: a few hundred ms per ffmpeg pass (measured in the validation run); the model call dominates and was not measured.

## 8. What could not be done, and what each needs

| Item | Status | Needs |
|---|---|---|
| Fresh repeated analyses (repeatability, cost, A/B of sampling plans) | **Not measured** | `ANTHROPIC_API_KEY` in `.env.local`, ideally 10+ runs per asset with the cache bypassed; only synthetic or authorised assets |
| Accuracy vs human assessment | **Not done** | Marketing professionals using `docs/signal-human-evaluation-rubric.md` on a representative set |
| Platform requirement currency | **Not re-verified** | A pass over each cited page, updating `specs.ts` and `practices.ts` dates |
| Real-footage validation of cut threshold, safe-zone, face/motion | **Not done** | Authorised creative corpus with labelled ground truth |
| Quantitative false-positive/negative, relevance and unsupported-claim rates | **Not computed** | Human-labelled ground truth; no invented percentages are given |

## 9. Historical analyses

No stored score, finding, recommendation or `analysis_meta` was modified. Older analyses lack `hookUnverified` and `frameTimes`; they render exactly as before (their hook checks keep the old evidence text and verdicts). A1 therefore applies to new analyses only; historical hook verdicts remain as originally derived and are not reinterpreted. If you want them qualified, the remediation is re-analysis of the original file; no migration is proposed.

## 10. Scorecard

Scores out of 10, judged on evidence available. "Before" is the implementation at the start of this pass (which already included the audio and recommendation fixes). Dimensions marked unverified are not scored. **No overall rating is given**, because more than a third of the weight cannot be evaluated.

| Dimension | Weight | Before | After | Basis and limits |
|---|---:|---:|---:|---|
| Technical measurement accuracy | 15% | 7 | 7 | Exact on the synthetic set, deterministic. Limits: cuts of near-equal luma are missed (B4), no speech measurement, no real-footage test |
| Platform requirement accuracy | 10% | unverified | unverified | Sources are cited and dated, but not re-verified in this audit |
| Strategic assessment validity | 15% | unverified | unverified | No human comparison exists. B1, B3 suggest known over-penalisation |
| Scoring methodology integrity | 15% | 6.5 | 7 | Reproducible, objective-independent technical checks, honest N/A and unverified handling. A3 fixed. B1, B2 open |
| Recommendation accuracy and usefulness | 15% | 6.5 | 6.5 | Structure and consistency are tested; usefulness is unmeasured and rests on the same AI judgement |
| Evidence quality and explainability | 10% | 5.5 | 7 | A1, A2: sampled evidence no longer overstated. Safe-zone and motion remain estimates |
| Analysis repeatability | 10% | unverified | unverified | Deterministic stage proven; AI stage not run |
| Contextual intelligence | 5% | 5 | 5.5 | Prompt no longer assumes a format; no brand context, genre or applicability (B1) |
| Processing efficiency and reliability | 5% | unverified | unverified | Cost/latency not measured |

Provisional weighted mean of the dimensions that could be assessed (60% of the weight): before 6.3, after 6.9. This is not an overall rating and should not be quoted as one.

## 11. Regression coverage added

`engine-check` (76 checks): frame plan cap/ordering/coverage across durations and hook windows; the 0:05-versus-3 s ambiguity; snapping to real frames; unverified carrying no weight and appearing once; insufficient-evidence flag; technical identical across objectives; objective score spread bounded; AI/sampled judgements identical across placements. `valset-run` (30 checks): the ground-truth measurements above with 5-run determinism. Earlier suites (audio 52, recommendations 34, presentation 34, entitlements 86, audit-regression 28) pass unchanged.

## Addendum: B1 to B4 (approved and implemented 2026-12-08)

B1 (applicability), B2 (overlapping text weights), B3 (evidence-aware hook checks, measured movement) and B4 (cut detection) are addressed in methodology 2.1.0. Status: B1 resolved for the creative itself, partially for context (no user-supplied business or audience context yet); B2 resolved for the text group, with the category-count weighting (B2b) still open; B3 resolved; B4 detector replaced and measured, **not validated on representative footage**, so cut counts remain a minimum. Details, measurements and limits: [signal-methodology-2.1.md](signal-methodology-2.1.md).
