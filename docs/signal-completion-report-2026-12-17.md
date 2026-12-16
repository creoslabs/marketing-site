# Signal: final implementation, verification and release sprint. Completion report

17 December 2026. Answers the sprint brief "Signal — Final implementation, verification and commercial release sprint", sections A to H.
The detailed evidence behind each line is in `docs/signal-release-verification-2026-12-16.md`.

**Scope and conditions**

- **Where.** Production is https://signal.creos-labs.com. Everything was checked in the HiSmile workspace only, read-only.
- **Cost.** Engineering ran, re-ran or charged no analysis, and changed no customer record.
- **The 8 original reports.** They were verified on production on 17 December, on commit `a4b03a9`. The owner deleted them later that day. Their results below come from before the deletion.
- **The 10 new analyses.** The library now holds 10 new HiSmile video analyses. The owner ran them, and this report does not review them.
- **Statuses.** Only PASS, PARTIAL, FAIL, BLOCKED or UNVERIFIED are used.
- **Verified.** "Production" means seen on the live site. "Local" means shown only by tests on this code.

## Summary

**Done**

- **Brand profile.**
  - Profiles are blank by default and can be cleared, with a confirmation.
  - A logo can be removed on its own.
  - Each profile belongs to one workspace only.
  - An empty profile supplies no transcription hint and no brand context.
  - Cached evidence carries the brand inputs it was made with.
  - All of this is deployed. The owner's Clear of the HiSmile profile was verified in production.
- **Cause of the Creos Labs profile.** Established: it was made with *Draft from website* on creos-labs.com on 10 December, then approved by a person. No automatic path exists.
- **Recommendation fixes.** Deployed and verified on all 8 original reports:
  - 0 cut-off titles, 0 generic titles and 0 broken times;
  - the echoed text is gone from the display and from the page data;
  - advice built on the echo is withheld;
  - classification stays correct after merging.
- **Scores.** Unchanged on every deploy: 58, 65, 58, 63, 66, 71, 66 and 68.
- **PDFs.** All 8 customer PDFs (48 pages) were exported from production and inspected. Every one matches its app report on counts, classification, numbering, titles, averages and rankings.
- **Safe zones.** All 21 placement warnings were reviewed against the frames: 21 were valid and there were 0 false positives.
- **Deploys.** 4 commits were deployed and confirmed serving: `c427436`, `8478467`, `a4b03a9` and `6e4220d`.

**Not done or open**

- **Fresh blank-profile analyses.** The owner ran 10. They are not reviewed, and the set lacks statics, silent ads, music-only ads and varied placements.
- **Corn source audio (0:50 to 1:18).** Not heard: UNVERIFIED.
- **Safe-zone materiality (SIG-020) and the report preview crop (SIG-021).** Open, and both need the owner's decision.
- **Cost and performance per analysis.** Not measured: there is no access to the admin analytics.
- **Compare and CSV.** Not checked against the reports.
- **The newest creative's classification state.** Not checked on production.
- **Isolation between workspaces.** Not testable in production, which has one client workspace.
- **New finding (SIG-028).** The validation version label was not updated when the validation rules changed.

## A. Defect register

| ID | Before | Work this sprint | Now | Evidence | Verified | Remaining |
|---|---|---|---|---|---|---|
| SIG-001 unrelated speech (echo) | PARTIAL | The echoed text is removed from every displayed stored text (`8478467`) and from the page data sent to the browser (`a4b03a9`). Advice built on the echo is withheld (`a4b03a9`) | PARTIAL | On the corn report page, the echoed text went from 21 occurrences to 1, then to 0. No recommendation quotes it or relies on it | Production | Source audio not heard, so the original transcription is not classified as corrected |
| SIG-002 classification | PARTIAL | Held through the later merge fix (SIG-023) | PASS | The opening-window finding is a recommended change in all 4 affected reports. No recommended change carries an "Optional" note | Production | |
| SIG-003 wrong edit target | PARTIAL | None needed | PASS | Every safe-zone edit names the element that was measured (5 videos) | Production | Materiality: see SIG-020 |
| SIG-004 verb misread | PARTIAL | None needed | PARTIAL | Unit tests | Local | The live case was withheld under SIG-001, so the fix cannot be seen live |
| SIG-005 cut-off titles | PARTIAL | The validator and the generator now catch: a participle cut before its object; a degree word; a title worded differently from its edit; titles ending "rather" or "instead" | PASS (8 reports) | 2 cut-off titles on production before, 0 after `8478467` | Production | Not yet checked on fresh analyses |
| SIG-006 duplicates | PARTIAL | The measured opening-window finding and the optional "say it earlier" item became one recommendation that keeps the specific instruction | PASS (8 reports) | Both known live pairs (corn, PAP+) are merged on production. The full duplicate validator was not re-run on the production text | Production | |
| SIG-007 placement empty state | PARTIAL | None needed | PARTIAL | Fixtures | Local | No live report has an empty placement list |
| SIG-008 benchmark wording | PARTIAL | None needed | PASS | App and all 8 PDFs use the same wording. Statics read "Not ranked …", videos "Nth of 5 comparable videos …". No "Top X%" anywhere | Production | |
| SIG-009 safe-zone geometry | PARTIAL | Real-world review of all 21 placements, kept apart from the 26 synthetic cases | PARTIAL | 21 valid, 0 false positives, 0 uncertain. Positions are off by up to about 230 px | Production (manual) | Missed violations cannot be measured: no safe examples in the sample. See SIG-020 |
| SIG-010 classification states | PARTIAL | A partly labelled creative can get one Signal pass that fills only the missing labels. The pass is recorded so it never repeats, and runs only when asked. Every listed state is handled | PARTIAL | `classify-run.test.ts` (7 tests) | Local (deployed, not used live) | Newest HiSmile creative's state not checked |
| SIG-011 PDF parity | PARTIAL | 8 actual PDFs exported from production and every page inspected. Corn and PAP+ re-exported after `a4b03a9` | PASS (light, Signal-branded and white-label) | Counts, labels, numbering, titles, averages and rankings identical on 8 of 8. The white-label PDF has 0 Signal or Creos mentions | Production | Dark PDF not offered by the Export dialog. Whitespace: see SIG-026 |
| SIG-012 Clear brand profile | new | Clear with a confirmation. A separate Remove for the logo. Empty-state text as specified | PASS | The owner cleared HiSmile on 17 Dec. Both versions read "cleared", with no website, logo or details. It stays cleared across reloads | Production | |
| SIG-013 inheritance and isolation | new | Cause established. No inheritance path exists: every brand read and write is scoped by workspace and organisation | PASS (local) | `brand-profile.test.ts` (12 tests, two workspaces) | Local | Production has one client workspace, so isolation cannot be shown live |
| SIG-014 cache invalidation | new | Evidence is keyed on the transcription hint. Assessment is keyed on a fingerprint of the brand text and any context correction | PASS (local) | `brand-cache-sequence.test.ts`: the A–F sequence, which fails on the old key | Local | Not tested in production: it needs a repeat analysis of the same file |
| SIG-015 generic titles | new | Uses the edit's specific action as the title when there is one | PASS (8 reports) | Production: 6, then 1 after `8478467`, then 0 after `a4b03a9` (the last one was SIG-022's item, now withheld) | Production | Not yet checked on fresh analyses |
| SIG-016 no-action recommendation | new | Withheld when the edit only keeps something as it is | PARTIAL | Production totals match the local run that withheld it (58 = 40 + 18) | Production (indirect) | The item was not confirmed absent on the cracked-tooth page itself |
| SIG-017 measured wording | new | Moments are written as times, ranges as "0:13–0:18", and the opening window in seconds; stray full stops repaired | PASS | After `8478467`: none of "Stories's", "said at 36.0s", "0:13-18s" or the stray full stop remain. Scores unchanged | Production | |
| SIG-020 safe-zone materiality | new | None: needs a decision | FAIL (open) | On 7 of 21 placements, a more important element (a disclosure or the hook) sits in the margin and is not named. The check names only the element nearest the edge, and a disclosure and a packshot weigh the same | Production (manual) | Owner decision. Scoring would be unchanged either way |
| SIG-021 preview crops the creative | new | None: needs a decision | FAIL (open) | The report's hero preview crops about 8% of a 9:16 creative, against the design rule. The crop falls where safe-zone problems sit | Production (measured in the page) | Owner decision (changes an approved screen) |
| SIG-022 advice built on the echo | new (17 Dec) | Withheld | PASS | Corn: 7 recommended changes, 2 optional. "Unrelated phrases" appears nowhere | Production | |
| SIG-023 classification after merging | new (17 Dec) | A folded-in optional item keeps the finding's own checks | PASS | Corn and PAP+: the opening item is a placement improvement with only its own check. "Fix first" restored | Production | |
| SIG-024 unconfirmed text in page data | new (17 Dec) | Dropped once the server-side checks have used it | PASS | 0 occurrences on the 8 report pages | Production | |
| SIG-025 brand page hydration error | new (17 Dec) | Dates written in UTC | PASS | No React #418 on a fresh load or a reload. Server and browser both show "Cleared 16 Dec 2026" | Production | |
| SIG-026 PDF final-page whitespace | new (17 Dec) | Logged | FAIL (open) | On 6 of 8 PDFs the "Safe areas & export details" card sits alone on the last page, leaving the Technical page about half empty | Production | Owner decision (approved PDF layout) |
| SIG-027 time-zone dates elsewhere | new (17 Dec) | Logged | UNVERIFIED | Five client components format dates or times the way SIG-025 did. No error was observed | Code review | Engineering, if wanted |
| SIG-028 validation version label | new (this report) | None yet | FAIL (open) | `VALIDATION_VERSION` is still "2026-12-16.1" although `8478467` and `a4b03a9` changed the rules. Diagnostics recorded with new analyses cannot be told apart from the earlier rules | Code | Engineering: a one-line change |
| SIG-029 unscored fresh videos | new (17 Dec) | Strict tool use on the frame-reading and assessment tools, so an answer cannot arrive in a shape Signal cannot read | PARTIAL | 3 of 15 fresh videos failed with `unreadable` at normal length (6,058–6,630 tokens), with no time for a second try under the 300-second limit. Fix tested (13 tests) | Local | Not deployed. API acceptance of the strict schemas UNVERIFIED (`scripts/check-strict-tools.ts`, needs the key) |

## B. Brand profile verification

**Why HiSmile held Creos Labs data**

- HiSmile's version 1 reads "Read from the website · 10 Dec 2026". Someone used *Draft from website* with creos-labs.com, and a person then approved it.
- No code fills a profile. There is no default, no fallback, no inheritance from the organisation or another workspace, and no cached profile.
- Every read is filtered by workspace. Whether the person meant to be in the HiSmile workspace cannot be told from the data.
- Version 2 (16 Dec) had empty text but still held the Creos Labs logo, because the editor then had no way to remove a logo.

**How the brand profile now behaves**

- **New workspaces:** blank.
- **Requirements:** none. Analysis works without a profile, and no step asks for one.
- **An empty or logo-only profile** counts as no profile: no transcription hint, no brand context and no scoring effect.
- **Clear**
  - It asks for confirmation first.
  - It removes every version's details, the website, inferred marks, guideline documents and the logo.
  - It keeps empty version rows, so the daily website-draft limit can't be reset by clearing.
  - Report branding, other workspaces, creatives and analyses are untouched.
  - In production it has been used once, by the owner on HiSmile. The profile stays cleared across reloads.
- **Cache:** each stage is reused only when its inputs match.

  | Step (A–F test, every model stubbed) | Transcription | Evidence | Assessment |
  |---|---|---|---|
  | A. No profile | runs | runs | runs |
  | B. Approved profile | runs (hint changed) | runs | runs |
  | C. Profile changed, same product names | reused | reused | runs |
  | C. Product names changed | runs | runs | runs |
  | D–E. Cleared, analysed again | reused from A | reused from A | reused from A |
  | F. Other organisation | runs | runs | runs |
  | F. Other workspace, same organisation, no profile | reused from A | reused from A | reused from A |

  Brand information never survives into a state that should not have it. Measurement and scoring always run and cost no model call.
- **History:** Clear touches no analysis, and stored results are not rewritten.
- **Isolation evidence:** unit tests across two workspaces (local). Production has one client workspace.
- **Blank-profile analyses:** 10 run by the owner, not reviewed here.
  - It is not established that every one ran after the profile was cleared.
  - All 10 are 9:16 videos with the same 4 placements.
  - One shows "No score · Reupload to score". That is observed only, not investigated.

## C. Before and after metrics

Recommendations, measured on 8 reports unless the "Set" column says otherwise.

| Set | Analyses | Recs | Changes / optional | Invalid titles | Generic titles | Duplicate pairs | Contradictory classifications | Unsupported speech | Evidence mismatches |
|---|---|---|---|---|---|---|---|---|---|
| Original audit (your brief) | 8 | 68 | 37 / 31 | — | — | — | — | — | — |
| Previous sprint, local reconstruction (as reported 16 Dec) | 6 | 59 → 50 | — | 11 → 0 | 9 → 4 | 10 → 0 | — | 1 → 0 | 1 → 0 |
| Production, `c427436` | 8 | 61 | 40 / 21 | 2 | 6 | 2 | 0 | 1 (echo quoted in an observation) | 0 |
| Production, `8478467` | 8 | 59 | 40 / 19 | 0 | 1 | 0 known | 2 (SIG-023) | 1 (advice built on the echo, SIG-022) | 0 |
| Production, `a4b03a9` (final) | 8 | 58 | 40 / 18 | 0 | 0 | 0 known | 0 | 0 | 0 |
| Fresh analyses (owner-run) | 10 | not reviewed | | | | | | | |

**How the 58 differs from the original 68**

- **Moved:** 4 opening-window findings went from optional to recommended change.
- **Withheld:** 2 recommendations: one built on unconfirmed speech, and one that asked for no change.
- **Merged:**
  - corn's 4 pacing items became 1;
  - the mouthwash video's 2 on-screen CTA items went into the captions item;
  - a PAP+ claim item went into the dual-claim item;
  - the two "say it earlier" items went into the measured finding.
- **UNVERIFIED:** one whitening-report consolidation in the earlier build cannot be traced from the displayed text, so it is not shown that nothing distinct was lost.

**PDF discrepancies.** On `8478467`, 0 differences between app and PDF across all 8 reports; both carried SIG-022 and SIG-023 identically. On `a4b03a9`, the corn and PAP+ PDFs were re-exported, with 0 differences. Layout: SIG-026 on 6 of 8.

**Safe zones (real world, kept apart from the 26 synthetic cases)**

| Measure | Result |
|---|---|
| Placements reviewed | 21 |
| Valid warnings | 21 |
| False positives | 0 |
| Uncertain | 0 |
| More important element not named | 7 (gel, Oxy, PAP+) |
| Missed violations | not measurable: none of the 21 placements was safe |

## D. Testing results

| Command | Result | Code tested |
|---|---|---|
| `npx vitest run` | 902 passed, 16 skipped, 0 failed | `a4b03a9` |
| `npx tsc --noEmit` | clean | `6e4220d` |
| `npx eslint <changed files>` | 0 problems | `6e4220d` |
| `npm run check:design` | passed | `6e4220d` |
| `npx next build` | exit 0; functions at 300 s and 60 s (Hobby limit 300) | `a4b03a9` |
| Playwright: fixtures, viewport matrix, placement selector | 200 passed, 72 skipped (single-viewport checks), 1 flaky (passed when re-run alone) | `8478467` |
| Playwright: desktop fixture suite | 74 passed | `a4b03a9` |
| Playwright: brand profile subset | 10 passed | `6e4220d` |

- **New tests this sprint:**
  - brand profile isolation and Clear (12);
  - the A–F cache sequence (3);
  - classification retry (7);
  - regressions taken from the live reports (20; the newest were checked to fail on the old code);
  - a browser test for the blank, Clear and cleared states.
- **No test was deleted or weakened.**
- **Browser verification:** all 8 reports were read on production after each deploy. The brand page and console were checked.
- **Actual PDF verification:** 8 production PDFs (48 pages), with the corn and PAP+ PDFs re-exported after `a4b03a9`.
- **Production verification:** each of the 4 deploys was confirmed serving its code.

## E. Deployment status

| Commit | Contents | Outcome |
|---|---|---|
| `c427436` | Previous sprint, plus the Hobby `maxDuration` fix (`f755b9c` failed the Vercel build) | Deployed, verified 16 Dec |
| `8478467` | Live-report defects, brand cache keys, partial classification retry | Deployed, verified 17 Dec |
| `a4b03a9` | Echo-based advice withheld; classification kept after merging; unconfirmed text removed from page data | Deployed, verified 17 Dec |
| `6e4220d` | Brand page dates in UTC (hydration error) | Deployed, verified 17 Dec |

- **Environment:** Vercel production (Hobby plan), https://signal.creos-labs.com. The owner deploys by pushing `main`.
- **Versions:**
  - scoring methodology 3.0.2;
  - evidence 2 (`evidence:…/e2/whisper-large-v3/t2.s1`);
  - transcription configuration t2.s1;
  - validation "2026-12-16.1" (stale, see SIG-028).
- **Database:** no changes and no migrations.
- **Historical records:** none modified by engineering. The owner cleared the HiSmile brand profile and later deleted the 8 original analyses, both on 17 December.

## F. Release gates

| Gate | Status | Why |
|---|---|---|
| 1 Brand profile integrity | PARTIAL | Verified in production: Clear works, the profile stays cleared, and no brand context remains after clearing. Verified only locally: blank default, no inheritance, cache separation, no scoring penalty and other workspaces unaffected. Production has one workspace, and no analysis made after the clear has been reviewed |
| 2 Analytical integrity | PARTIAL | On the 8 reports in production: no unsupported quotation or advice, and no evidence mismatches. Source audio unverified. SIG-020 open (the most important element is not named; a disclosure and a packshot get equal severity). Fresh analyses not reviewed |
| 3 Editorial quality | PARTIAL | On the 8 reports in production: 0 cut-off or generic titles, broken times, placeholders or truncations. Those are the reports the rules were built from, so this is not yet shown on fresh analyses |
| 4 Recommendation quality | PARTIAL | Duplicates and optional items repeating a weakness are fixed on the 8. One consolidation is untraceable (UNVERIFIED that nothing was lost). The placement empty state is fixture-only. SIG-016 is confirmed only indirectly |
| 5 Output consistency | PARTIAL | App and PDF agree on scores, classification, counts and benchmark wording for 8 of 8. Compare and CSV not checked. Dark PDF not offered |
| 6 Regression protection | PASS | Unit tests, type check, lint, design check and build pass. The browser suites pass: the full set last ran on `8478467`, and subsets since (the later commits changed no layout). No destructive data change by engineering |
| 7 Real-world verification | PARTIAL | Deployed and version confirmed. The 8 reports and 8 PDFs reviewed, and 21 safe-zone placements evaluated. Fresh analyses were run by the owner but are not yet reviewed |

## G. Owner actions

**Needs you**

1. **Corn audio.** Listen to the corn video from 0:50 to 1:18 using your original file (Signal keeps no video file and the report is deleted), and say what is spoken. SIG-001 stays PARTIAL until then.
2. **SIG-020.** Decide whether the safe-zone check should name the most important element in the margin (a disclosure, claim or hook) rather than the nearest one, or all of them. Scores are unaffected either way.
3. **SIG-021.** Decide whether the report preview may show the whole creative uncropped. This changes an approved screen.
4. **SIG-026 (optional).** Decide on the PDF last-page whitespace. This changes the approved PDF layout.
5. **Fresh analysis set.** Complete it and tell me when it is done. The 10 so far are all 9:16 videos on the same 4 placements. The brief also asks for:
   - static ads;
   - silent and music-only ads;
   - several text elements and product claims;
   - strong and weak CTAs;
   - different lengths and placements.
6. **Cost figures.** Sign in to the admin analytics on www.creos-labs.com in the browser pane, or share the figures, so cost and time per analysis can be measured.
7. **Strict-mode check.** Run `scripts/check-strict-tools.ts` with the API key (a few cents) before deploying the SIG-029 fix.
8. **Optional: a second test client workspace,** if you want isolation between workspaces shown in production.

**Engineering I can do without you**

- Review the fresh analyses read-only once the set is complete: titles, duplicates, speech, brand context and PDFs.
- Check Compare and CSV values against the reports.
- Check the newest creative's classification state.
- Update the validation version label (SIG-028).
- Fix the five time-zone-dependent components (SIG-027) if wanted.

## H. Release recommendation

**READY FOR CONTROLLED PILOTS ONLY.**

**What supports pilots**

- Every defect found in the 8 production reports is fixed and verified on production.
- The app and the customer PDFs agree.
- No score changed.
- The brand profile is cleared, optional and scoped to its workspace.
- The safe-zone warnings that do appear were all valid.

**What stands in the way of the independent commercial audit**

- The fixes are proven only on the 8 reports they were built from. The fresh analyses, which are the real test, are not yet reviewed.
- SIG-020 is open: on a third of placements, the safe-zone warning points at a less important element than the one that matters.
- The corn source audio is unverified.
- Cost per analysis is unmeasured.
- Six of the seven gates are PARTIAL.

**What would change the recommendation**

1. A complete fresh set reviewed with no new class of defect.
2. SIG-020 decided and built.
3. Cost measured.
