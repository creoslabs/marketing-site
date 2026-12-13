# One set of numbers and words across the report, the client page, the PDF, the library and the dashboard

## The rules (`src/lib/signal/report-facts.ts`)

| Term | Means | Where it is counted |
|---|---|---|
| **assessment finding** | a strategic check that is Weak or an Opportunity | the executive-summary sentence, the "Fix first" card |
| **recommended change** | one open item of the revision brief (one change can address several findings, so this number differs on purpose) | the findings list heading |
| **confirmed technical issue** | a requirement that was checked and not met | "Fix first", the Technical sub-score |
| **unable to verify** | could not be checked; never a failure | the placement note |

A placement's state is one rule (`placementStatus`), used by the report, the client page and the PDF:

1. **Not met**: a requirement was checked and not met.
2. **Review**: readiness is under 85.
3. **Not verified**: readiness is 85 or more but no requirement of the placement could be checked at all.
4. **Ready**: readiness is 85 or more and nothing checked failed. Requirements that could not be checked are named beside the word ("1 of 3 requirements met; 2 could not be verified"), so Ready never hides them.

85 is the same bar as the headline tier ("Ready for review"), so a headline and its placements agree.

The two sub-scores (Best practice, Technical) are the ones stored with the analysis, as in the library and the dashboard. An analysis made before they were kept is read from its assessment.

## What was contradicting, and is fixed

- The report said "4 assessment findings to address" in the summary, "3 opportunities" under Fix first and "6 opportunities found" over the list: three definitions under one word. Now: findings in the first two, "recommended changes" over the list.
- The report called a placement "Overlap risk" for any failed requirement (an aspect ratio, say); the PDF called it "Review". Both now say "Not met".
- A creative the headline called "Ready for review" showed "0 of 2 ready" under Placement readiness whenever a platform publishes no minimum to check (most of them). It no longer does, and the one case that cannot be called Ready (nothing checkable at all) says "Not verified".
- The report showed Best practice and Technical re-read from the evidence while the library and dashboard showed the stored scores.
- The PDF's "ready" pill was green at "0 of 2 ready".

## Not changed (and why)

- The one-paragraph assessment on **new** analyses is written by the model and can use its own words and counts. The numbers beside it come from the rules above; a model sentence that contradicts them cannot be caught here. Checking its numbers is a follow-up.
- `failed_checks` stored on an analysis counts Weak strategic checks as well as technical failures. It orders the library's "needs work" sort and appears in the integrations export; no report or dashboard screen shows it as a count.
- Outlier-facing screens were not touched.

## The PDF

- Pages grow with what they hold (a page is at least one A4 sheet) instead of cutting off whatever did not fit; items do not split across sheets.
- The creative is shown at its own shape on a dark ground, never cropped (it was cropped to a narrow column).
- The placement preview on page 3 shows the creative itself. It showed a stock photograph of a skincare bottle on every report, whatever the creative; that file is deleted.
- Check with `/qa/pdf` (`?stress=1` for a report longer than a page, `?shape=1x1|4x5|9x16`).

## Client report links

- A link opened on a product's own host (`signal.<host>/share/signal/<token>`) was rewritten into the signed-in app and sent the client to the sign-in page. `/share/...` now stays public on every host (`src/lib/proxy-paths.ts`, tested).
- Link previews (Slack, email, chat apps, search engines) no longer count as views, so "viewed N times" means a person's browser (`src/lib/signal/preview-bots.ts`).
