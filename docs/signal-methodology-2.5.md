# Signal methodology 2.5.0: Meta as Feed, Stories and Reels

2.5.0 changes how Meta's placements are offered and assessed. From 2.3.0 Meta was six placements, one per app (Facebook Feed,
Instagram Feed, Facebook Stories, Instagram Stories, Facebook Reels, Instagram Reels). From 2.5.0 it is three, **Feed, Stories and
Reels**, each covering Facebook and Instagram, as an ad bought for Meta's Feed runs on both. Decided by the owner on 2026-12-14.
TikTok (For You feed) and YouTube (In-Stream, In-Feed, Shorts) are unchanged.

## What changed
1. **Three placements** (`src/app/signal/placements.ts`): stored as `Facebook & Instagram Feed`, `Facebook & Instagram Stories` and
   `Facebook & Instagram Reels`, shown as Feed, Stories and Reels on New analysis and as Meta Feed, Meta Stories and Meta Reels in
   reports. They have stored values of their own, so no earlier analysis changes meaning.
2. **Requirements: the stricter of the two apps** (`src/app/signal/specs.ts`), read from the same official pages as before
   (2026-12-13; `docs/signal-placements.md`). Nothing is enforced that neither app states.

   | Placement | Requirement | Facebook | Instagram | Meta (2.5.0) |
   |---|---|---|---|---|
   | Feed | Accepted ratios | 1.91:1, 16:9, 1:1, 4:5 | video 9:16 to 1.91:1; images 4:5 to 1.91:1 | 1.91:1, 16:9, 1:1, 4:5 (both) |
   | Feed | Minimum size | 120×120; images 600 wide | video 250 wide; images 500 wide | 120×120; video 250 wide; images 600 wide |
   | Feed | Length | 1 s to 241 min | 1 s to 60 min | 1 s to 60 min |
   | Stories | Accepted ratios | conflicting pages: not enforced | conflicting pages: not enforced | not enforced |
   | Stories | Minimum width | 250 video, 500 images | 250 video, 500 images | 250 video, 500 images |
   | Stories | Length | 1 s to 3 min | 1 s to 60 min | 1 s to 3 min |
   | Reels | Accepted ratios | 9:16 to 1.91:1 | 9:16 to 1.91:1 | 9:16 to 1.91:1 |
   | Reels | Minimum size | images 600×600; video none stated | images 500 wide; video 250 wide under 30 s, 500 from 30 s | images 600×600; video as Instagram |
   | Reels | Length | none stated | up to 15 min | up to 15 min |

   Best-practice guidance (hook window, length, cut pace, safe zone including the 6% side margins of Stories and Reels) is the
   same for both apps, so it is unchanged. Feed's recommended shapes are 4:5 and 1:1: Instagram also recommends 9:16 for Feed video,
   but Facebook Feed does not accept 9:16, so it is not recommended for the combined Feed.
3. **What this changes for a new analysis**: a 9:16 video chosen for Feed fails the accepted-ratio check (under 2.4.0 it passed for
   Instagram Feed and failed for Facebook Feed); a Stories video over 3 minutes fails the length check; a creative chosen for two of
   Meta's placements is averaged over two results, not four. Hence the version bump.

## Earlier analyses
An analysis made under 2.4.0 or earlier keeps its placements, its requirements and its score; nothing stored is recalculated. The
per-app values (and the combined values used before 2.3.0) stay readable and are no longer offered (`LEGACY_PLACEMENTS`). A revision
of an earlier analysis is assessed for today's equivalents (`currentPlacements`): Facebook Feed and Instagram Feed become Meta's Feed,
and so on, a pair becoming one.

Scores are compared only within one scoring method and one set of placements (as before), so 2.5.0 analyses form their own cohort
for benchmarks, Insights and Compare.
