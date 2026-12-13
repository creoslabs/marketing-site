# Outlier screens: audit and rebuild against Signal Design File v2

Date: 2026-12-13. Sources: the approved Signal Design File v2 (Figma `EoV0kvAbg4yKVxF58ad9e0`, dark `0:1`, light `2024:2`) and the `signal-design` skill. The file draws **no Outlier frames**, so every Outlier screen is built from the closest approved Signal archetype (skill, `layout-and-patterns.md`) and logged as derived.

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

| Screen | Closest approved pattern | Findings | Rebuild |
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

`/qa/outlier?view=home|feed|trends|creators|creator|favourites|progress|post|repurpose|tag` renders every rebuilt screen on synthetic data in the real shell (404 in production).
