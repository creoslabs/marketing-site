# Signal remediation sprint, 17 December 2026: working defect register

Live document for the "Mandatory analytical reliability and commercial release remediation" sprint. Updated as work lands. Raw
production captures are kept out of the repository in `.signal-audit/` (git-ignored); only short quoted headings appear here.

## Forensic baseline (production, read-only, HiSmile workspace, captured 17 Dec)

- Library: 18 analyses (15 videos, 3 statics). Scored 15, incomplete 3 (`a66ba448`, `80f902b8`, `bce0d36c`), failed 0.
- All on methodology 3.0.2; objective "sales"; videos on 4 placements (Meta Stories, Meta Reels, TikTok, YouTube Shorts), statics on 2.
- 159 recommendations presented (the audit's 13: 124). Capture: page data of each report, `.signal-audit/production-baseline-2026-12-17.json`.
- Brand profile: cleared (both versions "cleared"); not changed.
- Credits: 28 of 1,000 used this month at capture.

## Root causes established

| ID | Root cause | Evidence |
|---|---|---|
| SIG-029 | Frame-reading answer arrives complete (6,058–6,630 output tokens, same as scored runs) but its `frames` list is not an array (written as text that does not parse), so `readToolInput` rejects it ("unreadable"). The second attempt can never run on Hobby: it needs the first reading to end within ~44 s of the start (deadline 260 s, 1.5× attempt + 150 s reserve), and readings take 53–77 s. | Owner's DB query: `problem = unreadable` on all three; tokens and times per video. |
| SIG-030 | Headings are prefixes of the edit text cut by heuristics (`titleCandidates` → `titleProblems`), so a cut that the validator misses ships as a fragment, and a cut it rejects falls back to "Improve <check name>". | 23+ "Improve …" headings; fragments such as "Show a second person's before/", "Frame the shot so both the top". |
| SIG-031 | Suspected: the reference stripper (`humaniseRefs`, rec-refine.ts ~188) reads "see" in "easier to see (F@..)" as a reference introducer and removes the verb with the reference, leaving "easier to.". The validator does not treat a sentence-final infinitive "to" as unfinished. | Report `87e25941` edit ends "…easier to."; raw stored text not readable here. |
| SIG-032 | Same as SIG-030: the generic heading is the validation fallback, not a lack of specific instructions (the edits carry specific actions). | Edits behind generic headings name concrete actions. |
| SIG-033 | `measuredFindings` (v3/recommendations.ts:100-128) keeps only the worst placement's evidence sentence and lists every placement that fell short; `specificMeasured` (v3/view.ts:369-381) turns that sentence's "workable" figure into the target for all. TikTok workable 34 wins at 48–60 s; above 60 s Stories' 60 wins (tie order). A test (specific-measured.test.ts:33) locks the inheritance in. No score defect. | Duration trace (subagent), DURATION_THRESHOLDS data.ts:344-365. |

## Platform duration figures (read 2026-12-17)

- TikTok in-feed: up to 10 min (non-Spark); recommends 21–34 s "for most ads". ads.tiktok.com help aid=6669199281502552069; video-advertising-guide.
- Instagram Reels: 0 s–15 min; no official length recommendation found. Facebook Reels: no maximum stated.
- Instagram Stories: 1 s–60 min; under 16 s plays in full, longer may be split into cards. Facebook Stories: 1 s–3 min; over 15 s split into cards.
- YouTube Shorts: up to 3 min; only the first 60 s play in the Shorts feed; under 60 s recommended, 10–30 s for action ads. support.google.com/google-ads/answer/16041697.
- Signal's coded figures (ideal/workable): Stories 15/60, Reels 30/60, TikTok 15/34, Shorts 30/60. TikTok's 15 s ideal is below TikTok's own 21–34 s; Reels' 30/60 has no official basis. Calibration is an owner decision (scoring).

## Status

| ID | Status | Notes |
|---|---|---|
| SIG-029 | built (local) | Strict tool use; per-attempt record and failure stage (`EVIDENCE_FAILURE`); retry of a video from its saved frames (`retainedFromStored`, `RetainedVideo`); one automatic recovery in a fresh request (`auto-recover.ts`, POST on the existing `/api/cron/analysis-retry`: a separate route exceeded the Hobby plan's 12-function limit); library and report action from one decision (`recoveryAction`); reliability log line per run. Report button wording pending (file shared with presentation work). |
| SIG-030/032 | built (local) | `rec-heading.ts`: instruction read into change and preserve clauses; heading built from the change; one grammar check (`headingProblems`); chooser across model, earlier and built candidates; category action instead of "Improve <check>"; final gate in the refiner and before display (`ensureHeading`, `gateHeadings`). Model now returns `heading` and `preserve` (assess prompt 5). Local reconstruction on the 121 model-written production recommendations: broken headings 37 → 0, category headings 30 → 0, no complete heading 1 (its edit text is itself damaged, SIG-031). |
| SIG-031 | built (local) | Root causes fixed (see below); display gate added. |
| SIG-033 | built (local) | `duration-advice.ts`: each placement's own target (its ideal), grouped, shortest cut first; Signal's guideline said as such, platform behaviour as fact; no jump at 60/61 s; model "shorten the whole ad" lines dropped when Signal's length check fell short; pace issues attributed to the creative, not to placements. 149 tests over every boundary and placement mix. Levels and scores unchanged. |
| SIG-020 | built (local) | Margin elements ranked (disclosure, headline, offer/price/CTA, product/brand, caption, other); one recommendation moves the top ones together; disclosure or headline in the margin raises the recommendation's priority; element names drop their pose ("held upside down"); edges exact, positions estimated, said so. Level unchanged (tested). |
| SIG-021 | built (local) | Report preview shows the whole creative at its own ratio on a dark stage: 9:16 crop 8.1% (1280) / 36.0% (390) → 0% at 9:16, 4:5, 1:1, 16:9, statics and frameless videos, both themes. |
| SIG-026 | built (local) | PDF pagination compares joined and separate layouts; safe-areas card on the Technical page in 12 of 13 fixture PDFs (was alone on the last page in 6); production-shaped 3-placement fixture 5 → 4 pages. Owner trade-off: a short end of the creative section may sit on a page 32–39% full. 5+ placements still put the card on its own page (approved layout limit, logged). |
| SIG-027 | built (local) | Policy in `src/app/signal/dates.ts`: calendar dates in UTC everywhere; times of day and greetings after mount. Applied to the five components; tests pin 2026-12-16T14:30Z (17 Dec in Sydney) and prove the old code hydrates wrongly. Shared AppSidebar and usage meter have the same pattern (logged, shared components). |
| Strict fallback | built (local) | If the API refuses a strict schema, the call is sent once without strict mode (tested), so a schema problem cannot stop analyses. |
| SIG-028 | built (local) | `VALIDATION_VERSION` 2026-12-17.1; per-analysis versions were already recorded at generation; report data now carries `versions.generated` and `versions.presentation` separately. |
| Cache isolation | built (local) | v3 analysis cache scoped per client workspace (`cacheScope`), not per organisation. |
| Monitoring | built (local) | `docs/signal-reliability-monitoring.md`: queries for first-attempt and eventual completion, failure stages, time, tokens. |

## Heading generalisation (dataset B, 107 independent cases)

- First run, before any change prompted by the set: 94 of 107 passed (87.9%). Failures recorded below; fixes made after this run are
  general (word classes, clause handling), and a second run is reported separately because it is no longer independent.
- First-run failures (13), by cause: locative destination not accepted ("on screen together"); phrasal verbs ("spell out", "walk
  through"); pronoun objects referring to the previous clause ("…but raise it", "Do not shorten X. Move it"); "re-" verbs
  ("re-export", "rebalance"); number compounds ("4.8-star"); passive endings ("can be paused"); short headings dropping their content
  ("Add a lower-third naming …"); "second" treated as a modifier; "lower/raise" treated as movement verbs.
- Second run after those general fixes: 107 of 107 (not independent). Dataset A (production patterns): all pass.
- SIG-031 root causes fixed: (1) `humaniseRefs` read "see" in "easier to see (F@59)" as a reference introducer; now only after a comma.
  (2) `sentencesOf` and `withoutForbiddenClaims` split sentences inside straight quotes, so a claim filter dropped half a quoted
  disclaimer ("T&Cs apply only at hismileteeth.com' so it is…"); now quote-aware. (3) Validator flags an infinitive without its verb
  ("easier to."). (4) Display gate leaves out only a damaged last clause when the rest is whole (`withoutDamagedClauses`).

## Production verification of 55df655 (17 Dec)

Deployed and confirmed live (library offers "Retry to score" on the 3 incomplete analyses, 0 "Reupload"). All 18 reports re-read from
production with the baseline method:

| Measure (18 reports, 159 recommendations) | Before deploy | After 55df655 |
|---|---|---|
| Headings failing the grammar check | 40 | 0 |
| Category-only ("Improve …") headings | 31 | 0 |
| Generic or broken Fix First | 0 | 0 |
| Recommendations / optional | 159 / 37 | 159 / 37 |
| Scores changed | — | none |
| Texts with damaged sentences | 6 | 5 (all five pre-existing, unchanged) |

Found on production, fixed locally (next push):
- Measured findings (length, safe zones) on stored reports still showed the old wording: reports read their stored findings. Now the
  measured findings are presented from today's re-derivation of the stored evidence when it scores exactly as the record
  (`withCurrentMeasuredFindings`); scores stay the stored ones.
- One heading had lost its noun ("Show a second person's alongside …") via the earlier candidate method; the grammar check now rejects a
  possessive followed by a preposition, and the built heading ("Show a second person's before/after") wins.
- Five texts with an unclosed reference list ("(at 0:35, 0:41, 0:45."): `boundText` cut long sentences at a comma inside brackets; now
  masked. Stored text is repaired at display by closing the list (`withClosedReferences`), words unchanged.

## Production verification of f004330 (17 Dec)

Live (prioritised safe-zone evidence present). All 18 reports re-read: headings failing the check 0 (was 40), category headings 0 (was
31), damaged sentences 0 (was 6; one apparent "$2e" was React's reference to a text chunk sent separately, and the chunk's text is whole),
scores unchanged, 159 recommendations, 37 optional. Safe zones now name the disclaimer first where one is in the margin (e.g. "Move the
disclaimer and the purple strip above the bottom interface").

Found and fixed locally (next push): the refiner shortened Signal's own measured headings: every length heading read "Cut a
15-second version" without its placements (implying one target for all four), and four safe-zone headings fell back to "Move key content
inside the safe zone". A complete measured heading is now used whole (rec-refine.ts titleFor); tests added.

## Authorised retries of the 3 incomplete analyses (0bad9d9, 17 Dec 01:09–01:16 UTC)

| Analysis | Result | Time | Notes |
|---|---|---|---|
| a66ba448 (63 s) | scored | 136 s | read again from its saved frames; 1 credit (28 → 29) |
| 80f902b8 (51 s) | failed: "came back incomplete" (the assessment step) | 133 s | the run threw, so it was marked failed: out of the library, report 404. No credit. |
| bce0d36c (75 s) | still unscored: frame reading unreadable again | 123 s | report still shown; no credit |

Findings and fixes (local, next push):
- A failed recovery hid the analysis (status "failed"). Now the recovery keeps the incomplete run's rows and, if the run fails, puts
  them back and the analysis to "done" (`restoreAfterFailedRecovery`); an analysis left "failed" by this (80f902b8) is accepted for
  recovery.
- The assessment answer grew with each issue's heading and preserve fields; its budget is now 12,000/16,000 tokens (was 8,000/12,000;
  only what is written is billed). Suspected cause of 80f902b8, not confirmed (no record is kept for a run that throws).
- bce0d36c's repeat suggests the strict schema may have been refused and the earlier mode used; unconfirmed. Each attempt now records
  whether strict mode was used and, when unusable, the answer's shape (types and sizes only: `answerShape`).

## Retries after 3e6641a (17 Dec 01:23–01:27 UTC)

| Analysis | Result | Time |
|---|---|---|
| 80f902b8 | repaired (accepted although left "failed") and **scored** 65 | 123 s |
| bce0d36c | **scored** 62 (the frame reading succeeded this time) | 131 s |

Usage 29 → 31. No "Retry to score" or "Reupload to score" labels remain in the HiSmile library. All 13 fresh videos are now scored, 3 of
them after one recovery each. The retries are not evidence about first-attempt completion.

Reading the three recovered reports (first output generated by the new code) found five defects, fixed locally (tests reproduce each on
the pushed code; across the 150 recommendations captured from 18 reports the fixes change no heading):
1. The duration instruction lost which length applies where ("15 seconds or less, and 30 seconds or less"): a placement list naming
   only some of the placements is now kept.
2. A category action contradicted its edit ("Caption the key spoken lines" on an edit about a silent gap): the finding's own model
   heading, then its instruction's clause, are tried before any category action.
3. Complete model headings were refused for carrying a time ("earlier than 0:43") or opening on a verb outside the list: times are
   removed and any plain verb may open a model heading; its words may come from the finding's problem as well as its edit.
4. Two different disclosures (0:00 and 1:00) both read "Make the disclosure text easier to read": the later one takes its own heading.
   Building it exposed two builder faults, also fixed: "Keep X, but change Y" counted X as a change; an object pronoun standing for
   the kept thing lost the change after it ("with higher contrast").
5. "…of the core benefit immediately" (the "before what" cut) now fails the grammar check; and a placeholder for unreadable text
   ("[small legal disclaimer text]") is named, not quoted, in the safe-zone evidence.

## Verification of 3b6d020 on production (17 Dec 02:07 UTC, read-only, HiSmile)

18 reports, 169 recommendations (38 optional), all 18 scored; no retry or re-upload labels. Capture: `.signal-audit/production-after-3b6d020.json`.

| Check | Result |
|---|---|
| Headings failing the grammar check | 0 |
| Category or "Improve …" headings | 0 |
| Duplicate headings within a report | 0 (a66ba448's two disclosures now differ) |
| Duration instruction says which length applies where | yes, all 15 duration recommendations |
| Placeholder quoted as text | 0 |
| Scores | the 15 previously scored unchanged; a66ba448 70, 80f902b8 65, bce0d36c 62 |
| Damaged text | 4 real (each in issue and summary), 2 false alarms (quoted speech: "good good", "whitening whitening") |

The four damaged problem texts predate this push (three are identical in the pre-sprint baseline capture; bce0d36c's was regenerated with
the same fault). All come from turning frame ids into times: "(at 0:49),)", "(at 0:01, 0:02) and 0:03,)", "(at 0:47) 'strength')", and a
problem that starts mid-quotation ("T&Cs apply only at …') is listed …"). The earlier "damaged sentences 6 → 0" measure did not check the
problem field this way, so it missed them. Fixed locally (pending push):
- `withRepairedMoments` (editorial.ts) repairs the four shapes at read time; across all 678 text fields it changes only these 8.
- The id rewriter (`humaniseRefs`) now reads lists separated by "and" or ending in a stray comma, and ids that label a quotation, so new
  analyses do not produce them.

## Verification of d9b2c73 on production (17 Dec, read-only, HiSmile)

18 reports, 169 recommendations, all scored. Against the 3b6d020 capture: scores, recommendation counts and headings identical; exactly
the 8 intended text fields changed (the four problem texts, each in issue and summary), now whole: "(at 0:49) repeat", "(at 0:01, 0:02
and 0:03)", "(at 0:47, 'strength')", "The text 'T&Cs apply only at …' is listed …". Damaged text: 0 apart from 2 quoted stumbles in speech
("good good", "whitening whitening"), which are what the findings describe. Headings failing the check, generic or duplicated: 0.
The PDF reads through the same gate but was not re-exported (UNVERIFIED for PDF). The id-rewriter change only affects new analyses;
none has run since (UNVERIFIED live). Capture: `.signal-audit/production-after-d9b2c73.json`.
