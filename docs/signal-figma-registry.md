# Signal Figma registry

The approved Signal frames, mapped to the application routes and the dev fixtures that render them. This is the permanent index: when a frame is added, replaced or retired in Figma, change this file in the same commit as the code.

## Source

| | |
|---|---|
| File | **Signal Design File v2** (earlier named "Signal Design File (Copy)"), Figma file key `EoV0kvAbg4yKVxF58ad9e0` |
| URL | https://www.figma.com/design/EoV0kvAbg4yKVxF58ad9e0/Signal-Design-File-v2 |
| Dark page | "Signal - Dark Mode", node `0:1` |
| Light page | "Signal · Light mode", node `2024:2` |
| Supersedes | The earlier file `mFtNWiPtaZmsyctFe9MYSo` (cool graphite palette, accent `#f2dd55`, dark only). Its node ids are kept in `.claude/skills/signal-design/references/tokens.md` as history. |

Frame URL pattern: `https://www.figma.com/design/EoV0kvAbg4yKVxF58ad9e0/Signal-Design-File-v2?node-id=<id with : replaced by ->`, for example Overview (dark) `1:2352` is `?node-id=1-2352`.

The file's own variables (`--sds-*`, "Corner/Medium", "Size/Caption 2") are a generic library default, not Signal tokens (the one real pair is `status/good #269258` and `status/average #f5d448`). Every other value is read from the frames and recorded in `.claude/skills/signal-design/references/tokens.md`.

## How the two themes work

One set of semantic tokens, two value sets. `.ws.ws-signal` (dark, default) and `.ws.ws-signal[data-theme="light"]` in `src/app/globals.css` define the same names; a screen uses the names only. The theme is a cookie (`signal-theme`) read on the server and set by the header sun/moon control, so there is no flash. In fixtures, set the cookie (or click the control) and reload.

## Frames

Dark and light frames are drawn one-to-one: the same layout, the palette swapped. `Fixture` is the dev-only route under `src/app/qa/` (404 in production).

| Screen | Dark | Light | Route | Fixture |
|---|---|---|---|---|
| Overview | `1:2352` | `2024:3` | `/signal/dashboard` | `/qa/overview` |
| New analysis | `1:3223` | `2024:422` | `/signal/analyze` | `/qa/analyze` |
| Creative library | `1:3735` | `2024:682` | `/signal` | `/qa/library` |
| Library, mixed asset formats | `2018:2` | `2024:4597` | `/signal` (square, portrait, landscape, carousel assets) | `/qa/library` |
| Analysis overview | `2:3171` | `2024:1025` | `/signal/report/[id]` (Overview tab) | `/qa/report` |
| Analysis, Creative tab | `2:4047` | `2024:1475` | `/signal/report/[id]?tab=creative` | `/qa/report` |
| Analysis, Technical tab | `2:4923` | `2024:1850` | `/signal/report/[id]?tab=technical` | `/qa/report` |
| Analysis, Platform tab | `2:5799` | `2024:2229` | `/signal/report/[id]?tab=platform` | `/qa/report` |
| Analysis overview, 9:16 vertical video | `2018:321` | `2024:5071` | `/signal/report/[id]` | `/qa/report` |
| Analysis overview, 1:1 square image | `2018:476` | `2024:5560` | `/signal/report/[id]` | `/qa/report` |
| Analysis overview, 16:9 landscape video | `2018:631` | `2024:5929` | `/signal/report/[id]` | `/qa/report` |
| Analysis overview, 4:5 portrait image | `2018:786` | `2024:6296` | `/signal/report/[id]` | `/qa/report` |
| Analysis overview, carousel | `2018:941` | `2024:6684` | `/signal/report/[id]` (carousel assets) | `/qa/report?format=carousel` |
| Integrations | `5:186` | `2024:2597` | `/signal/integrations` | `/qa/integrations` |
| First-time setup 01, set up workspace | `5:585` | `2024:2889` | `/signal/welcome` (step 1) | `/qa/welcome` |
| First-time setup 02, choose platforms | `5:600` | `2024:3006` | `/signal/welcome` (step 2) | `/qa/welcome` |
| First-time setup 03, connect tools | `5:615` | `2024:3144` | `/signal/welcome` (step 3) | `/qa/welcome` |
| First-time setup 04, start first analysis | `5:630` | `2024:3296` | `/signal/welcome` (step 4) | `/qa/welcome` |
| Compare | `2010:2` | `2024:3400` | `/signal/compare` | `/qa/compare` |
| Compare, vertical vs landscape | `2018:158` | `2024:4856` | `/signal/compare` (assets of different formats) | `/qa/compare` |
| Original vs revision | `2010:364` | `2024:3763` | `/signal/compare` (revision relationship) | `/qa/compare` |
| All workspaces | `2010:520` | `2024:3999` | `/signal/overview` (portfolio) | `/qa/overview` (portfolio) |
| Client-facing shared report | `2010:676` | `2024:4254` | `/share/signal/[token]` | `/qa/share` |
| Brand profile | `2010:714` | `2024:4377` | `/signal/brand` | `/qa/brand` |
| Report PDF 01, executive summary | `9:2` | none (the PDF is a single light surface) | report PDF | `/qa/pdf` |
| Report PDF 02, creative findings | `9:47` | none | report PDF | `/qa/pdf` |
| Report PDF 03, technical and platform checks | `9:92` | none | report PDF | `/qa/pdf` |

Copy notes on the dark page (`5:2`, `5:5`, `5:8`: "Design review" for the Creative, Technical and Platform tabs) are design-review wording, not UI. They are not built.

## Screens the file does not draw

Settings, Team, Billing, Account, Insights, Benchmarks, Creative opportunities, dialogs, toasts, empty, error, loading and 404 states, and mobile layouts are built from the system (`.claude/skills/signal-design/`), not from a frame. They follow the nearest drawn frame and are listed with their open decisions in `references/discrepancies-and-open-decisions.md`.

## Rebuild status

Kept current as screens are rebuilt. "Verified" means looked at in the browser, dark and light, at 1280 and 390, next to the frame.

Dark theme first; light is checked after every dark screen matches. "Matched" means looked at in the browser at its frame's width, next to the frame, and corrected.

| Screen | Dark matched | Notes |
|---|---|---|
| Shell: sidebar, header, theme control, logo, dot grid | yes | |
| Overview | yes | |
| New analysis | yes | Placements checklist under the platform cards is ours (2.3.0; not drawn); platform option cards replaced by platform tiles over one platform's placements, at the owner's request (2026-12-14) |
| Creative library | yes | list view is ours (the file draws grid and folders only) |
| Analysis overview, Creative, Technical and Platform tabs | yes | Technical tab's placement preview (real frames per assessed placement) and Platform tab's "Across placements" card are ours (2.3.0) |
| Integrations | yes | Settings tab strip is ours |
| First-time setup, step 1 | yes | steps 2 to 4 share the same classes; not compared frame by frame |
| Compare, original vs revision, vertical vs landscape | yes (visual language) | previews sit on equal dark stages at their own ratio; scores take band colours; the revision view is titled "Original vs. revision". The "Visual comparison, no head-to-head score" mode for different placements is not built: the product withholds scores only for different scoring methods (see decisions) |
| All workspaces | yes | the frame draws four illustrative stat cards and a four-row table; the screen keeps its real executive summary, attention list, portfolio table and intelligence panels in the same language. Title is now "All workspaces" (was "Portfolio overview") |
| Brand profile | yes | the frame is a read-only summary; the screen keeps the editor, with the status card as the cream card. Title is "{client} brand profile" |
| Library, mixed formats | yes | cards show the asset at its own ratio on a dark stage, with a ratio pill and the format word; no forced crop. Replaces the full-bleed crop of the first library frame. The format filter row and the Carousel type are not built (see decisions) |
| Analysis overview, five format variants | yes (16:9 checked; 1:1, 4:5 and carousel follow the same rule) | the preview takes the asset's ratio; tall assets keep the 250 x 405 box |
| Client-facing shared report | partly | same cards, titles and colours as the report; dot grid added. The frame's layout (four category cards, two-column improvements, a publishing readiness table, a Download PDF button) is not built, see decisions |
| PDF | yes, unchanged | the PDF frames in the v2 file keep the earlier palette (masthead `#171a1e`, accent `#f2dd55`, cool greys), which is what the generator already uses; there is no dark or light variant of the PDF |

Light theme: every screen above has been compared against its light frame at the frame width (Overview, New analysis, Library, Analysis overview with all tabs, Integrations, setup step 1, Compare, All workspaces, Brand profile, shared report) and corrected. The header sun/moon switch works end to end: it sets `data-theme`, writes the cookie `signal-theme`, and a reload or another page comes back in the same theme (Playwright covers it). Also compared: setup steps 2 to 4 (dark against the frames, light by eye) and the 1:1 and 4:5 variants (fixture `?ratio=`). The carousel variant is built behind `NEXT_PUBLIC_CAROUSELS` (branch `carousel-assets`, not released): slide viewer, slide safe zone, slide checks, library card; see the discrepancies file for what differs from the frame. The PDF is one surface. The sign-in pages and the shared client page follow the visitor's system theme until they choose one.
