# Signal release verification, 16 December 2026

Follow-up to `docs/signal-audit-2026-12-16.md`. That sprint's code was deployed to production in commit `c427436` (preceded by `f755b9c`,
whose build failed on Vercel's Hobby `maxDuration` limit). Everything marked **live** below was read from https://signal.creos-labs.com on
16 December running `c427436`, in the HiSmile workspace only, read-only. Everything marked **local** is this sprint's code, run against
that live text; it is not deployed until the release commit is pushed and Vercel finishes the build.

No analysis was run, re-run or charged. No customer record was changed. The HiSmile brand profile was not cleared.

## A. Defect register

| ID | Previous | Work this sprint | Now | Evidence | Where verified | Remaining |
|---|---|---|---|---|---|---|
| SIG-001 unrelated speech | PARTIAL | Deployed fix confirmed: no recommendation quotes the echo. **New finding:** a stored category observation on the corn report still quoted it (“the trailing segment (‘Ssocial media marketing tools…’)”, 21 times in the page). Every displayed text from a stored analysis now drops a clause quoting unconfirmed speech (`withoutUnconfirmedSpeech`), in the app, shared page and PDF. | PARTIAL | `live-verification.test.ts`; live page read | live (recommendations), local (observations) | Source audio not inspected; the corn sound score rests on a judgement that quoted the echo, so it is flagged for controlled re-analysis, not changed |
| SIG-002 classification | PARTIAL | Live: “State the main message in the opening seconds” is a recommended change in all 4 reports (was optional); no recommended change carries an “Optional:” note | PASS | live text, 8 reports | live | — |
| SIG-003 wrong edit target | PARTIAL | Live: every safe-zone edit names the measured element | PASS | live text, 5 videos | live | Materiality: see SIG-020 |
| SIG-004 verb misread | PARTIAL | The live case was withheld under SIG-001, so the fix is not observable live | PARTIAL | unit tests only | local | — |
| SIG-005 broken titles | PARTIAL | **Live had 2 cut-off titles** (“…label text identifying”, “…ingredients most”) the deployed validator passed. The validator now catches a participle before its object, a degree word before its modifier, titles written in other words than the edit, and “rather/instead” endings; the generator breaks before participles and modifiers | PARTIAL | live 2 → 0 (local) | local | Needs deploy and a live re-read |
| SIG-006 duplicates | PARTIAL | **Live had 2 duplicates**: the measured opening-window finding and an optional “move the claim earlier” on the same moment (corn, PAP+). Now one recommendation, keeping the specific instruction | PARTIAL | live 2 → 0 (local) | local | Needs deploy |
| SIG-007 placement empty state | PARTIAL | No live report has an empty placement list; fixture-verified | PARTIAL | fixtures | local | — |
| SIG-008 benchmark | PARTIAL | Live: “5th of 5 comparable videos”, “3rd of 5 … tied with 1 other”, statics “Not ranked: 2 other comparable static creatives…” | PARTIAL | live app | live (app) | Actual PDFs not yet inspected |
| SIG-009 safe-zone geometry | PARTIAL | Real-world review of all 21 placements (section C3) | PARTIAL | manual review | live | SIG-020 |
| SIG-010 classify states | PARTIAL | Partly labelled creatives can now get one Signal pass that fills only the missing labels; states pending / complete / partial / partial-checked / failed / unavailable / unsupported handled | PARTIAL | `classify-run.test.ts` | local | Needs deploy |
| SIG-011 PDF parity | PARTIAL | Not inspected on actual customer PDFs | UNVERIFIED | — | — | After deploy |
| SIG-012 Clear brand profile | new | Built and tested last turn; deployed in `c427436` (Clear and logo Remove present live). Empty-state copy now as specified | PARTIAL | unit + e2e; live button present | live (presence), local (copy) | Not exercised live: HiSmile is the only workspace and clearing it was not authorised |
| SIG-013 inheritance / isolation | new | No inheritance path exists; every brand read and write is scoped by workspace and organisation; tested with two workspaces | PASS (local) | `brand-profile.test.ts` | local | — |
| SIG-014 cache invalidation | new | Evidence keyed on the transcription hint; assessment keyed on a fingerprint of the brand text; a context correction now joins the assessment key | PASS (local) | `brand-cache-sequence.test.ts` (fails on the old key) | local | — |
| SIG-015 generic titles | new (live) | 6 live “Improve …” titles had a specific action in their edit; now 0 | PARTIAL | live 6 → 0 (local) | local | Needs deploy |
| SIG-016 no-action recommendation | new (live) | “Keep the disclaimer exactly as worded” recommended nothing; withheld, only when the edit keeps something as it is and changes nothing | PARTIAL | tests | local | — |
| SIG-017 measured wording | new (live) | “said at 36.0s (transcript); Meta Stories's window is 3s.” → “first said at 0:36 (transcript); the Meta Stories opening window is 3 seconds.”; “0:13-18s” → “0:13–0:18”; “(colour correction. oxidation)” repaired. Level and score unchanged | PARTIAL | tests | local | — |
| SIG-020 safe-zone materiality | new (live) | The safe-zone check names only the element nearest the edge; on 7 of 21 placements a more important element (a disclosure or the hook) was in the margin and not named | FAIL (open) | manual review | live | Owner decision: name the most material element, or all; scoring unchanged either way |
| SIG-021 report preview crops creative | new (live) | The report's hero preview uses `object-fit: cover` (about 8% of a 9:16 creative cut), against the design rule “previews uncropped”, and the cut is where safe-zone problems sit | FAIL (open, logged) | DOM measurement | live | Approved-screen pixels: needs the owner's say |

## B. Brand profile

- **Cause.** The HiSmile workspace's version 1 reads “Read from the website · 10 Dec 2026”: it was made with *Draft from website* using
  creos-labs.com, then approved by a person. No code fills a profile: there is no default, no fallback, no inheritance from the organisation
  or another workspace, and no cached profile; every read is filtered by the workspace. Whether the person meant to be in the HiSmile
  workspace cannot be established from the data. Version 2 was approved on 16 December with every text field empty but **still holds the
  Creos Labs logo URL**, because the editor had no way to remove a logo (now it has).
- **Is Creos Labs context active now?** No. Production treats a profile with nothing but a logo as no profile (`hasBrandContent`), so new
  HiSmile analyses get no hint and no brand context. Version 1's Creos data is still stored (superseded, unused) until someone clears it.
- **New workspaces:** blank. **Clear:** removes every version's details, the website, inferred marks and guideline documents, with a
  confirmation; empty rows stay so the daily website-draft limit can't be reset; report branding, workspaces and analyses untouched.
- **Cache:** see C4. **Historical analyses:** unchanged; Clear touches no analysis.
- **Blank-profile analysis testing:** not run (paid analyses not authorised).

## C. Measurements

### C1. Recommendations

| Set | Reports | Recs | Recommended changes | Optional | Invalid titles | Generic titles | Duplicate pairs | No-action | Editorial faults |
|---|---|---|---|---|---|---|---|---|---|
| Original audit (your brief) | 8 | 68 | 37 | 31 | — | — | — | — | — |
| Captured before the last deploy (6 reports) | 6 | 59 | 30 | 29 | 11 | 9 | 10 | 1 | 1 |
| **Live, deployed `c427436`** | 8 | 61 | 40 | 21 | 2 | 6 | 2 | 1 | 9 |
| Local: this sprint's code on the live text | 8 | 58 | 40 | 18 | 0 | 0 | 0 | 0 | 0 |

Validators: `titleProblems`, `sentenceProblems`, `sameProblem` as of this sprint. Live faults: 4 opening-window evidence lines in seconds,
3 broken ranges (“0:13-18s”), 1 stray full stop, 1 cut-off evidence end. The local row is the live text passed through the new refiner
again, not a fresh render of the stored analyses: it is confirmed only once deployed.

Classification changes since the original audit: 4 opening-window findings moved from optional to recommended change (a failed measured
check is not optional). Withheld: 1 recommendation built on unconfirmed speech (corn), 1 that asked for no change (cracked tooth, local).
Merged: corn's 4 pacing items into 1 (placement guidance kept as “For TikTok / For Meta Reels” lines); mouthwash video's 2 on-screen CTA
items into the captions recommendation (which names the CTA line); PAP+'s “Bring the as on-screen text in earlier” into the dual
active/PAP+ claim; and, locally, two optional “move the message earlier” items into the measured finding, with their instruction kept.
One whitening-video optional item (“Improve message clarity”) was consolidated in the deployed build and its pairing cannot be traced from
the displayed text: **UNVERIFIED** that nothing distinct was lost there.

### C2. Scores

Unchanged by every editorial change: the live headline scores are 58, 65, 58, 63, 66, 71, 66, 68, as in the original audit, and the
measured-evidence wording change is tested to leave levels and scores identical.

### C3. Safe zones, real world (live, manual review of the frame against Signal's guides)

Kept apart from the 26 synthetic geometry cases (all pass).

| Creative | Placements | Element named | Breach real? | Right element? | Material? | Position (Signal vs frame) | Missed |
|---|---|---|---|---|---|---|---|
| Corn video, 1:15 | 3 | money-back disclaimer | yes | yes | yes (disclosure) | 77px vs ~130px | caption, box logo by buttons |
| Gel static | 2 | brand name on label | yes | partly | product | 19px, consistent | hook headline's first line in Meta's top 269px; disclaimer |
| Mouthwash static | 2 | survey disclaimer | yes | yes | yes (claim support) | 19px, consistent | “3 in 5” statistic straddles the top margin |
| Oxy static | 2 | gel bottle | yes | no | product | 288px vs ~300px | legal disclaimer ~30px from bottom (tighter, mandatory) |
| Mouthwash video, 0:05 | 3 | “Use as directed” disclaimer | yes | yes | yes | 173px vs ~400px | — |
| Whitening video, 1:02 | 3 | product box | yes | yes | product | 0px, consistent | “retailers.” caption |
| PAP+ video, 0:48 | 3 | product box | yes | yes (nearest) | product | 192px vs ~90px | disclaimer in the margin |
| Cracked tooth video, 0:03 | 3 | “digitally created” disclaimer | yes | yes | yes | 134px vs ~360px | caption |

Reviewed 21 placement detections: 21 valid, 0 false positives, 0 uncertain. Material element not named on 7 (gel, oxy, PAP+). Position
error up to ~230px (positions are estimated by the vision model and the report says so). **Missed-violation rate on safe creatives: not
measurable**: none of the 21 placements was safe, so the sample has no negative examples. Severity is the same for a disclosure and a
packshot (SIG-020, not changed: scoring).

### C4. Cache sequence (local, `brand-cache-sequence.test.ts`, real pipeline with every model stubbed)

| Step | Transcription | Evidence reading | Assessment | Brand information carried |
|---|---|---|---|---|
| A. No profile | runs | runs | runs | none |
| B. Approved profile | runs (hint changed) | runs | runs | product names only, never categories |
| C1. Profile changed, same product names | reused | reused | runs | — |
| C2. Product names changed | runs | runs | runs | old names gone |
| D/E. Cleared, analysed again | reused from A | reused from A | reused from A | none |
| F1. Other organisation | runs | runs | runs | none |
| F2. Other workspace, same organisation, no profile | reused from A | reused | reused | none |
| F3. Other workspace with the same version number | runs | runs | runs | its own only |
| Static image, profile changed | never | reused | runs | — |

Measurement (frames, sound, cuts) always runs and costs no model call. Scoring always runs. Historical results unchanged.

### C5. Cost and performance

**NOT MEASURED.** Per-analysis token counts, timings and cache hits are stored with each analysis but not exposed to the browser, and the
admin analytics page needs a sign-in on www.creos-labs.com that this session does not have. Structurally, per analysis (unchanged this
sprint): one transcription call for a video with sound, one vision evidence call, one assessment call, each retried once only if its
answer is unusable and time allows; no call added. One-off cost of the cache key changes: a file already analysed re-runs evidence and
assessment the next time *that same file* is analysed (once); no stored analysis is re-run by itself. Ongoing: none added. A brand profile
change re-runs assessment for the next analysis of a file already seen, and evidence too for a video when product names change.

## D. Tests

| Command | Result |
|---|---|
| `npx vitest run` | 899 passed, 16 skipped, 0 failed (70 files; 860 before the previous sprint) |
| `npx tsc --noEmit` | clean |
| `npx eslint <changed files>` | 0 problems |
| `npm run check:design` | passed |
| `npx playwright test e2e/signal-fixtures.spec.ts e2e/viewport-matrix.spec.ts e2e/placement-selector.spec.ts` | 200 passed, 72 skipped (single-project checks), 1 failed under load (the library back-navigation refresh check, run while a production build was compiling); passed alone on re-run |
| `npx next build` | exit 0; built functions: 7 at 300 s, 9 at 60 s (Hobby limit 300) |

Live production verification: 8 reports read (recommendations, evidence, placements, benchmark, scores), 21 safe-zone detections reviewed
against frames, brand page inspected. Actual PDFs: not yet.

## E. Deployment

Production runs `c427436` (methodology 3.0.2, evidence `…/t2.s1`, validation `2026-12-16.1`). This sprint's changes are not deployed.
No database change, no migration, no historical record modified.

## F. Gates

| Gate | Status | Why |
|---|---|---|
| 1 Brand profile integrity | PARTIAL | All tested locally; Clear not exercised live; HiSmile still stores v1's Creos data until cleared |
| 2 Analytical integrity | PARTIAL | Echo quoted in a live category observation (fixed locally); safe-zone materiality open |
| 3 Editorial quality | PARTIAL | Live faults found and fixed locally; needs deploy |
| 4 Recommendation quality | PARTIAL | Live duplicates and a no-action item fixed locally; one consolidation untraceable |
| 5 Output consistency | UNVERIFIED | Actual PDFs not inspected |
| 6 Regression protection | PASS (local) | Suites pass; new regressions fail on the deployed code |
| 7 Real-world verification | PARTIAL | Deployed version confirmed and 8 reports reviewed; this sprint not deployed; PDFs and fresh analyses outstanding |

## Production verification of `8478467` (17 December)

Pushed by the owner; production confirmed serving it (report 2's new title live; the corn page's echoed text down from 21
occurrences to 1). All 8 reports re-read live, all 8 client PDFs exported from production and inspected.

**Reports (live):** 59 recommendations (40 recommended changes, 19 optional). Scores unchanged. No cut-off title, no broken time, no
"Stories's", no stray full stop, no "Optional" note on a recommended change; report 5's material weakness is back with a specific title
("Keep a continuous shot of the man gargling the mouthwash"). One generic title remains (below).

**Found on the deployed build, fixed in the next commit (local, tested; needs a push):**

| ID | Finding | Fix |
|---|---|---|
| SIG-022 | Corn report: optional "Improve sound-on and sound-off experience" says "From 0:50 onward … rather than switching to unrelated phrases": advice built on the unconfirmed speech without quoting it | A recommendation about speech whose every moment lies in an unconfirmed stretch is withheld (`aboutUnconfirmedSpeech`) |
| SIG-023 | Merging the optional "say it earlier" into the measured opening-window finding added the optional's "Message clarity" check and turned a placement finding into "Material weakness" and "Fix first" (corn, PAP+) | An optional refinement folded into a measured finding keeps the finding's checks; classification unchanged by the merge |
| SIG-024 | The unconfirmed transcript text itself was still in the page data sent to the browser (never displayed; a shared link's page source included) | Dropped after the server-side checks use it (`withoutUnconfirmedText`) |

**Actual PDFs (8 reports, light, Signal-branded, as the Export dialog sends; 48 pages):**

| Check | Result |
|---|---|
| Export | 8 of 8 returned a PDF (7, 4, 4, 5, 6, 7, 8, 7 pages) |
| Recommended changes and optional counts | identical to the app on all 8 |
| Classification labels and numbering | identical to the app, numbered 01–N without gaps |
| Recommendation titles | every app title present in its PDF |
| Score breakdown ("Average of N placements …") | identical on all 8 |
| Ranking wording | identical; statics "Not ranked …", videos "Nth of 5 comparable videos …"; no "Top X%" |
| Banned text (echo, "Stories's", broken ranges, "said at N.Ns") | none |
| White label (report 5) | 0 mentions of Signal or Creos Labs |
| Dark PDF | not offered by the Export dialog (light only); not tested |
| Layout | no overlap, clipping or broken wrapping found. On 6 of 8 the "Safe areas & export details" card moves to a final page of its own, leaving the Technical page about half empty; some pages ending an optional-refinements section are half empty. Logged, not changed (approved PDF layout) |
| Inherited | the corn PDF carries SIG-022 and SIG-023 exactly as the app does; both fixed with the app |

Method: the PDF text was decoded in the page from the PDF's own font maps and compared with the live app text; every page was viewed
in the browser's PDF viewer (one page at 85%, the rest at 30% for layout).

## Production verification of `a4b03a9` (17 December)

Pushed by the owner and confirmed live.

| Check | Result (live) |
|---|---|
| SIG-022 echo-based advice | Withheld: the corn report shows 7 recommended changes · 2 optional; "unrelated phrases" appears nowhere |
| SIG-023 classification after merging | Corn and PAP+: "State the main message in the opening seconds" carries only "Opening window and timing" and is a placement improvement again; "Fix first" is back to "Extend the close-up of the model's actual teeth" (corn) and "Add a clear 'Hismile' brand name or logo" (PAP+) |
| SIG-024 unconfirmed text in page data | Gone from all 8 report pages (0 occurrences of the echoed words in the corn page source; only the stretch's start and end times remain, for the "Speech could not be confirmed" note) |
| PDFs (corn, PAP+) re-exported | Match the app: corn 01 material + 02–07 placement, 2 optional, opening item labelled Placement, 6 pages; PAP+ 01 + 02–09, 3 optional; no echo |
| Other six reports | Unchanged: 3·1, 2·1, 4·1, 5·2, 5·4, 5·4; scores unchanged |
| Totals | 58 recommendations, 40 recommended changes, 18 optional: as predicted locally |

**Brand profile, live:** the owner cleared the HiSmile profile on 17 December. Both versions read "cleared"; no website, logo or details
remain; the Clear button no longer shows (nothing to clear). SIG-012 is verified in production.

**Found:** the brand page wrote the cleared date in the server's time zone ("16 Dec") and the browser's ("17 Dec" in Sydney), so the page
failed to hydrate (React error #418). Dates on the brand page are now written in UTC, as Signal's other dates are (next commit). The same
pattern exists in five other client components that show dates or times (greeting, report context, share button, report brand section,
review history); no error was observed on the report page, and times of day cannot simply move to UTC, so they are logged, not changed.

## Production verification of `6e4220d` (17 December)

Pushed by the owner and confirmed live: the deployed brand page bundle formats dates with `timeZone: "UTC"`.

| Check | Result (live, browser in Australia/Sydney) |
|---|---|
| Server-rendered date | "Cleared 16 Dec 2026" |
| Date after the page loads in the browser | "Cleared 16 Dec 2026": the same as the server |
| React error #418 (hydration) | None, on a fresh load and on a reload; the console shows only two Next.js warnings about a stylesheet preloaded and not used |
| Page interactive | Yes: React is attached to the page; status reads "No profile in use" |

The five other client components with time-zone-dependent dates remain logged, not changed (see the discrepancies log).

## Unscored fresh analyses: cause and fix (17 December)

**Found.** 3 of the owner's first 15 fresh HiSmile videos have no score ("Reupload to score"): the frame reading failed, so nothing
visual was assessed. The owner's database query gives the stored reason and size for every video:

| | Failure reason | Answer tokens | Reading time |
|---|---|---|---|
| The 3 unscored (`a66ba448`, `80f902b8`, `bce0d36c`) | `unreadable` | 6,058 to 6,630 | 55 to 62 s |
| The 11 scored | none | 5,215 to 8,408 | 53 to 77 s |

- **Not a cut-off.** The answers were complete and of normal length; the 12,000-token limit was never reached.
- **What "unreadable" means.** The answer came back whole, but its frame list was not a list: the model wrote it as text that did not
  parse back into one (`readToolInput`). The "_1080" filenames are a coincidence: a "_1080" video also scored 67.
- **Why there was no second try.** A second attempt runs only if it fits before the deadline (`roomForAnotherAttempt`). Under the
  300-second Hobby limit it needs the first reading to end within about 44 s of the run starting; every reading took 53 s or more.
  So on Hobby every bad answer ends the analysis.

**Fix (local, not deployed).** Strict tool use (`strict: true`) on the frame-reading and assessment tools. With it, the API guarantees
the answer matches the schema, so a list cannot arrive as text. `src/lib/signal/strict-schema.ts` makes the schemas acceptable to
strict mode:
- every object is closed to extra fields;
- the list sizes strict mode refuses are dropped, kept in the field's description, and enforced in code (at most 6 beats, at most 3
  issues per judgement; frame count, 2 secondary archetypes and 3 test ideas were already enforced);
- the first-appearance moments say "never" with -1 instead of null, because strict mode allows at most 16 nullable fields per request
  and these were 14 of 20. `sanitiseMoments` already reads any frame or segment that does not exist as never.

Scoring rules unchanged. Tests: `strict-schema.test.ts` (13), each checked to fail when its change is undone; full unit suite 915
passed. **UNVERIFIED:** that the API accepts the strict schemas. `scripts/check-strict-tools.ts` checks it in four calls at a 16-token
answer limit (a few cents); it needs the API key, which engineering cannot read.
