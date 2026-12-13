# Outlier screens: audit and rebuild against Signal Design File v2

Date: 2026-12-13. Sources: the approved Signal Design File v2 (Figma `EoV0kvAbg4yKVxF58ad9e0`, dark `0:1`, light `2024:2`) and the `signal-design` skill. The file draws **no Outlier frames**, and the owner confirmed on 2026-12-13 that **the Signal screens are not applicable to Outlier: only the styling, design principles and typography carry over** (tokens, type roles, capitals titles with the accent last word, the cream feature card, pills, panels, density and hierarchy rules). Each Outlier screen is laid out for its own content; the "closest pattern" column below names the Signal pattern whose language it borrows, not a layout to match.

Decision: the owner asked on 2026-12-13 for Outlier to be rebuilt in the Signal language. This replaces D15's "Outlier keeps the old shell until it is offered to customers". Outlier now uses the `.ws-signal` palette in both themes, the Signal sidebar shell and the Signal dialog skin. Outlier's data, scoring (views ÷ the creator's own running median) and API behaviour are unchanged.

## Inventory (before)

The shell was the old top-tab `AppHeader` (`skin="legacy"`, shared `.ws` palette, dark only, no theme control). Counts are from the code on 2026-12-13: legacy components = `StatsRow`, `Card`/`CardHead`, `Alert`, `Chip`, `EmptyState` large and similar parts the skill bans on Signal screens.

| # | Screen | Route | Files | Legacy parts | Literal colours | Emoji | Inline styles |
|---|---|---|---|---|---|---|---|
| 1 | Home | `/outlier` | `page.tsx`, `onboarding-checklist.tsx` | 27 | 2 | 3 | 35 |
| 2 | Feed | `/outlier/feed` | `feed/feed-grid.tsx` | 6 | 0 | 4 | 6 |
| 3 | Trends | `/outlier/trends` | `trends/page.tsx`, `worth-repurposing.tsx` | 8 | 3 | 2 | 23 |
| 4 | Creators | `/outlier/creators` | `creators/creators-table.tsx` | 8 | 0 | 2 | 29 |
| 5 | Creator | `/outlier/creators/[id]` | `creators/[id]/page.tsx`, `posts-grid.tsx`, `notes-field.tsx` | 26 | 0 | 1 | 35 |
| 6 | Favourites | `/outlier/favourites` | `favourites/favourites-grid.tsx` | 2 | 3 | 6 | 11 |
| 7 | Progress | `/outlier/progress` | `progress/page.tsx` | 22 | 0 | 5 | 48 |
| 8 | Post | `/outlier/video/[id]` | `video/[id]/page.tsx`, `video-actions.tsx` | 16 | 8 | 3 | 54 |
| 9 | Repurposed script | `/outlier/repurpose/[id]` | `repurpose/[id]/page.tsx` | 12 | 0 | 0 | 23 |
| 10 | Hook style | `/outlier/tags/[tag]` | `tags/[tag]/page.tsx` | 8 | 0 | 3 | 13 |
| 11 | Integrations | `/outlier/integrations` | shared `IntegrationsPage` | (shared) | 0 | 0 | 0 |
| | Shared post card and tile | | `src/components/app/media.tsx` (Outlier only) | `Chip` with emoji | | 3 | |
| | Loading and error | 11 `loading.tsx`, `error.tsx` | | legacy skeletons, `RouteError` | | | |

## Findings that apply to every screen

1. **Wrong shell and palette.** Top tabs and the shared graphite palette instead of the Signal sidebar, warm v2 palette and the dark and light themes. Dialogs, toasts and confirms used the legacy skin.
2. **No theme support.** Several hex literals (`#0b0b0a`, `#55534d`, `#46443f`, `#b9b6ae`, `#8c8a84`, `#5e5c56`) and paper cards that only work on a dark page.
3. **Banned parts.** `StatsRow` (big numerals in a strip) on Home and Creator; `Card`/`CardHead` with mono labels everywhere; `Alert` with an emoji; `EmptyState` large with emoji; `Chip` used as filters (paper pill selected state).
4. **Emoji as icons and status** (🎬 tile fallback, 👁 and ⚡ on every post card, ⚠️ ✅ 💤 ⏸️ 🕒 🌱 📭 🔍 🔭 🏷️ ⏳ ⭐). The skill prohibits them.
5. **Titles.** Numbered eyebrows ("01 / Home") and sentence-case two-line titles with a grey second line, not capitals with an accent last word. The creator name is a 52px display face.
6. **Type off the scale.** 13 to 22px body sizes and 26 to 72px numerals set inline. The skill's roles are 10, 12, 16, 18, 20 and 30.
7. **Density.** Home shows a stats strip, a checklist, an announcement bar, an integration prompt, an alert, a grid and four side cards at once, with no single focal point. Creators has 8 columns (the limit is 5 or 6).
8. **Creatives cropped.** Tiles are fixed-height `object-fit: cover`. The skill shows a creative at its own ratio on a dark stage.
9. **No dev fixtures.** No screen could be seen without Supabase and an operator account.

## Per-screen findings and the rebuild

| Screen | Language borrowed from | Findings | Rebuild |
|---|---|---|---|
| Home | Summary and list, Overview `1:2352` / `2024:3` | Stats strip duplicates the header sentence; "Best score" repeated; paper "Pattern" card with literal colours; four side cards compete | Greeting header with the name as the accent word. Top row `560fr/280fr`: **cream feature card "Top outlier"** (native-ratio stage, score, views ÷ median, open), side rail with Pattern worth taking and Processing now. Below: section title "TODAY'S TOP OUTLIERS" with a grid; Needs attention and Recent repurposes as list panels. Onboarding is a cream setup card; a paused pull is an inline callout. |
| Feed | Browse, Creative library `1:3735` / `2024:682` | Paper chip filters; emoji empty states; fixed-height cropped tiles | Header with Select (secondary) and Add creator (primary); one filter row (platform pills, Creator, Hook style, Date, outliers switch, sort); grid of repeated cream post cards; Show more; selection bar. |
| Trends | Summary and list plus a cream focal card | Bars in `--ws-grey`, 26px numerals, emoji empty state, paper card with literals | Panel "Hook styles beating the median" as meter rows (accent fill, values in tabular figures); cream feature card "Worth repurposing" with thumbnails on a dark stage and the black pill. |
| Creators | Table, Overview "Recent analyses" | 8 columns, inline table, emoji empty state, chips as filters | Search, sort and platform and thin-history pills in one row; Signal `Table`: Creator (avatar, name, handles), Median views, Best 30D, Above 2×, Trend, menu. Cadence moves to the creator page. |
| Creator | Detail with sections, Report `2:3171` | 52px name, stats strip, chip handles, inline chart literals | Back link, capitals name, handles as tags, actions. **Cream feature card** with the creator's figures (median, best 30D, above 2×, cadence and trend) beside the views chart panel; platform `LinkTabs`; Hook styles panel; Notes panel; Posts grid. |
| Favourites | Browse | Decorative emoji stack (illustrative scores, prohibited); chip filters | Collection filter pills, grid of post cards with the collection control; empty state is a panel with one sentence and one action. |
| Progress | Summary and list | Warn boxes with emoji, mono pipeline chips with arrows, 22px titles | Failure groups as panels with a warn `Callout` and a retry; a pipeline stepper; Running, Queue and Finished as `ItemList` panels. |
| Post | Detail with sections, Report hero | 72px numeral on a paper card with literals; beat colours as literals; tooltips as the only home for stat meaning | Back link and creator line; left: native-ratio stage; **cream score card** (score, views ÷ median, rank) as the focal point; stat tiles; Structure panel (beat bar in accent and neutral tokens); Caption; Transcript in the rail. |
| Repurposed script | Comparison, Compare `2010:2` | Hook on a paper card; beats as cards in a column of cards | Header with title; **cream Hook card**; Your content panel; Original and Reworked as two equal panels of disclosure-free rows; a quiet meta line. |
| Hook style | Browse with a rail | Emoji tip card; mono stats card | Header (title in quotes, primary Repurpose); post grid; rail with an `ItemList` of figures and a tip `Callout`. |
| Integrations | Catalogue, Integrations `5:186` / `2024:2597` | Already the shared page; inherits the shell | Renders inside the new shell and palette with no code change. |

## What is not changed

Scoring and thresholds (2× outlier line, thin history), pulls, analysis, repurposing, sharing, favourites and collections, API routes, data loading and access (`outlierVisible`). Copy keeps its meaning; titles move to capitals per the skill.

## Fixtures

Development only (404 in production), synthetic data from `src/app/qa/outlier-fixture.ts` inside the real shell (`src/app/qa/outlier-frame.tsx`):

- `/qa/outlier/home` (`?state=empty`, `new`, `paused`)
- `/qa/outlier/feed` (`?state=empty`, `unpulled`, `under`)
- `/qa/outlier/trends` (`?state=empty`)
- `/qa/outlier/creators` (`?state=empty`), `/qa/outlier/creator` (`?id=cr2`, `cr4`, `?platform=IG`, `?state=paused`, `empty`)
- `/qa/outlier/favourites` (`?state=empty`)
- `/qa/outlier/progress` (`?state=paused`, `clear`, `empty`)
- `/qa/outlier/post` (`?id=p2` for 16:9, `?state=none`, `analysing`, `failed`, `novideo`)
- `/qa/outlier/repurpose` (`?state=public`, `nosource`)
- `/qa/outlier/tag` (`?state=single`, `empty`, `?tag=`)

## Status (2026-12-13)

All 11 screens, their loading, error and not-found states, and the Outlier dialogs and menus are rebuilt. Each screen is a props-only view with a thin `page.tsx` loader. Looked at in the browser at 1280 in dark and light and at 390; Signal Overview checked unchanged. `tsc`, `eslint`, `check:design` and the 225 unit tests pass.

New shared parts: `src/components/outlier/outlier-ui.tsx` and `post-card.tsx`. New size tokens (in `.ws`, documented in the skill's `tokens.md`): `--sg-type-section`, `--sg-type-score`, `--sg-radius-filter`, `--sg-radius-tile`. Removed: `src/components/app/media.tsx` (Outlier only).

## Open items

1. **Best 30D on the creator page** shows `creator.bestScore` (all platforms) while its note names the best post on the active platform, so the two can disagree for a creator on two platforms. This predates the rebuild; data was not changed. Decide whether to show `platformStats[].bestScore` for the active platform.
2. **`npm run check:design` does not scan `src/app/outlier`**; the rebuild was checked by hand (no colour literals, emoji or raw font sizes). Widen the script's scope to cover Outlier.
3. **Transcript hook mark** is a 2px accent hairline on the left of a raised row plus a visible "HOOK" overline. The skill prohibits coloured left borders as decoration; here it marks meaning and travels with a word. Confirm or replace.
4. **Post page** has a visually hidden `h1` ("Post by @handle: caption"), because the screen has no page header.
5. **Accent bars in light theme** (Trends, creator hook styles) are below 3:1 as marks; the value is always printed beside them.
6. **Parts built inside one screen that should move into the kit on next use:** selection bar (Feed), bar-row list (Trends, creator hook styles), stepper with a failed state (Progress), beat bar and transcript line (Post), matched-row comparison (Repurpose), icon button and menu (creator page), detail title block with avatar (creator page), stacked-table cell labels (Creators; probably belongs in the Signal `Table`).
7. **Creator page header** holds handles, cadence selects, the pull control and two actions in one band; it wraps cleanly but is dense. Revisit if more per-handle controls are added.
8. **Outlier menus** still use the shell's `appStyles` menu classes (already themed by `.shell[data-skin="signal"]`).
