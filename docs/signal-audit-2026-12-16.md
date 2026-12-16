# Signal: analytical reliability sprint (audit of 16 December 2026)

Status of this record: **local implementation, not committed, not deployed.** Nothing here has been verified on production. Every
read-time fix applies to existing reports the moment it is deployed (no migration); the transcription fix applies to new analyses.

## How the output is made (where each defect entered)

```
file ─► measure (ffprobe/sharp) ─► transcribe (Groq Whisper, brand hint) ─┐
                                 ─► sample frames ──────────────────────────┴─► evidence (vision model, cached per workspace + file hash
                                                                                 + EVIDENCE_AI_VERSION) ─► assessment (model) ─► score
                                                                                 (deterministic: v3/score.ts, incl. safe-zone geometry)
stored analysis_meta.v3 / v3Evidence
   │  (read on every view; nothing below is stored)
   ▼
live-data.getAssetDetail ─► v3/view: transcriptOf, v3Recommendations, specificMeasured (measured findings' titles/edits)
   ─► rec-refine.refineRecommendations (references → words, safeguards, tiers, merges, titles, classification notes)
   ─► report page / shared page / PDF (report-data → report-html-figma) / compare / CSV
```

Recommendations are not reconstructed separately by each surface: all read `getAssetDetail`. The app and PDF still disagreed because the
app shows each recommendation's `notes` and the PDF does not (SIG-002), and because ranking wording was written twice (SIG-008).

## A. Defect register

| ID | Observed | Root cause (where it entered) | Why earlier fixes did not hold | Change | Regression tests | Before (pushed b73bd61) | After | Live | Status |
|---|---|---|---|---|---|---|---|---|---|
| SIG-001 | Corn video: “Ssocial media marketing tools, Ad creative intelligence, Competitive content intelligence” said at 0:50; an optional recommendation built on it | **A (source extraction):** `pipeline.ts` sent the brand profile's products **and categories** to Whisper as its prompt. The HiSmile workspace's approved profile holds Creos Labs' own description, so the categories were those words. Whisper repeats its prompt over music; the segment is 28.3 s for 9 words, verbatim the categories joined by “, ” exactly as the hint was built. Then **B**: the evidence model read it as speech. No screen existed for unreliable segments. | No previous fix touched transcription; only `no_speech_prob ≥ 0.6` and a list of filler phrases were filtered. | Hint is proper names only (`spellingHint`); every segment screened (`speech-quality.ts`: prompt echo, Whisper's logprob < −1 / compression > 2.4, repetition, ≥ 6 s at < 0.5 words/s); unconfirmed spans kept without text; the same screen runs on read for stored analyses; claim corpus, moments and recommendations use confirmed speech only; a recommendation quoting unconfirmed speech is withheld. Evidence cache key now includes `TRANSCRIBE_CONFIG` so an echoed transcript is never reused. | `audit-2026-12-16.test.ts` SIG-001 (6), `output-validation.test.ts` speech screen (5) | 4 of 6 fail | 6 of 6 pass | UNVERIFIED (not deployed). Source audio **not** inspected (not downloaded). | PARTIAL |
| SIG-002 | Mouthwash static: two material weaknesses (CTA 0/100, value proposition 50) carry “Optional: this area was already assessed as strong…”; the PDF shows them as material | **D (post-processing):** the note was written per recommendation before merging; `merge()` unions notes, so a weakness that absorbed an optional refinement kept its note. Also: any optional recommendation got the “strong” note, whatever made it optional; and a failed measured check in a category rated strong was optional (“State the main message in the opening seconds” on four reports). The PDF never prints notes, hence the disagreement. | Earlier fixes stripped the note in one merge path only (the disclosure merge). | Classification written once, after every merge (`tierOf` returns a reason; the note only for `strong_area`); merges are optional only if every part was, and take the best tier; measured findings carry `failedCheck`; `classificationProblems()` invariants. | SIG-002 (8) + invariants (2) | 3 of 8 fail | 8 of 8 pass | UNVERIFIED | PARTIAL |
| SIG-003 | “Move ‘it actually makes.’ inside the safe zone” while the measured element is the money-back disclaimer | **D:** `specificMeasured` took the first on-screen text in the frame's evidence, ignoring the element the measurement named. | Earlier work made titles specific, by picking any text present. | The measurement sentence (Signal's own) names the element; the edit and title target it, with the edge's direction; a disclaimer is moved “keeping its wording complete and legible”; with no element named and several texts, no quotation is picked. A move is never retitled as a legibility edit. | SIG-003 (2), SIG-003/009 (1), updated `specific-measured.test.ts` | 2 of 2 fail | pass | UNVERIFIED | PARTIAL |
| SIG-004 | “Remove the whitening strip demonstration” over “keep the narration relevant to the whitening strip demonstration” | **D:** `intentsOf` read “strip” (a noun in “whitening strip”) as the verb *strip* = remove, and “rather than switching” as an instruction; `fallbackTitle` turned that into “Remove the …”. | The contradiction check ran on the stored title only, never on fallbacks. | Direction verbs only in verb position; negated alternatives (“rather than”, “instead of”, “without”, “not”) ignored; every title candidate checked for contradiction and unsupported action. (The corn recommendation is also withheld by SIG-001.) | SIG-004 (7) | 1 of 7 fail (the six opposing-verb pairs passed already) | 7 of 7 pass | UNVERIFIED | PARTIAL |
| SIG-005 | “…spoken lines through”, “…sequence to fewer”, “Bring the as on-screen text in earlier”, “…dark background, per.”; also “captions through repeating…”, “Pair the existing headline”, “Reduce the visual weight” | **D:** `shortTitle` removed only one end of a range (“from 0:06 through 0:22”), cut at the comma inside “fewer, more distinct cards”, cut before a required complement; `nounPhrase` took “as” as a modifier; `humaniseRefs` removed “(F@11, T@11#2)” and left “per”; `baseVerb` gave “Ad” for “adding” and “Ty” for “tying” | Each fix added words to `TITLE_TRAIL`, a list of bad endings; nothing validated the final title against its instruction, so any word not on the list (“through”, “fewer”, “per”) passed. | One editorial validator (`sentenceProblems`) for Signal's sentences and one for titles (`titleProblems`: closed-class end, dangling quantifier, broken phrase, missing complement, cut mid-phrase against the instruction, orphaned connective, contradiction); `titleFor` tries candidates in order and keeps the first that passes, else a conservative “Improve <check>”; dangling “per/such as/than/…” removed from Signal's sentences (quotations untouched); ranges, partitives, causatives and quotations handled when building a title. | SIG-005 (8), editorial validator (46 cases: 26 broken, 18 legitimate), title validator (14) | 8 of 8 fail | 8 of 8 pass | UNVERIFIED | PARTIAL |
| SIG-006 | Four edits to the 0:12–0:31 demonstration; two “PAP+ claim earlier” refinements | **D:** `sameEdit` keeps different kinds of edit apart by design (trim vs add a cutaway), so one problem became four. | Deduplication compared wording and verb family, not the problem. | Step 4c: one problem, one recommendation: same stretch + a pacing remedy, the same named thing moved earlier, or on-screen text mirroring speech inside a stretch already captioned. The best-placed one leads; placement-only variants are kept as “For TikTok: …”; every check, piece of evidence, moment and placement kept. | SIG-006 (3), `sameProblem` (2) | 2 of 3 fail | 3 of 3 pass | UNVERIFIED | PARTIAL |
| SIG-007 | “0 of 2 ready · 2 review” beside “0 recommended changes · Nothing to improve here.” | **G (presentation):** the empty list text was unconditional. | Not addressed before. | `placementListState()`: not assessed / technical open / shared changes in Overview / creative improvements still recommended / nothing outstanding; counts and plurals. | state tests (6), fixture `/qa/report?placements=shared` | n/a (new function) | pass; seen in browser | UNVERIFIED | PARTIAL |
| SIG-008 | Lowest video: “Top 100%”, “Readier than 0% of comparable creatives” (PDF) | **H (export):** the PDF wrote its own percentage wording; the app wrote another (“Nth percentile”). | Not addressed before. | `benchmarkOf()` for both: “3rd of 5 comparable videos in this workspace”, ties named (standard competition ranking), “not ranked” below 4 creatives (3 others, the existing minimum), a percentage only from 20 and never 0% or 100%. | SIG-008 PDF (1), ranking (7) incl. sizes 0, 1, 2, 5, 10, 20, 100 | 1 of 1 fails | pass; PDF rendered | UNVERIFIED | PARTIAL |
| SIG-009 | Every placement flagged for safe zones on all 8 creatives | Investigated, **no geometry defect found**. The check and the overlay read the same `SAFE_ZONE_GUIDES`. One numerical edge fixed: content exactly on a drawn edge could read as 1e-14 points short. Real-world detection accuracy not measured. | n/a | 26-case geometry set with hand-computed levels; overlay edges vs calculation; 1e-9 tolerance. | `safe-zone-validation.test.ts` (31) | n/a | 26/26: TP 17, FP 0, TN 9, FN 0 (synthetic geometry only) | UNVERIFIED | PARTIAL |
| SIG-010 | Newest creative told it was “analysed before Signal described creative this way” | **G:** the panel listed every creative not fully classified with legacy copy, including current analyses with partial or no labels; partly labelled ones could not be classified again (`classify-run` answers “already”). | Not addressed before. | `classificationGap()`: earlier / missing / partial, with copy per state; partly labelled creatives are not offered for classification. Minimum sample (10) unchanged. | gap tests (2), fixture `/qa/opportunities?classify=mixed` | n/a | pass; seen in browser | UNVERIFIED (the live creative's actual state was not inspected) | PARTIAL |
| SIG-011 | PDF inherits SIG-002/005/008 | PDF reads the same refined recommendations; only its ranking wording was its own. | — | Ranking shared (SIG-008); everything else inherited. | `report-pdf` render tests (existing) | — | 4 fixture PDFs rendered and inspected; brands checked | UNVERIFIED for real reports | PARTIAL |

## B. Before and after (audited reports)

“Before” is the live persisted output on 16 Dec (signal.creos-labs.com). “After” is the same text passed through the new code locally
(the stored originals are not readable here, so recommendations were rebuilt from the live output). **Not** production output.

| Report | Before (live) | After (local, rebuilt from live output) |
|---|---|---|
| e52be052 corn | “Remove the whitening strip demonstration” (optional; evidence quotes the echoed segment) | withheld: founded on unconfirmed speech |
| e52be052 corn | “Move ‘it actually makes.’ inside the safe zone” | “Move the disclaimer inside the safe zone”; edit: “Move the disclaimer “Money back guarantee …” at 1:15 up … keeping its wording complete and legible.” |
| e52be052 corn | 4 recommendations on 0:12–0:31 | 1: “Trim or vary the visuals”, with “For TikTok: …” and “For Meta Reels: …” lines |
| e52be052 corn | “State the main message in the opening seconds”, OPTIONAL, “already assessed as strong” | a placement improvement (a failed measured check) |
| f29eb0b9 mouthwash | 2 × MATERIAL WEAKNESS with the “already strong” note | no note |
| f29eb0b9 mouthwash | Platform: “Nothing to improve here.” | “No placement-specific changes. Resolve the N shared creative improvements in Overview.” |
| 0efb4775 | “Add burned-in captions for the spoken lines through” | “Add burned-in captions for the spoken lines”; the two on-screen-text refinements inside 0:06–0:22 folded in |
| 69572460 | “Tighten the abstract animation sequence to fewer” | “Shorten the abstract animation sequence” |
| 25e1641d | “Bring the as on-screen text in earlier” + “Move a short version of the dual active/PAP+ claim earlier” | one: “Move the dual active/PAP+ claim earlier” |
| 25e1641d | “Add burned-in captions through repeating the spoken instructions” / “Pair the existing headline” | “Add burned-in captions repeating the spoken instructions” / “Pair the existing headline with the specific before/after claim” |
| f8de91db | “…against the dark background, per.” / “…each, per (at 0:54).” / “xylitol at 0:43 at 0:54” | “…against the dark background.” / “…each (at 0:54).” / “at 0:43 and 0:54” |

## D. Output quality metrics (6 audited reports linked in the brief, 59 recommendations)

| Metric | Before (live) | After (local, rebuilt) |
|---|---|---|
| Analyses reviewed | 6 (the other 2 of the 8 were not linked) | 6 |
| Recommendations | 59 | 50 |
| Titles failing validation | 11 (incl. 2 two-word generic titles) | 0 |
| Generic “Improve <check>” titles | 9 | 4 |
| Evidence sentences with an editorial defect | 1 (“per.”) | 0 |
| Material weakness with optional note | 2 | 0 (tests; not measurable on rebuilt data) |
| Failed measured check shown as “already strong” | 4 | 0 (tests) |
| Evidence/action target mismatches | 1 | 0 |
| Duplicate pairs (same problem) | 10 | 0 |
| Recommendations on unconfirmed speech | 1 | 0 |
| App/PDF classification discrepancies | 2 | NOT MEASURED on real reports |
| Transcript segments screened in stored analyses | NOT MEASURED (needs stored data) | — |

## E. Versions and deployment

- Scoring methodology: **3.0.2, unchanged.** No score changes; consolidation and classification do not touch scores.
- Evidence: `EVIDENCE_AI_VERSION` gains `/t2.s1` (transcription config 2, screen 1). **Consequence:** the next analysis of a file already in a
  workspace's evidence cache runs the evidence step again (one vision call and one transcription) instead of reusing it.
- Validation: `VALIDATION_VERSION = 2026-12-16.1`, recorded in `analysis_meta.versions.validation`, and `versions.transcribe`.
- Quality counts: one `signal analysis quality` log event per completed analysis (counts and versions only, no text).
- Database changes: none. Migration: none. Historical analyses: corrected on read; no records rewritten. Re-analysis needed only where a
  stored transcript is wrong in a way the screen cannot see (a confident, plausible but wrong line); none identified.
- **Data issue for the owner:** the HiSmile workspace's approved brand profile describes Creos Labs (website creos-labs.com, Signal and
  Outlier as products). It was not changed. With names-only hints, Whisper would now be primed with “Signal, Outlier”.

## F. Gates

| Gate | Status | Evidence | Next action |
|---|---|---|---|
| 1 Analytical integrity | PARTIAL | regression and unit tests; rebuilt live output | deploy; re-check the 6 reports; fresh analyses |
| 2 Editorial quality | PARTIAL | 0 failures on rebuilt output; 46-case validator | deploy; read live |
| 3 Recommendation quality | PARTIAL | 10 → 0 duplicate pairs (rebuilt) | live review by a marketer |
| 4 Output consistency | PARTIAL | one classification and ranking for app and PDF; fixture PDFs | regenerate real PDFs after deploy |
| 5 Regression protection | PASS (local) | 860 unit tests, 197 browser checks, tsc, eslint, design check, build | — |
| 6 Real-world verification | BLOCKED | no fresh analyses run (paid, not authorised); not deployed | authorise a controlled set of analyses |

## G. Recommendation

**READY FOR CONTROLLED PILOTS ONLY** once deployed and re-checked: the audited defects are fixed in code and tested, but none is verified
on production, no fresh analysis has been run, and real-world OCR/vision accuracy for safe zones is unmeasured.

## Follow-up: brand profiles are blank by default, per workspace, and can be cleared (16 Dec)

**How the HiSmile profile got Creos Labs data.** No code fills a profile: one is filled only when a person types into it or uses "Draft
from website", and nothing is inherited from the organisation or another workspace. HiSmile's version 1 was drafted from creos-labs.com
and approved. Today it shows version 2, approved with every text field empty, but still holding the Creos Labs logo: the editor had no way
to remove a logo, and an emptied website field was silently kept on save.

**Two places where workspaces could overlap (fixed).** The analysis cache is per organisation, not per workspace.
1. A video's evidence was cached by file content only, although its transcript depends on the workspace's brand names (Whisper's hint).
   The same file in another workspace, or after the profile changed, reused a transcript made with the other names. The key now includes
   the hint (`evidenceCacheKey`); no hint keeps the plain content hash, so statics, carousels and workspaces without a profile are unaffected.
2. A cached assessment was keyed on the profile's version number, and every workspace counts versions from 1: workspace B's version 2
   could reuse workspace A's version-2 assessment of the same file. The key now carries a fingerprint of the exact brand text the model
   reads (`brandFingerprint`), so only identical brand information shares an assessment.

| Rule | Implementation | Evidence |
|---|---|---|
| Blank by default | Unchanged behaviour, now tested: a new workspace has no profile, documents or retrievals | `brand-profile.test.ts`; e2e "starts blank" |
| Clear brand profile | `clearProfile` + route action `clear` + dock link with a danger confirmation. Every version of the workspace (approved, draft, superseded) loses fields, website and inferred marks and is superseded; rows stay (kind and time of retrievals only, marked `cleared`) so version numbers keep rising and the daily drafting limit can't be reset; guideline documents and the alignments made against those versions are deleted | unit: removes A's information, B unchanged, repeatable, next version 4, other organisation untouched; e2e: dialog names what goes, cancel keeps the profile |
| No inheritance | Every read and write filters by the workspace (and organisation); analysis reads the asset's own workspace | unit: isolation, approve from another workspace refused |
| No hint when empty | `usableBrand`/`transcriptionVocabulary`: an empty or logo-only profile is no profile (also in `brandFor`) | unit |
| Cache invalidated on change or clear | hint in the evidence key; brand fingerprint in the assessment key | unit: changed, cleared, cross-workspace keys differ; identical match |
| Historical analyses preserved | No stored analysis is read or rewritten by Clear; scores and recommendations stay as made. A report's brand section only ever shows the approved version's alignment, so after a clear it has none | code review |
| No penalty for an empty profile | Audience relevance is set aside (unverified) without listed audiences, as with no profile | unit: identical readiness, components and categories |

Status: **PARTIAL**: implemented and tested locally, not deployed. After deploy, HiSmile's leftover logo goes with "Clear profile" (or the
new Remove link); I did not change it. No database migration is needed.

## Release verification

Production verification of this sprint's deployed code (8 live reports, 21 safe-zone detections, brand profile, cache sequence) and the
follow-up fixes are in `docs/signal-release-verification-2026-12-16.md`.
