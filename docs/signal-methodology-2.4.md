# Signal methodology 2.4.0: Meta's side margins

2.4.0 adds one thing to 2.3.0 (`docs/signal-methodology-2.3.md`): on **Facebook and Instagram Stories and Reels** the safe-zone
check also requires key content (text, logo, product) to stay about **6% clear of the left and right edges**, the side margins
Meta's Ads Guide publishes for those placements alongside roughly 14% top and 35% bottom (re-read 2026-12-13; sources in
`docs/signal-placements.md`). Decided by the owner on 2026-12-14.

## What changed
1. **The model measures four edges, not two** (`src/lib/signal/claude.ts`, prompt 8). For every sampled frame of a video, and once
   for a still image, it reports the clear space between each edge and the nearest key content: top and bottom as a percentage of
   the height, left and right as a percentage of the width. As before, it reports measurements only; the app decides the verdict.
2. **The worst frame decides each edge** (`aggregateSafeZone`), so the evidence names the moment for each. The sides are used only
   when every usable frame has them.
3. **Side margins only where the platform publishes them** (`SAFE_ZONE_SIDES` in `src/app/signal/data.ts`): 6% for Facebook
   Stories, Instagram Stories, Facebook Reels and Instagram Reels. TikTok and Google publish no side figure on a page Signal could
   read, so none is invented and their sides are not checked. Feeds and YouTube In-Stream have none either.
4. **Same verdict rule as top and bottom** (`safeZoneCriterion`): clear of every margin is a pass; up to 5 points short on the
   worst edge is partial; further short is a fail. On a 6% margin that means content touching the edge (under 1%) fails.
5. **Shown where the margins are shown**: the report's placement preview and the PDF's placement diagram shade the side margins
   between the top and bottom bands, and the safe-zone recommendation names them.

## What did not change
Scoring weights, every other check, and how placements combine into the overall score (still the plain average, kept by the
owner on 2026-12-14). Signal assesses carousels only for Meta's feeds, which publish no side margin, so the carousel prompt is unchanged.

## Earlier analyses
An analysis made under 2.3.0 or earlier keeps its score and its top-and-bottom safe-zone result; nothing stored is recalculated.
The model's cached answers are keyed by prompt version, so a file analysed again under 2.4.0 is measured afresh. If a judgement
without side measurements ever reaches the check, the verdict rests on top and bottom and the evidence says the sides were not
measured: missing is never read as clear.

Scores are compared only within one scoring method (as before), so 2.4.0 analyses form their own cohort for benchmarks, Insights
and Compare.
