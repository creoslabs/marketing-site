# Signal analytical reliability remediation: completion report

17 December 2026. Answers the sprint brief "Mandatory analytical reliability and commercial release remediation", sections A to K.
Production: https://signal.creos-labs.com, HiSmile workspace only, read-only. Engineering ran no paid analysis and changed no customer
record. Working register with every finding and its evidence: `docs/signal-sprint-2026-12-17-register.md`. Raw production captures are
in `.signal-audit/` (git-ignored, never committed).

Provenance labels used below: **production** (read on the live site), **PDF** (exported from production and read), **local
reconstruction** (this code applied to text captured from production), **test** (automated test), **not measured**.

## A. Executive summary

**Resolved and verified on production (deployed through 5a55e09):**
- Recommendation headings: on all 18 production reports (159 recommendations), headings failing the grammar check 40 → 0 and
  category-only "Improve …" headings 31 → 0; no generic or broken Fix First. Counts, classes and scores unchanged.
- Damaged sentences in recommendation text 6 → 0 (two causes found and fixed at source; stored text repaired at display).
- Length advice per placement (no 60/61-second jump, no TikTok figure for Meta or YouTube) and safe-zone advice naming the most important
  element first, on stored reports as well as new ones.
- Library and report offer the same recovery action ("Retry to score" on the 3 incomplete analyses).
- PDFs: 15 of 15 exportable reports exported; every score and all 118 model-written headings match the app.
- Report preview shows the whole creative (static report measured: displayed ratio = image ratio).

**Built and deployed, not yet exercised on production:** strict-mode frame reading (with fallback), recovery of a video from its saved
frames, one automatic recovery in a fresh request, per-attempt diagnostics. These run only when an analysis runs, and none has been run
since deploy (paid; authorisation requested).

**Pending push (local, all checks pass):** two edits with a mid-sentence full stop ("…in one line. summarizing that…") are joined at
display (`withJoinedFragments`). Present before the sprint.

**Unverified:** API acceptance of the strict schemas (needs the API key; fallback keeps analyses working either way); first-attempt and
eventual completion after the fix; fresh and unseen creative output; real-world safe-zone precision and recall.

**Commercial blockers:** no new defect is known on existing reports. Generalisation to unseen creative and the 98% completion target are
not yet established (section F, G).

## B. Root cause accountability register

| ID | Observed | Root cause | Why earlier fixes and tests missed it | Change (files) | New tests | Before → after (production) | Status |
|---|---|---|---|---|---|---|---|
| SIG-029 | 3 of 13 fresh videos unscored, "frames … not readable" | Frame-reading answer complete (6,058–6,630 tokens) but its frames list not an array (`unreadable`); the second attempt cannot fit the 300 s Hobby limit (needs the first reading to end within ~44 s; readings take 53–77 s) | No run recorded why an answer failed or how long a reading took; the retry budget was only unit-tested with short timings | Strict tool use + fallback (`strict-schema.ts`, `evidence-prompt.ts`, `assess-prompt.ts`); per-attempt record and failure stage (`EVIDENCE_FAILURE`); recovery from saved frames (`pipeline.ts` `RetainedVideo`, `run-analysis.ts`, `recover-run.ts` `retainedFromStored`); one automatic recovery (`auto-recover.ts`, POST on `/api/cron/analysis-retry`); `recoveryAction` for library and report | strict-schema, strict-fallback, retained-recovery (11), analysis-time | Library "Reupload to score" ×3 → "Retry to score" ×3 (production); completion after fix: not measured | PARTIAL |
| SIG-030 | Fragment headings ("Show a second person's before/") | Headings were prefixes of the edit cut by heuristics; a cut the validator missed shipped | Validator was a list of known bad endings; tests used the same live examples the rules were written from | `rec-heading.ts` (change vs preserve clauses, verb + complete object + required complement, one grammar check, chooser); final gate in refiner and before display (`ensureHeading`, `gateHeadings`); model returns `heading` and `preserve` (assess prompt 5) | heading-challenge (dataset A + 107 cases) | 40 → 0 failing headings | PASS (existing reports) |
| SIG-031 | "…easier to."; text starting mid-quote; open reference brackets | (1) "see" in "easier to see (F@59)" read as a reference introducer; (2) sentence splitting ignored straight quotes, so a claim filter dropped half a quoted disclaimer; (3) `boundText` cut long sentences at a comma inside a bracket | Validator did not treat a stranded infinitive or an open reference list as unfinished; no test text had straight-quoted disclaimers with full stops | `rec-refine.ts` `humaniseRefs`, `editorial.ts` (`sentencesOf`, `boundText`, `maskedSpans`, `withClosedReferences`, `withoutDamagedClauses`, `withJoinedFragments`), `judgements.ts` | heading-challenge (SIG-031 blocks) | 6 → 0 damaged texts; 2 mid-sentence stops fixed locally | PASS (2 pending push) |
| SIG-032 | 23–31 "Improve <check>" headings | The generic heading was the validator's fallback, not a lack of instructions | Fallback was the designed behaviour | Chooser + complete category actions (`categoryAction`) | final-pass, heading-challenge | 31 → 0 | PASS (existing reports) |
| SIG-033 | 34 s / 60 s targets for every placement | `measuredFindings` kept the worst placement's sentence; `specificMeasured` used its "workable" figure for all; tie order made 61 s jump to 60 | A test locked the inheritance in (specific-measured.test.ts) | `duration-advice.ts` (each placement's ideal, grouped, guideline said as such, platform behaviour as fact); model "shorten the whole ad" dropped when length is measured; pace issues not attributed to placements; stored reports re-presented (`withCurrentMeasuredFindings`) | duration-advice (149), measured-presentation | "Cut a version of 34/60 seconds or less" ×13 → "Cut a 15-second version for Meta Stories and TikTok" (45 s report: only the two placements it falls short on) | PASS |
| SIG-020 | Safe-zone named the nearest element | Check kept only the deciding shortfall's element | Owner decision pending until this sprint | Ranked elements (`evidence.ts` `meaningfulBoxes`, `elementName`; `score.ts`; `view.ts`); disclosure or headline raises priority; level unchanged | safe-zone-priority (5) | e.g. "Move the purple product box upside down up" → "Move the disclaimer and the purple product box above the bottom interface" | PASS (wording); precision/recall not measured |
| SIG-021 | Preview cropped ~8% (1280) / 36% (390) | `object-fit: cover` in a fixed box | Fixtures had no frameless creatives | `figma-report.tsx`, CSS (dark stage, measured ratio) | e2e "report preview shows the whole creative" (6 cases × 3 sizes) | Production static: displayed ratio 0.563 = image 0.563 | PASS |
| SIG-026 | Safe-areas card alone on last page (6 of 8) | Continuation page merged into Technical page pushed the card out | No pagination ranking test | `report-html-figma.ts` (joined vs separate layouts ranked) | report-pdf.render (27) | 12 of 13 fixtures keep the card on the Technical page; production 4-placement report (d3275fac) still has it alone (long safe-zone text) | PARTIAL |
| SIG-027 | Hydration error from viewer time zones | Dates formatted in viewer's zone on client, UTC on server | No server/client zone test | `dates.ts`, `use-viewer-zone.ts`, five components | dates.test (13, incl. control proving old code fails) | No hydration error on production report pages | PASS |
| SIG-028 | Validation version unchanged after rule changes | Label not bumped | No check | `VALIDATION_VERSION` 2026-12-17.1; report data carries `versions.generated` and `versions.presentation` | — | Live data now carries both | PASS |
| Cache | Same-organisation workspaces could reuse each other's cached reading | Cache scoped per organisation | — | `cacheScope` per client workspace | brand-profile (13) | Applies to new analyses | PASS (local) |
| Deploy | 87e85a1 refused: 13 functions on Hobby | New route file | No route-count check | Handler moved into existing route; route set compared with last good deploy before each release | analysis-time | 55df655, f004330, 5a55e09 deployed | PASS |

## C. Individual production analysis register

Before: production 17 Dec before deploy. After: production after f004330/5a55e09. Headings and text checked by the same grammar checks.
Incomplete analyses cannot be exported (409, by design).

| Report | Creative | Format | Score before | Score after | Status | Recs | Failing headings | Generic headings | Damaged text | PDF pages |
|---|---|---|---|---|---|---|---|---|---|---|
| `dfacb761` | 1804728437481065_1080 | static | 56 | 56 | scored | 5 → 5 | 2 → 0 | 2 → 0 | 0 → 0 | 5 |
| `9b00bcdd` | 2635561113579092_1080 | static | 56 | 56 | scored | 5 → 5 | 2 → 0 | 2 → 0 | 0 → 0 | 5 |
| `19a2767d` | 1854474455867900_1080 | static | 56 | 56 | scored | 1 → 1 | 0 → 0 | 0 → 0 | 0 → 0 | 4 |
| `86901487` | 1546091817331648_1080 | video | 67 | 67 | scored | 13 → 13 | 5 → 0 | 3 → 0 | 0 → 0 | 9 |
| `44cacfef` | 1570456304470914_1 | video | 59 | 59 | scored | 11 → 11 | 1 → 0 | 1 → 0 | 1 → 0 | 9 |
| `d3275fac` | 1508351223712889_1 | video | 69 | 69 | scored | 12 → 12 | 4 → 0 | 3 → 0 | 0 → 0 | 9 |
| `a66ba448` | 1801500574166541_1080 | video | — | — | incomplete | 4 → 4 | 2 → 0 | 2 → 0 | 0 → 0 | not exportable |
| `80f902b8` | 1557030863105998_1080 | video | — | — | incomplete | 4 → 4 | 0 → 0 | 0 → 0 | 0 → 0 | not exportable |
| `d8480bb8` | 809976442137003_1 | video | 65 | 65 | scored | 11 → 11 | 4 → 0 | 3 → 0 | 0 → 0 | 8 |
| `649d4ca9` | [card number redacted]_1 | video | 64 | 64 | scored | 12 → 12 | 4 → 0 | 2 → 0 | 0 → 0 | 9 |
| `a39a4f34` | 1367462695462883_1 | video | 55 | 55 | scored | 11 → 11 | 1 → 0 | 1 → 0 | 2 → 0 | 9 |
| `9f84e7ef` | 2949559188722495_1 | video | 56 | 56 | scored | 10 → 10 | 2 → 0 | 1 → 0 | 2 → 0 | 8 |
| `cdf14da9` | 997748063241210_1 | video | 58 | 58 | scored | 9 → 9 | 1 → 0 | 0 → 0 | 0 → 0 | 7 |
| `ed039271` | 1389799802614653_1 | video | 64 | 64 | scored | 8 → 8 | 4 → 0 | 4 → 0 | 0 → 0 | 7 |
| `bce0d36c` | 1312941641018526_1080 | video | — | — | incomplete | 8 → 8 | 2 → 0 | 2 → 0 | 0 → 0 | not exportable |
| `87e25941` | 1753327719432201_1 | video | 63 | 63 | scored | 12 → 12 | 3 → 0 | 2 → 0 | 1 → 0 | 9 |
| `eefa4ef5` | 985761814418965_1 | video | 59 | 59 | scored | 13 → 13 | 1 → 0 | 1 → 0 | 0 → 0 | 9 |
| `6bae3db0` | 2585358225288721_1 | video | 62 | 62 | scored | 10 → 10 | 2 → 0 | 2 → 0 | 0 → 0 | 9 |

Evidence mismatches: none found (every safe-zone edit names measured elements). Duplicate headings: 0 in all reports. Placement
attribution: length advice now lists each placement with its own target; pace issues are the creative's. One evidence fragment remains
uncertain ("without any visual evidence (e.g. a flat) showing …", 87e25941): not provably damaged, not changed.

## D. Incomplete analysis investigation (a66ba448, 80f902b8, bce0d36c)

- **Failure stage:** frame-reading response validation (`v3Evidence.problem = unreadable`), confirmed from the stored record (owner's
  query): complete answers of 6,058–6,630 output tokens, 55–62 s each, one attempt each.
- **Cause:** the model wrote the frames list in a form that did not parse as a list; no second attempt fitted the time limit.
- **Recovery:** possible without the original file (saved frames, transcript and measurements are kept). The library and report offer
  "Retry analysis"; the retry reads only the model stages again and is charged only if it scores.
- **Reanalysis needed:** yes, of the model stages only; original file not required.
- **Credit consumed:** no (incomplete analyses are refunded; usage 28 of 1,000 unchanged by them).
- **Recurrence:** strict mode prevents this failure shape; if the API refuses the schema the earlier mode is used. Detected by the
  per-run log event `signal analysis reliability` (attempt problems, stage, timings) and the queries in
  `docs/signal-reliability-monitoring.md`.

## E. Before and after examples

| Supplied failure | After | Source |
|---|---|---|
| "Show a second person's before/" | "Show a second person's before/after" | Local reconstruction and test; production showed "Show a second person's alongside …" on 55df655 (old candidate), fixed in f004330 by the possessive rule |
| "Frame the shot so both the top" | "Frame the shot so both the top and bottom teeth are clearly visible together" | Production (deployed read-time) |
| "Add a single summary line late in the video that states plainly" | "Add a single summary line" | Production |
| "Add an on-screen caption to see a difference'" | "Add an on-screen caption summarizing the spoken line" | Production |
| "Move the purple product box upside down up" | "Move the disclaimer and the purple product box above the bottom interface" | Production |
| "Keep the disclosure exactly as shown" | "Adjust the caption to reflect that the examples given are from staff" | Production |
| "…making the stated color difference easier to." | Root cause fixed ("easier to see (at 0:59, 1:01)") | Test; the stored text is regenerated at read time |
| "Cut a version of 34 seconds or less" (all four placements) | "Cut a 15-second version for Meta Stories and TikTok" (30 s for Reels and Shorts in the edit) | Production |

None of these came from a newly generated analysis (none has run since deploy).

## F. Testing and generalisation

| Set | Size | Result |
|---|---|---|
| Unit tests (vitest) | 1,251 (1,224 run, 27 skipped: PDF rendering and live-data checks gated by environment flags) | 1,224 passed, 0 failed |
| Dataset A (known production failures, written as patterns) | 6 heading patterns, 10 broken-heading negatives, sentence-integrity cases | all pass |
| Dataset B (independent challenge cases) | 107 | first run 94 (87.9%); after general fixes 107 (not independent) |
| Duration boundaries | 18 lengths × 8 placement sets + rules (149) | all pass |
| Browser: desktop fixture suite | 80 | 80 passed (before the last two pushes; no UI change since) |
| Browser: helper's full fixture run | 192 passed, 48 skipped (desktop-only) | 0 failed |
| Production reports | 18 reports, 159 recommendations | 0 failing or generic headings, 0 damaged sentences (2 mid-sentence stops pending push) |
| Actual PDFs | 15 exported, 122 pages | 15/15 scores and 118/118 model headings match; optional counts match (3 checked); 9 pages of one viewed; no overlap or clipping |
| Library, dashboard, Insights, Compare | production | dashboard video 62 (12) and static 56 (3) match; Insights median 63 (12 videos, range 55–69) and 56 (3) match; Compare scores match reports |
| CSV | built from the Compare rows | not downloaded (needs your permission) |
| Fresh and unseen creative | 0 | **not run** (paid) |
| Vision failure recovery | tests only | not exercised on production |

## G. Reliability and cost

| Metric | Value |
|---|---|
| First-attempt completion | NOT MEASURED since the fix. Before: 10 of 13 fresh videos (77%) completed on their only attempt |
| Eventual completion | NOT MEASURED since the fix |
| Average retries | NOT MEASURED |
| Frame-reading time | 53–77 s per video (production record, 13 videos) |
| Processing time per analysis | NOT MEASURED (now logged per run) |
| AI calls per analysis | 1 transcription (video with sound), 1 frame reading, 1 assessment; a failed reading now adds 1 frame reading in a recovery |
| Estimated cost per analysis | NOT MEASURED (tokens now logged; prices must be applied) |
| Cache reuse | NOT MEASURED |
| Heading fallback rate | 0 of 121 model-written recommendations on production use a category action |
| Generic heading rate | 0 of 159 |

## H. Deployment

- Commits: 87e85a1 (refused by Vercel, 13 functions), 55df655, f004330, 5a55e09 (live). One small fix pending push.
- Environment: Vercel production (Hobby), https://signal.creos-labs.com, verified serving each commit.
- Versions: scoring methodology 3.0.2 (unchanged); evidence 2; transcription t2.s1; assessment prompt 5 (new analyses); validation
  2026-12-17.1.
- Database: no schema change, no migration. Historical analyses not rewritten: stored scores stay; recommendations are re-presented by
  today's rules at read time (measured findings only when re-derivation scores identically), and the report data says which versions
  generated it and which present it.

## I. Release gates

| Gate | Status | Evidence | Sample | Outstanding | Next action |
|---|---|---|---|---|---|
| 1 Analysis reliability | PARTIAL | Causes established; recovery and strict mode built and tested; library/report action consistent | 3 incomplete, 13 fresh | Completion after fix not measured; strict schema acceptance unverified | Authorised analyses (J) |
| 2 Editorial integrity | PARTIAL | 0 failing headings, 0 damaged sentences on production; challenge set 88% first run | 18 reports, 107 cases | Fresh unseen output not inspected; 2 fixes pending push | Push; held-out analyses |
| 3 Actionability | PASS | 0 category headings, 0 generic Fix First, 0 preserve-as-action; counts unchanged | 18 reports, 159 recs | — | Re-check on fresh analyses |
| 4 Analytical accuracy | PARTIAL | Per-placement length methodology; prioritised safe zones; no unsupported quotes or brand context | 18 reports | Safe-zone precision/recall not measured; TikTok ideal length calibration open | Owner decision; labelled set |
| 5 Output consistency | PARTIAL | App = PDF (15/15 scores, 118/118 headings); dashboard, Insights, Compare match | 15 PDFs | CSV file not downloaded; measured headings checked in app, PDF titles via model set | CSV download with permission |
| 6 Visual and technical quality | PARTIAL | Preview uncropped (production); no hydration errors; versions recorded | 1 production report measured, fixtures | PDF: card alone on last page in a 4-placement production report; part-empty pages | Owner decision on PDF trade-off |
| 7 Regression protection | PASS | 1,224 unit, browser suites, tsc, eslint, design check, build; route set checked | — | 27 skipped tests are environment-gated | — |
| 8 Production verification | PARTIAL | 5a55e09 live; all reports, PDFs, Compare, dashboard, Insights checked | 18 reports | No fresh or unseen analysis; vision outcomes not measured | Authorised analyses |

## J. Owner actions

1. Push the pending fix (two mid-sentence full stops).
2. Run `scripts/check-strict-tools.ts` with the API key (a few cents) to confirm the strict schemas; the fallback covers a refusal.
3. Authorise paid analyses: the 3 incomplete retries (3 credits if they score, about $0.50 AI) and a held-out set of 20 unseen creatives
   (about $3–5 AI, 20 credits; estimates from measured answer sizes): 4 spoken UGC, 3 demonstrations, 3 silent, 2 music-only, 4 statics,
   2 under 15 s, 2 over 75 s, at least 6 from other brands if you hold authorised assets, mixed placements.
4. Decide: PDF trade-off (part-empty page vs split Technical page); TikTok's 15 s ideal against TikTok's own 21–34 s (a scoring change).
5. Optional: Vercel Pro lifts the 12-function, 300-second and daily-cron limits that shaped this sprint.

## K. Release recommendation

**READY FOR CONTROLLED PILOTS ONLY.** Every defect found in the 18 production reports is fixed and verified on production, the app and its
PDFs agree, and no score changed. But the fixes are proven on existing reports, not on creative Signal has never seen; the strict
frame reading that removes the main failure has not yet run on a real analysis; and completion after the fix is unmeasured. Those three
need the authorised analyses in J before an independent commercial audit.

## Update: authorised retries (17 Dec, on 0bad9d9)

The owner authorised retrying the 3 incomplete analyses and a held-out set of 20. Retries ran through the new saved-frames path:

| Analysis | Outcome | Time | Credit |
|---|---|---|---|
| a66ba448 | **scored** (first video recovered without a re-upload) | 136 s | 1 |
| 80f902b8 | assessment step failed; the run threw and the analysis was marked failed, leaving the library and its report (defect, fixed below) | 133 s | 0 |
| bce0d36c | still unscored: the frame reading was unreadable again | 123 s | 0 |

Eventual completion of the 13 fresh videos is now 11 of 13 (85%); first-attempt completion after the fix is still not measured (no new
analysis has run). This sample is far too small for the 98% target.

Defects found by the retries, fixed locally (pending push): a failed recovery now rolls back (rows and status restored); the analysis the
incident left "failed" can be recovered; the assessment's answer budget rises to 12,000/16,000 tokens for the new heading and preserve
fields; each attempt records whether strict mode was used and the shape of an unusable answer. Whether the API accepts the strict
schema is still unverified and is now the most important open question for SIG-029: bce0d36c's repeat is consistent with a refusal.

The held-out set of 20 has not run: it needs creatives the owner is authorised to analyse, and a workspace to run them in (running
another brand's creative in the HiSmile workspace would mix it into that client's library and insights).

Gate 1 stays PARTIAL; the recommendation stays READY FOR CONTROLLED PILOTS ONLY.

## Update: retries after the rollback fix (17 Dec, on 3e6641a)

80f902b8 (repaired) and bce0d36c both scored (65 and 62). All 13 fresh videos are now scored, 3 after one recovery each; the library has no
analysis waiting for a retry or re-upload. Five presentation defects found in the recovered reports are fixed locally and pending push
(register, "Retries after 3e6641a"). First-attempt completion after the SIG-029 fix remains unmeasured; gate 1 stays PARTIAL.
