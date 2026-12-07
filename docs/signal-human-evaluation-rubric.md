# Signal: human evaluation rubric

Purpose: compare Signal's output with independent judgement from experienced marketing professionals. Another AI model is not ground truth. Until this has been done, Signal's strategic accuracy is **unverified**.

## Set-up

- Assets: synthetic or properly authorised creative only. Aim for 40 or more, covering static, portrait, landscape and square; UGC, testimonial, demo, awareness, conversion, service and recruitment; some intentionally poor and some strong but unconventional; known audio cases (immediate, late, none, quiet); early and late product; captions present and absent.
- Raters: at least 3 per asset, working independently, blind to Signal's output until they have scored. Record experience and platform specialism.
- For each asset the rater is told the placement(s) and campaign objective, exactly as Signal was.
- Run Signal fresh (cache bypassed) at least 3 times per asset so variation can be separated from disagreement.

## What each rater records (per asset and placement)

1. Overall readiness for the stated placement and objective: 1 to 5.
2. For every Signal criterion: does it apply to this creative (yes/no); is Signal's verdict (Strong/Opportunity/Weak) right (agree / too harsh / too generous); is the cited evidence true (yes/no/cannot tell).
3. Important issues Signal missed (free text, one per line).
4. For each recommendation: specific (1-5), actionable (1-5), relevant to the cited criteria (1-5), title and instructions consistent (yes/no), any unsupported claim (yes/no, quote it), would you make this edit (yes/no).
5. Is the highest-impact recommendation the right one (yes/no, and which would you pick).
6. Are any statements about performance, retention or likely results implied (yes/no).

## Scoring

Compute per format, placement, objective and category, never pooled into one number:

- False-positive rate: criteria Signal rated Weak/Opportunity that a majority of raters rated fine.
- False-negative rate: issues a majority of raters raised that Signal did not.
- Criterion agreement: share of verdicts a majority of raters agree with.
- Evidence accuracy: share of cited evidence marked true.
- Unsupported-claim rate and recommendation relevance rate from item 4.
- Rater-to-rater agreement (report it; if raters disagree with each other as much as with Signal, say so).
- Signal repeat variation: spread of overall score, criterion verdict flips, and top-recommendation stability over the repeated runs.

Report counts with sample sizes. Do not report a percentage from fewer than 30 judgements per cell.

## Acceptance (proposed, to be agreed before running)

- Evidence accuracy at or above the agreed bar, with every failure reviewed.
- Zero contradictory findings and zero invented measurements on the audio and timing test assets.
- Repeat runs: technical results identical; overall score and verdict flips within the thresholds set from the observed variation.
