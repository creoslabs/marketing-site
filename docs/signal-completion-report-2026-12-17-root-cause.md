# Signal: root-cause remediation and regression prevention — completion report (17 Dec 2026)

Scope: the "Mandatory root-cause remediation and regression prevention" brief, sections 1–19. Reference dataset: the HiSmile workspace only
(18 analyses). Statuses: PASS / FAIL / BLOCKED / NOT TESTED. This report is updated after the deploy is verified (section E).


## Production check of 0024590 (17 Dec, read-only, HiSmile)

- All 18 reports load and are scored; **every score unchanged**. Headings: 166 recommendations, 0 fail validation, 0 damaged texts,
  0 duplicate headings, 0 "Improve …". The reported headings are fixed live: "Add captions showing the link", "Tighten the exchange",
  "Add a brief on-screen note clarifying that brushing is to remove staining residue", "Add a clear 'hismile' brand marking visible from the
  early application scenes", "Close the silent gap between the tease and reveal".
- 19a2767d: the model had written six recommendations, including the CTA one; the static-format filter had removed all six because
  their instructions named a time. With only the time removed they show, the CTA change leads ("Add a call to action above the bottom safe
  zone"), agreeing with the summary. Coverage found the CTA already covered and added nothing.
- **Regression found and fixed (pending push):** the safe-zone change gave its recommendation one moment per named element. Two
  merge rules then folded unrelated recommendations into it (`sameProblem`'s caption rule: the safe-zone instruction names "the caption";
  `sameEdit`'s same-element rule), and in duplicate mode two instructions were lost (a39a4f34 "Bring forward a brief visual cue",
  86901487's legibility edit). Fix: the safe-zone recommendation carries only its most important element's moment (the others stay in its
  evidence), and neither rule folds the safe-zone edit into an edit not about the interface. Regression tests reproduce both (fail on
  0024590, pass now).
- The first deploy (91981d0) failed at the new pre-build gate under Vercel's `NODE_ENV=production`; fixed in 0024590 (`NODE_ENV=test`).


## Production check of d5eef58 (17 Dec, read-only, HiSmile)

- 18/18 load and scored; **every score unchanged**. Against the capture before this round (d9b2c73): **no recommendation lost** except
  19a2767d's safe-zone item, folded by the existing bottom-of-frame rule into "Add a call to action above the bottom safe zone" (its
  instruction keeps "move key content up out of the bottom interface margin"). New: 19a2767d's 6 model recommendations and dfacb761's
  message-clarity item (previously deleted by the static filter), 87e25941's legibility item (previously merged away), and one coverage
  item on 80f902b8 (text legibility). Totals: 177 recommendations, 135 recommended changes, 42 optional.
- An independent sweep (the older title checker, internal-label and scoring-language searches) found, on items newly visible on statics:
  a heading cut on "relative" (dfacb761), a heading cut inside "peroxide / maximum" (6bae3db0), "the on-screen text-N" labels in problem
  texts (dfacb761, 19a2767d), and scoring language in the coverage item's instruction ("which keeps this from the top level"). Also found:
  a pre-existing regex in `intentsOf` written with backspace characters instead of word boundaries (it never matched); fixed, no live
  output changes. All fixed with tests (pending push).


## Production check of 717a8bb (17 Dec, read-only, HiSmile)

18/18 load and scored, **every score unchanged**; 177 recommendations (135 changes, 42 optional), none lost against the pre-round capture
except 19a2767d's safe-zone item (folded by design into the CTA change). 0 headings failing validation, 0 damaged texts, 0 duplicate
headings, 0 "Improve …", 0 leaked block labels ("text-N") on any page. Live: "Reshoot or re-edit the sequence so the viewer sees the can
being used", "…relative to the other label lines". The older checker flags 2 headings judged acceptable ("…near the close": noun;
"Show a second person's before/after": the instruction's own noun). Remaining: on the two statics, the summary's top-priority lines still
showed "(at 0:00, …)" — they were copied before the still-image tidy and never passed through it; fixed locally (`forDisplay` now tidies
every summary line and the Fix First card), test added, pending push.

## A. Executive summary

| | |
|---|---|
| Implementation status | Implemented locally, all automated checks pass; **production verification pending the push**; fresh-analysis verification **BLOCKED** |
| Confirmed root causes | 7 (register below) |
| Systemic fixes | 9 (headings ×3, coverage ×2, counts, safe-zone evidence, duration specificity, regression gate) |
| Remaining failures known | 0 in the HiSmile capture (after the fix, locally); production NOT TESTED until deploy |
| Outstanding verification | production re-check of 18 reports and PDFs (after push); ≥10 fresh analyses (BLOCKED: no authorised creatives or test workspace) |

## B. Root-cause register

| Issue | Root cause | Why previous fixes failed | Changed | Permanent correction | Regression tests | Status |
|---|---|---|---|---|---|---|
| Incomplete headings ("…showing so muted viewers…", "…that brushing is to remove", "…benefit happens") | Headings are excerpts cut from the instruction, but every check (`headingProblems`, `titleProblems`) judged the heading **alone**, so a quotation deleted from the middle or a clause stopped before its object reads as grammar. Scoring and the 70-char/12-word cap also favoured shorter (cut) headings. | Each round added word-class rules to the heading-only check for the shapes seen (broken_phrase, dangling_end…); a new shape passed. My 0bad9d9 measure ("0 failing headings") used the same blind check. | `rec-heading.ts`: `excerptProblems`, `faithfulHeadings`, chooser scoring; `rec-refine.ts`: `titleFor`, `headingValidation`, `ensureHeading`, caps 84 chars/16 words | Every heading is checked **against its source**: nothing taken out from between its words where the word before needed it; no end inside a phrase or clause (verb complements, participle destinations, ranges, infinitives, clause verbs). A faithful excerpt of the primary action always exists as a fallback. The final gate (`gateHeadings`, read time) applies the same validation. | `regression.test.ts`, `final-pass.test.ts`, `live-verification.test.ts`, `heading-challenge.test.ts` | Local PASS; production pending |
| Heading contradicts its instruction ("Caption the key spoken lines" on "Trim or fill the gap…") | The last fallback picked a template by the **criterion**, never checked against the instruction. The model's own heading was rejected by a 50–60% word-overlap test. | My 3b6d020 test passed only because I wrote the model's words ("silent gap") into the test's problem text: it fixed the example, not the class. | `rec-heading.ts`: `headingConsistent`, `sameKindOfEdit`; `rec-refine.ts`: fallbacks gated | Any heading not taken from the instruction (model, template, structured) must be about what the instruction and problem mention (a content word) **and** ask for the same kind of edit (add / reduce / move / change / emphasise / extend / film / support). The model's heading, written to stand alone, is preferred when it passes. | `regression.test.ts` "a template heading…" | Local PASS; production pending |
| Material weakness with no recommended change (static, sales, CTA 0/100) | v3 creates recommendations only from model **issues**; a category rated 0 with no issue produces none. The model put the CTA idea in `alternativeTests` (experiments). Separately, on statics the format filter **deleted whole actions** containing any timestamp (e.g. "0:00" from a frame reference). | No rule linked scores to actions; the 2.x fallback that did was skipped for v3. | New `v3/coverage.ts`; `live-data.ts` (v3 assembly); `rec-refine.ts` `withoutStillTimes` | Every material weakness (assessed level 0–1, or level 2 at ≥15% weight for the objective) is accounted for: an existing change; else the model's experiment on it, made an instruction; else an action from the category's own rationale. Optional-only actions become recommended changes. One bounded retry if output checks remove it; anything still uncovered is recorded (COVERAGE_GAP). On statics only the time is removed, not the instruction. | `v3/coverage.test.ts` (shows the defect on the old path) | Local PASS; production pending |
| Counts ("6 recommended changes" over 4 + 2 optional) | Each report section counted its own list inline; the Platform tab and the Creative tab counted optional items; the v3 Fix First line counted by class over every item, ignoring optional and status. | No shared count; earlier fix (83b9361) corrected only the Overview line. | `presentation.ts` `recCounts`/`recCountText`; `figma-report.tsx` (5 sites); `report-facts.ts` | One helper: recommended changes and optional refinements apart, each recommendation once, over the list the section shows. | `rec-counts.test.ts` | Local PASS (UI checked at 1280/390, dark/light); production pending |
| Safe-zone evidence points to the wrong moment; estimated positions labelled measured | The check's evidence frame was the **deepest shortfall's**, not the named element's; finding times were sorted ascending; the finding's source "measured" mapped to "Measured from the file". | Not previously addressed. | `v3/score.ts`, `v3/recommendations.ts`, `v3/view.ts` | Evidence frames follow the named elements, most important first (level unchanged); labelled "Read from sampled frames". | `safe-zone-priority.test.ts` (fails on old code), `safe-zone-fixtures.test.ts` (18 controlled fixtures, 3 placements) | Local PASS; production pending |
| All placements "Review" | Status = readiness < 85; the model's usual level 3 caps readiness near 81. A **calibration** matter, not a safe-zone defect: fixtures show compliant creatives pass. | — | none (scoring) | Documented for the owner (`discrepancies-and-open-decisions.md`). | `safe-zone-fixtures.test.ts` | Owner decision |
| Same generic duration instruction on 14/15 videos | The instruction always said "keep the opening hook, the core message and the closing call to action", even for creatives with no CTA. | Title is legitimately the same where the problem is the same; the instruction was never made specific. | `v3/duration-advice.ts`, `v3/recommendations.ts` | Names this creative's moments from its evidence (hook, product, message, CTA with times); never asks to keep a CTA the creative lacks. Guideline vs platform rule wording unchanged. | `duration-advice.test.ts` | Local PASS; production pending |

## C. Before and after (HiSmile capture after d9b2c73, re-run locally with the fix)

| Analysis | Before | After |
|---|---|---|
| 86901487 | Add a caption showing so muted viewers know how to act | Add captions showing the link |
| 86901487 | Tighten the exchange so the move from '…' to the breath-fresh benefit happens | Tighten the exchange |
| 44cacfef | Add a brief on-screen note clarifying that brushing is to remove | Add a brief on-screen note clarifying that brushing is to remove staining residue |
| 44cacfef | Add a clear 'hismile' brand marking visible | Add a clear 'hismile' brand marking visible from the early application scenes |
| 80f902b8 | Caption the key spoken lines (instruction: trim or fill a gap) | Close the silent gap between the tease and reveal |
| 87e25941 | Include a brief or split-screen of the before and after teeth shots | Include a brief side-by-side or split-screen of the before and after teeth shots |
| 9f84e7ef | Add on-screen text alongside the spoken CTA directing viewers | …directing viewers to the specific purchase action |
| a66ba448 | Add a brief on-screen reminder caption partway through the section | Reinforce the 'two jobs' message visually during the technical mid-section (model heading) |
| 19a2767d | 1 recommended change (safe zone); CTA only as an experiment | + "Add a direct call-to-action element … near the bottom of the image" as a recommended change (expected; production pending) |

Across the 127 judged headings: 14 failed the new validation before; 0 after. Unseen variations (other industries) and 37 generated
combinations are in `regression.test.ts`.

## D. Automated test results

- `npx vitest run`: 83 files, **1,452 passed, 0 failed, 27 skipped** (after the fixes found on production).
- `npm run test:regression` (13 files): **640 passed** in about 2 s; runs before every build (`prebuild`). The first push (91981d0) failed
  on Vercel at this gate: Vercel builds with `NODE_ENV=production`, under which 5 tests fail ("promisify is not a function", jsdom
  environment). Production kept serving d9b2c73. The script now sets `NODE_ENV=test`; `NODE_ENV=production npm run build` passes.
- `npx tsc --noEmit`, `npx eslint` (changed files), `npm run check:design`: clean. `npm run build`: exit 0. Route set identical to 6e4220d.
- Reproduced the original failures on the pushed code (3e6641a/d9b2c73): `regression.test.ts` independent checks (5 fail on old code),
  `final-pass.test.ts` kept-apart headings, `coverage.test.ts` (asserts the old path has no CTA change), `safe-zone-priority.test.ts`
  (frame order fails on old `score.ts`), `heading-challenge.test.ts` moment brackets.
- Changed test expectations (documented): `rec-refine.test.ts` title cap 70 → 84 (the cap itself changed); two `live-verification.test.ts`
  exact headings now accept the short or the complete form (both whole).

## E. Historical analysis verification

Read-only checks of all 18 HiSmile reports on production (captures in `.signal-audit/`, git-ignored), after 0024590, d5eef58 and 6a455cd.
Every fix applies at read time; no analysis was re-run and no score changed (18/18 identical at every check).

| Analysis | Before (d9b2c73) | After (6a455cd) | Historical or systemic | Reanalysis needed |
|---|---|---|---|---|
| 86901487 | "Add a caption showing so muted viewers know how to act"; "Tighten the exchange so the move from '…' to the breath-fresh benefit happens" | "Add captions showing the link"; "Tighten the exchange" | Systemic (heading checks) | No |
| 44cacfef | "…clarifying that brushing is to remove"; "Add a clear 'hismile' brand marking visible" | "…to remove staining residue"; "…visible from the early application scenes" | Systemic | No |
| 80f902b8 | "Caption the key spoken lines" on a gap-trimming edit | "Close the silent gap between the tease and reveal"; a text-legibility change added by coverage | Systemic | No |
| 19a2767d | 1 recommended change; CTA only as an experiment | 3 recommended changes + 3 optional; first: "Add a call to action above the bottom safe zone" (material weakness), matching the summary | Systemic (static filter) | No |
| d8480bb8 | 6 changes + 5 optional (audit: "6 recommended changes" on the Platform tab over 4 + 2) | 6 changes + 5 optional; every count now from one helper | Systemic (counts) | No |
| a66ba448, bce0d36c | incomplete before 17 Dec retries | scored 70 / 62; headings valid | Historical | Retried earlier (authorised) |
| all 18 | — | 177 recommendations (135 changes, 42 optional); 0 headings failing validation; 0 damaged texts; 0 duplicate headings; 0 "Improve …" | — | — |

Survives refresh and export: yes (the report page, shared page and PDF read the same assembled data; checked by reloading and exporting).

## F. Fresh analysis verification

**BLOCKED.** No authorised creatives or isolated test workspace are available (the repo holds only Signal's own promo renders; running
another brand's creative in the HiSmile workspace would mix it into that client's data). Steps: (1) provide ≥10 creatives you are
authorised to analyse, including a non-dental brand, a static without a CTA, a static with one, a silent video, and a known
safe-zone-compliant and non-compliant creative; (2) create a test workspace; (3) upload through New analysis on the deployed build;
(4) record per analysis: id, time, commit, methodology/assess/validation versions (`asset.versions`), cache reuse, score, change/optional
counts, COVERAGE notes, duration; (5) run `npm run test:regression` locally against any new failure shape and add it to the suite.

## G. Output consistency

PDFs exported from production (6a455cd) and compared with the app's data for the same report:

| Report | Pages | App (changes / optional) | PDF (changes / optional) | First change, app = PDF | Headings |
|---|---|---|---|---|---|
| 19a2767d (static) | 5 | 3 / 3 | 3 / 3 | "Add a call to action above the bottom safe zone" | identical |
| 86901487 (video) | 9 | 7 / 6 | 7 / 6 | "Reshoot or re-edit the sequence" | identical |

Layout: no split cards or orphaned headings; some pages end part-empty (pagination unchanged this round). The PDFs showed two text
defects also present in the app, fixed in the next push: on a still, "(the on-screen text-11)" block numbers and "(at 0:00, …)" times.

## H. Performance and cost

No additional AI calls or tokens. Deterministic refinement time per report: 19.1 ms → 26.0 ms (169 recommendations, 18 reports, local).

## I. Acceptance criteria (section 17)

| Criterion | Status | Evidence |
|---|---|---|
| Zero incomplete headings in the verification set | BLOCKED | fresh set unavailable; HiSmile: 14 → 0 by the validator, 0 by an independent sweep after the last fix (local) |
| Zero contradictory heading/instruction pairs | BLOCKED | fresh set unavailable; HiSmile 80f902b8 fixed live; consistency + kind checks |
| Zero unexplained missing material weaknesses | BLOCKED | fresh set unavailable; HiSmile 19a2767d and 80f902b8 covered live; COVERAGE notes |
| Zero critical findings only as optional experiments | BLOCKED | fresh set unavailable; coverage step live |
| Zero summary/action-plan contradictions | BLOCKED | fresh set unavailable; 19a2767d summary and first change now agree live |
| Zero incorrect recommendation–evidence associations | BLOCKED | fresh set unavailable; safe-zone moment fixed and merge regression fixed live (d5eef58) |
| Zero unresolved P0 regression failures | PASS | 639/639 regression tests (gate) |
| Counts reconcile across surfaces | PASS | one helper; app = PDF counts (2 reports); UI checked on fixture at 1280/390 both themes |
| Optional refinements independently classified | PASS | `rec-counts.test.ts`; app and PDF list them apart |
| Safe-zone tests distinguish compliant/non-compliant | PASS | 18 controlled fixtures, 3 placements |
| Evidence timestamps match affected elements | PASS | test fails on old code, passes; live safe-zone items open on the named element's frame |
| Platform requirements vs recommendations distinguished | PASS | duration says "Signal's length guideline (its own, not a platform rule)"; requirements are a separate tier |
| Historical compatibility verified | PASS | section E: 18/18, scores identical |
| Existing functionality preserved | PASS | full suite 1,451; scores, counts, headings checked live; no recommendation lost vs d9b2c73 after d5eef58 |
| Shared report and PDF match validated data | PASS (PDF) / NOT TESTED (shared page) | PDF parity above; the shared page renders the same component and data but was not opened live |
| Permanent regression tests implemented | PASS | `test:regression`, runs before every build |
| Fresh analysis verification passes | BLOCKED | section F |
| PDF pagination reviewed | PASS (reviewed) | reviewed; part-empty pages remain; change needs the owner's decision |
| Avoidable generic recommendations reduced | PASS | duration instruction names this creative's moments; vague headings replaced (e.g. 86901487 next push) |
| Validation diagnostics available | PASS | COVERAGE / COVERAGE_GAP / TITLE_FALLBACK notes; validation version 2026-12-17.2 |
| Performance and cost measured | PASS | section H |

## J. Remaining risks

- Fresh analyses not run (BLOCKED). New sentence shapes may still pass a rule-based check; the suite makes each one a permanent test.
- Historical headings without a model heading are excerpts, so some are plainer ("Tighten the exchange"). New analyses use the model's
  standalone heading (assess prompt 5).
- Placement status "Review" calibration needs an owner decision (scoring).
- The coverage step can add an action written from the category's rationale; its wording is the model's own observation.
- The pre-build gate means a failing regression test blocks deploys (intended).

## K. Final release verdict

**2. IMPLEMENTED BUT AWAITING FRESH ANALYSIS VERIFICATION.** Every reported failure class is fixed at its cause and verified on the 18
HiSmile reports in production, with a regression gate on every build. The verification set of fresh analyses on previously unseen
creatives (section F) has not been run: no authorised creatives or test workspace were available. Until it is, the P0 criteria stay
BLOCKED, not PASS.
