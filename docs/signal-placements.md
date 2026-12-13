# Placement requirements: sources (read 2026-12-13)

Every value Signal enforces as a requirement comes from an official platform page. This file records what was read, what was not
found, and where official pages disagree. Code: `src/app/signal/specs.ts` (requirements), `src/app/signal/data.ts` (Signal's own
guidelines: safe-zone margins, hook window, pacing, length), `src/app/signal/practices.ts` (official best practice shown on reports).

**Mandatory** = stated as a limit or requirement ("technical requirements" in Meta's Ads Guide; stated limits on Google's and
TikTok's spec pages). **Recommended** = stated as a recommendation; never a failure. **Not found** = no official page read states it:
nothing is enforced, and the check reads "Unable to verify".

## Meta
From methodology 2.5.0 Signal offers Meta as three placements, Feed, Stories and Reels, each covering Facebook and Instagram; where
the two apps' pages below state different limits the stricter is enforced (comparison table in `docs/signal-methodology-2.5.md`).
The per-app rows below are what each page states, and what analyses made under 2.3.0 and 2.4.0 were assessed against.

Sources: Ads Guide pages (`facebook.com/business/ads-guide/update/{video|image}/{placement}`) and the help centre's aspect-ratio
table (`facebook.com/business/help/682655495435254`). No page shows a "last updated" date.

| Placement | Mandatory, enforced | Recommended (strategic only) | Not found / not enforced |
|---|---|---|---|
| Facebook Feed | Ratios 1.91:1, 16:9, 1:1, 4:5 (help-centre table); video 1 s to 241 min; video ≥120×120; image width ≥600 | 4:5 at 1440×1800; sound and captions | Image minimum height (wording ambiguous); safe-zone margins; how 9:16 is adapted |
| Instagram Feed | Video ratio 9:16 to 1.91:1; image 4:5 to 1.91:1; video 1 s to 60 min; width ≥250 (video), ≥500 (image) | Video 9:16 at 1080×1920; image 4:5; sound and captions | Safe-zone margins; crop behaviour |
| Facebook Stories | Video 1 s to 3 min; width ≥250 (video), ≥500 (image) | 9:16 at 1440×2560; safe zone 14% top, 35% bottom, 6% sides | **Accepted ratios: the Ads Guide requires 9:16 but the help centre also lists 1.91:1, 16:9, 1:1, 4:5. Not enforced.** |
| Instagram Stories | Video 1 s to 60 min; width ≥250 (video), ≥500 (image) | 9:16 at 1440×2560; safe zone 14% / 35% / 6% | Accepted ratios (same conflict) |
| Facebook Reels | Ratio 9:16 to 1.91:1 (help-centre table); image ≥600×600 | 9:16 at 1440×2560; safe zone 14% / 35% / 6%; sound strongly recommended | Video minimum size; length limit ("No maximum limit") |
| Instagram Reels | Ratio 9:16 to 1.91:1; up to 15 min; width ≥250 under 30 s, ≥500 at 30 s or more; image width ≥500 | 9:16 at 1440×2560; safe zone 14% / 35% / 6% | Video aspect tolerance |

From methodology 2.4.0 the 6% side margins are measured and checked for Stories and Reels, with the top and bottom (`docs/signal-methodology-2.4.md`). Earlier analyses were checked on top and bottom only.

## Carousels (read 2026-12-14)
Meta's Ads Guide has a carousel spec page for each of its six placements (`facebook.com/business/ads-guide/update/carousel/{placement}`;
no page shows a date), so **Meta runs carousels in Feed, Stories and Reels on both apps**. What the pages say:

| Placement | Carousel | How it is shown, per the page |
|---|---|---|
| Facebook Feed | 2 to 10 cards, 1:1, at least 1080×1080; video allowed | Swiped in the feed |
| Instagram Feed | 2 to 10 cards; images 4:5, "only 1:1" once a card is video | Swiped in the feed |
| Facebook Stories | Images only ("video is not supported"); the page says both "up to ten" and "3 to 10" cards, and recommends 1:1 with a 1080×1920 resolution | A tailored number of cards shows automatically, the rest on request |
| Instagram Stories | 2 to 10 cards, 9:16, video 1 to 15 s | "Between one to three cards automatically"; the viewer expands the story for the rest |
| Facebook Reels | 2 to 10 images, 9:16 | Mainly as horizontally scrollable "product tiles" below the ad; card links need a catalogue |
| Instagram Reels | 2 to 10 images, 9:16 (1% tolerance), while also recommending "at least 1080×1080" | Not described, beyond catalogue thumbnails below the ad |

Signal's carousel assessment judges a sequence a person swipes through card by card (opening card, flow, closing action, one shape
across cards), which is how Feed shows a carousel. Stories and Reels show it differently, run images only on Facebook Stories and on
Reels, and several pages contradict themselves, so **Signal assesses carousels for Meta's Feed only**. Stories and Reels show
"Not supported" for a carousel with the reason "Signal assesses carousels for Meta's Feed only." (never a claim that the placement
cannot run one). Extending carousels to Stories and Reels would be new scoring work and is logged as an open decision. Meta's help
centre articles on carousels in Stories (`/business/help/201503794673956`, `/563160870814943`) and across its apps
(`/773889936018967`) could not be read (their text needs JavaScript); nothing from them is used.

## TikTok: For You feed (Auction In-Feed)
Source: `ads.tiktok.com/resources/help/article/tiktok-auction-in-feed-ads` (last updated June 2026); best practice from
`ads.tiktok.com/help/article/creative-best-practices` (June 2025).
- Mandatory: 9:16 ≥540×960, 16:9 ≥960×540, 1:1 ≥640×640; up to 10 minutes; ≤500 MB; ≥516 kbps.
- Recommended: 9:16, ≥720p; hook in the first 6 seconds, proposition in the first 3; sound on.
- Spark Ads: TikTok calls it "a native ad format"; it is not a placement and is not offered.
- Not found: an In-Feed **image** spec (so a still image is "Not supported" on TikTok), safe-zone numbers (TikTok ships
  downloadable templates only), behaviour for non-recommended ratios, a minimum length.

## YouTube
Sources: Google Ads Help `6055025` (skippable in-stream), `11462260` (non-skippable and bumper), `6227733` (in-feed), `16041697`
(Shorts), `9128498` (vertical video), `13695777` (Demand Gen). No article dates.
- **In-Stream** mandatory: ratios 16:9, 9:16, 1:1 (recommended) and 4:3, 2:3 (SD, accepted); minimum 640×480 landscape, 480×640
  portrait, 480×480 square (720p recommended). Skippable: any length; non-skippable ≤30 s and a 30-second one must be horizontal.
  Signal is not told which is bought, so length is not enforced (the note says so). Skip after 5 seconds.
- **In-Feed** mandatory: the same ratios and minimums; any length. Recommended 16:9 or 1:1. Google says some campaign types do not
  show vertical ads in-feed (a 9:16 creative reads "May need adapting").
- **Shorts** mandatory: up to 3 minutes; only the first 60 seconds play in the Shorts feed. Accepted 9:16 to 16:9; horizontal is
  served with blurred bars above and below (official, so Signal measures the safe zone in the Shorts frame). Recommended: vertical,
  10 to 30 seconds for action; sound. Not found: minimum resolution, a minimum length independent of campaign type, safe-zone numbers
  (only in a reference image).
- **Demand Gen**: Google calls it a campaign type serving YouTube (including Shorts), Discover, Gmail and more. Not a placement.

## Signal guidelines that are not official figures
Safe-zone margins for Feeds, TikTok and YouTube, hook windows, cut pace and duration guidance are Signal's working guidelines
(`data.ts`), labelled "Signal's guideline" wherever they are shown, and are never reported as platform requirements.
