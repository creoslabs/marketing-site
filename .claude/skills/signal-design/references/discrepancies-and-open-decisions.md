# Discrepancies, gaps and open decisions

Audit date 2026-12-10; updated 2026-12-11 for Signal Design File v2 (dark and light pages, warm palette, capitals titles, cream feature card). Where an older row below quotes a cool-graphite value or the earlier file's frame ids, the v2 values in `tokens.md` and the registry replace it. The approved Figma file takes precedence; nothing below was changed in the live application while documenting it unless stated. Per-screen differences made on purpose while building the file's screens are in `docs/signal-figma-removals.md` (IDs OV, NA, LB, IN, OB, RP, PD, SM).

## A. Implementation differs from the approved file

| # | Where | File | Implementation | Status |
|---|---|---|---|---|
| A1 | Typeface, everywhere | Helvetica Now Display (Regular, Medium, Bold) | `"Helvetica Neue", Helvetica, Arial` (`--sg-font`) | Open: D1 |
| A2 | Overview greeting | v2: 34px, capitals, -0.035em (-1.19px), the name in the accent | Built as the shared page title (30px caps, -0.035em) with the name as `line2` | Size differs from the frame (30 against 34); left as the shared title |
| A3 | New analysis, objective | "Conversions" shown | Starts on "General best practices" (the scoring default) | Intentional |
| A4 | Workspace tile | "NL" for Northline Studio | Two initials of the name ("NS") | Intentional (initials cannot be derived) |
| A5 | Library | Score colour amber at 71; platforms Meta, TikTok, LinkedIn; folder button | Product bands (yellow at 71); real platforms; folder button inert | Intentional, logged LB |
| A6 | Menu | "Settings" and "Help & resources" | Settings opens organisation settings; Help opens an email to support | Intentional, logged SM |
| A7 | Header | Sun/moon control, bell unread dot | Control built (`ThemeToggle`, cookie `signal-theme`); the bell dot needs a notifications source | Control done; dot open |
| A8 | New analysis fields | Dropdown text 9px, option sub-labels 7px | Same on that screen; new fields use 12px (`Field`) | Open: D3 |
| A9 | Interaction states | Not drawn (default state only) | Hover, active, disabled, loading derived | Open: D7 |
| A10 | Mobile | Not drawn | Derived at 760px | Open: D4 |
| A11 | Page padding | Overview and library content ends 15px from the right; New analysis header 36px; report 8px | Opt-in via `data-appbar` | Matches file; do not "fix" |
| A12 | Shell search | `⌘ K` hint | Drawn; the command palette responds to it | Matches |

## B. Inconsistencies inside the file itself

Do not copy these into new work; they are kept on approved screens because the owner chose "Keep as file".

- (v2) Page-title tracking is now consistent at -0.035em in capitals; the Technical tab's "Placement preview" panel and a few frames keep old cool greys from the repaint (`#23272d`, `#282c32`, `#313338`, `#393c40`).
- Nav labels: 12/18 for Overview, New analysis, Library, Settings, Help; **13/22** for Compare and Insights (`13:7`, `13:13`).
- Button weight: "New analysis" (header) Bold; "Run analysis" Medium; both are primary buttons at 11px.
- About 40 near-identical greys for text and borders (see `tokens.md`, "File-internal drift").
- Text at 7 to 9px (platform sub-labels, callouts, usage note) with contrast 3.3 to 4.0:1.
- Input and dropdown borders at 1.4:1 against their fill (D10).
- The "Design review" frames (`5:2`, `5:5`, `5:8`) are designer notes, not screens.

## C. Signal screens with no approved design (legacy styling still live)

Rebuild each from the archetype named; do not restyle by copying their current CSS.

| Route | Today | Rebuild as | Needs |
|---|---|---|---|
| `/signal/team` (Settings) | **Rebuilt** 2026-12-10 on the Signal primitives (tabs, panels, tables); see `docs/signal-figma-removals.md` ST-1 to ST-7 | Settings and forms | none |
| `/signal/compare` | **Rebuilt** 2026-12-10, derived (CP-1 to CP-5); no entry from library or report | Comparison | Approval of the derived layout (D9); restore entry points (LB-8, RP-6) |
| `/signal/insights` | **Rebuilt** 2026-12-10 (IS-1 to IS-5); the bar chart is built locally | Summary and list with real data only | Chart tokens (D6) |
| `/signal/brand` | **Rebuilt** 2026-12-10 (BR-1 to BR-5); a tab of Settings | Settings and forms | none |
| `/signal/opportunities` | **Rebuilt** 2026-12-10 (map in a panel, filters as fields, classify panel on primitives); fixture `/qa/opportunities` | Summary and list | none |
| `/signal/overview` (all workspaces) | **Restyled** 2026-12-10 (AW-1 to AW-4); linked from Settings, Client workspaces | Summary and list | none |
| `/signal/benchmarks` | **Rebuilt** 2026-12-10 as `BenchmarksScreen` (fixture `/qa/benchmarks`). The route still redirects to the library (the owner hid it); Insights' header button therefore lands on the library | Summary and list | Owner: unhide the route or remove the Insights button |
| Dialogs: share, rename, delete, upgrade, revision upload | **Rebuilt** 2026-12-10: `Modal` draws `SignalDialog` in Signal (Outlier keeps the legacy one), with focus moved in, trapped and restored (D11). Share and rename use Signal fields and buttons. Delete is a confirm. The upgrade prompt is an inline `Callout`, and revision upload has no dialog (a file picker). Built while the owner was away: D7 layout awaits review | Dialog | Review of the dialog layout (D7) |
| Toasts, confirm | **Restyled** 2026-12-10 in Signal (panel look, a mark for success and error, `role` status/alert; confirm is a `SignalDialog`); Outlier keeps the legacy shapes | Dialog and toast patterns | Review (D7) |
| `/workspace/admin`, `/workspace/admin/analytics` | **Rebuilt** 2026-12-10 in the workspace palette (AD-1 to PA-4) | Settings and forms; Summary and list | Decision D15 |
| Route errors, `error.tsx`, `not-found.tsx`, `loading.tsx` | **Rebuilt** 2026-12-10 for Signal and `/workspace`: `SignalRouteError`, `SignalNotFound`, `SignalLoading` (six shapes). The root `error.tsx` and `not-found.tsx` are the marketing site's and stay; `global-error.tsx` wears Signal's values inline. A mistyped address on the Signal host still shows the marketing 404 | States table in `layout-and-patterns.md` | Decide whether the Signal host gets its own root 404 |

## C2. Public pages (no frame in the file)

Rebuilt 2026-12-10 on the Signal auth frame, from the first-time setup form column: `/login`, `/login/forgot`, `/reset-password`, `/invite/[token]` (sign-up, accept, wrong account, unavailable) and `/invite/customer/[token]`. Behaviour, routes, copy meaning and API calls are unchanged. What changed visually: graphite and yellow (was black with a black pill button), visible labels (was placeholder only), a one-sentence lede on the forgot page, 14px fields, a kicker "Invitation" on invitation screens, a checkbox in the accent colour. Views live in `src/components/auth/`; fixtures at `/qa/auth?view=login|forgot|forgot-sent|reset|reset-wait|invite|invite-accept|invite-wrong|invite-unavailable|customer|customer-unavailable`.

Not verified locally: the real `/invite/*` routes (they read the database), and `/reset-password` end to end (the dev environment's Supabase URL is a placeholder, so the page errors before and after this change). Still unstyled: the marketing site pages, legal pages, the global "Something went wrong" error page, and the shared report page (`/share/signal/[token]`).

## D. Shared primitives that differ from the file

Shared with Outlier and `/workspace`, so changed only after checking those products. `/workspace/team` still renders the original `team-panels.tsx` for the same reason. See `components.md` section 3 for replacements: `Chip`, `StatusBadge` (height and type), `Card`/`CardHead`, `StatsRow`, `Alert` (emoji), `Segmented` (paper pill), `EmptyState` large, `Tag`, `SettingsSection`/`SettingsRow`, `PageHeader.line2`.

## E. Missing component patterns

Not in the file and not in the shared set. Until designed, build the nearest approved pattern and log the use here.

Dropdown/kebab menu · date-range control · pagination or "Show more" button style · checkbox and radio · textarea · search field inside a page · file-list row with progress · avatar group · tooltip · breadcrumb (report has a built one: promote) · inline banner (info, warning) · section title (18/24) as a token role · large numerals and gauge as shared parts · chart set (line, bar, sparkline) · toast · dialog layout · tag (4px radius) as a component.

## F. Open decisions (owner)

| ID | Decision | Recommendation |
|---|---|---|
| D1 | Typeface: license and load Helvetica Now Display, or keep the Helvetica Neue stack | Keep the stack until the licence is confirmed; Helvetica Now Display metrics are close, so loading it later is a one-line change to `--sg-font` |
| D2 | Light mode: build it or not | **Resolved.** The Signal Design File (Copy) draws every screen in dark and light (page `2024:2`). Built as a second token set with a cookie-backed header control; see `docs/signal-figma-registry.md` |
| D3 | Smallest text allowed in new work | 12px reading text, 10px secondary, 8 to 9px only for overlines and key hints, never 7px; keeps the approved screens as drawn |
| D4 | Mobile and tablet: approve the derived rules (760px breakpoint, drawer, stacked tables) or draw frames | Approve; draw frames for Overview and report first |
| D5 | Consolidate the near-duplicate greys and borders on approved screens | Do it screen by screen with a pixel diff; expect differences of 1 to 3 levels per channel |
| D6 | Tokenise section title, large numeral and gauge roles | Yes, when a second screen needs them |
| D7 | Approve derived hover, active, disabled, loading states; design dialog and toast | Approve the states in `components.md`; draw a dialog frame |
| D8 | Settings archetype | Applied: `/signal/team` is rebuilt from it (owner request 2026-12-10) |
| D9 | Compare screen | Built as a derived layout at your request; approve it, or draw a frame to replace it |
| D10 | Field border contrast (1.4:1 in the file; WCAG 1.4.11 asks for 3:1 to identify a field) | Raise the new `Field` border to about `#6a7078` and a fill difference, and ask whether New analysis follows. The public sign-in and invitation fields now use the setup frame's border (`--sg-line-strong`, about 1.5:1), so this matters most there |
| D11 | `Modal` focus management (move focus in, trap, restore) | Engineering fix in `src/components/app/modal.tsx` after checking Outlier and `/workspace` |
| D12 | Migrate each approved screen's local panel/table/tab/chip CSS onto the Signal primitives | When each screen is next touched, with a zero-diff screenshot check |
| D14 | Public pages are shared by Outlier, `/workspace` and Signal users: sign-in shows Signal's v2 dark palette (`#0b0b0a` ground, `#ffd60a` accent, which is also the Creos brand yellow) | Keep one look for all products; confirm, or give Outlier and `/workspace` their own frame later |
| D15 | Workspace pages palette | Decided by the owner 2026-12-10: the workspace pages (home, Products, Team, Billing, Settings, Integrations, Admin, Product analytics) use Signal's look: graphite `#101112`, yellow `#f2dd55`, gradient panels and the Signal sidebar skin (`data-skin="signal"`). Outlier keeps the old shell until it is offered to customers. **Superseded for Outlier 2026-12-13:** the owner asked for Outlier to take Signal's styling, design principles and typography (not the Signal screens' layouts). Outlier now uses `.ws-signal` in both themes, the Signal sidebar and dialog skin, and its own parts in `src/components/outlier/`; see `docs/outlier-design-audit.md` |
| D13 | Menu placement of the pages the file's menu does not list | Applied: Integrations and Brand profile are Settings tabs; Benchmarks and Creative opportunities are buttons in Insights; All workspaces is a button in Settings, Client workspaces. Sidebar rows stay highlighted on those pages |

## Report, share page, export dialog and library list (owner-directed, not drawn in the file)

- **Add to action list** removed from the report findings (owner request). The `recStatus` it wrote is still read, so items already resolved or dismissed stay out of the lists.
- **Overview hero** gains a facts strip under the sub-scores: Fix first (`exec.highestImpact`), Working well (top three `exec.strengths`) and Assessed for (objective, placements, date, frames sampled; the provisional note when the score is provisional). Real data only; no frame draws it.
- **Client share page** is one scrolling page: the overview, then collapsible sections (Creative review, Technical checks, Platform notes). The link's view decides how many are open on load (executive: none, production: creative, comprehensive: all). Findings appear once, in the overview. No frame draws it.
- **Export PDF dialog** follows the New analysis settings panel (eyebrow, sentence, rule, option cards, callout). One report type (client, light), no theme toggle, no strategist notes; branding choices are enforced by plan (`options.allowed`), locked ones show as disabled with the plan named. The route still accepts `reportType`, `theme` and `notes`; the dialog just no longer sends them. This is the first dialog on the Signal primitives: it is a candidate for the D7 dialog frame.
- **Creative library list view**: a list toggle beside the grid toggle (the file draws grid and a folder button only; the folder button is kept, disabled). Rows are `Table` rows linking to the report.

## Dialogs, toasts, confirms, states (built 2026-12-10 while the owner was away)

- `SignalDialog` (`src/components/signal/dialog.tsx`): panel surface over `--sg-scrim`, 12px radius, heading, scrolling body, right-aligned actions (secondary first, one primary). The shared `Modal` renders it when `WsUIProvider`'s `skin` is `"signal"` (the default); Outlier's layout passes `skin="legacy"`.
- Focus (D11): `useDialogFocus` moves focus into the dialog (an `autoFocus` field keeps it), keeps Tab inside, and returns focus to the opener. The legacy `Modal` uses it too.
- Toast: one-line panel, a check or alert mark for success and error (info has none), `role="status"` or `"alert"`. No coloured left border.
- Dead code found: `video-report.tsx`, `static-report.tsx`, `report-parts.tsx`, `compare-button.tsx` and `report-header-menu` hosts are not imported by a live page; their old `Modal` content was not rebuilt. Worth deleting.
- Not restyled: the Google Sheets connect dialog in `src/components/integrations/integrations-view.tsx` (shared with Outlier): it wears the Signal dialog frame but keeps legacy inputs.

## Way back to Settings (owner request 2026-12-11)

- **Integrations** now carries the Settings tab strip under its heading block (the file's frame has none; added so the page is not a dead end). It is in `IntegrationsIntro`, so the fixture shows it too.
- **Portfolio overview** (All workspaces) has a `BackLink` to Settings, Client workspaces. `BackLink` is a new primitive in `signal-ui.tsx`.

## Theme rebuild from the Signal Design File (Copy) (in progress)

The Copy file replaces the earlier palette and adds a light theme and new frames. Built so far: both token sets, the cookie-backed header control, the shell (logo, workspace selector, current-page row, plan block), the Overview feature card, band-coloured scores (`src/app/signal/band-colour.ts`). Open items:

- **Screens not yet compared to their frames, in either theme:** New analysis, Creative library (and mixed formats), Report tabs and the five format variants, Integrations, First-time setup, Compare (three frames), All workspaces, Client-facing shared report, Brand profile, PDF. Their colour literals were mapped to tokens by a script (first pass); layout differences against the new frames are unchecked.
- **Dot grid** on the dark page (22px tile, file asset) is not built.
- **Overview heading:** the file draws "GOOD MORNING, ALEX" in capitals with the name in the accent; the app keeps its mixed-case greeting. Not changed without the owner's say.
- **Score bands to colours:** the file draws three (good `#269258`, average `#f5d448`, and a red mark); the app has four bands. Ready is good, Minor fixes is average, Revise and Bad are both the red mark. The words beside the colour carry the difference.
- **Hover steps are derived**, not drawn: `--sg-surface-hover` (dark `#242320`, light `#e6e3da`), `--sg-line-hover` (light), `--ws-accent-hover`.
- **Logo:** the file draws "Signal" in mixed case; the product keeps the capitals the owner chose from the public site.

### Dark rebuild, decisions taken (Signal Design File (Copy))

- **Page titles are capitals with tight tracking (-0.035em) and the last word in the accent** ("SCORE YOUR NEXT CREATIVE"). Done once: `.shell[data-skin="signal"] .h1` for the shared page header (`line2` is the accent word) and `AccentTitle` for screen headings. Section headings ("RECENT ANALYSES") are capitals too; panel headings stay sentence case.
- **The cream feature card** (`--sg-surface-feature`) carries the screen's main object in both themes: Overview latest analysis, workspace selector, drop zone, library cards, report score card, review panels, integration cards, setup preview, Compare creatives. Inside it the text, line and track tokens are re-pointed (`--ws-ink: var(--sg-ink-on-feature)` and so on), so inner rules need no change.
- **Action buttons and dropdowns are pills** (`--sg-radius-pill`); inputs stay 7px, panels 12px, filter tabs 6px.
- **Scores take their band's colour** (`band-colour.ts`): Ready green, Minor fixes and Revise yellow, Major revision red. The file draws three colours for four bands; the words carry the difference.
- **Status pills are one quiet pill with a dot** (good, average, poor), not a tinted word.
- **Not built from the frames:** the Technical tab's "Placement preview" panel colour, the "Next creative test" side card on the Creative tab (the app shows it only when the analysis has test ideas), "Add to action list" links (removed earlier at the owner's request).

- **Panel headings are capitals** (`PanelHead` title, the Brand sections, "Workspace performance" style headings), as the file draws them. Body titles inside a card stay sentence case.
- **All workspaces and Brand profile keep their real function.** The frames draw illustrative summaries (four workspaces, a read-only brand card); the screens have an executive summary, attention queue, portfolio table, intelligence panels and a full brand editor. Only the visual language was applied (cream stat cards, capitals headings, pills, accent title). Titles changed to the frame's: "All workspaces" and "{client} brand profile".

- **Mixed formats.** The file has two library frames that disagree: the first crops every preview to fill the card, the mixed-formats frame shows the asset at its own ratio ("Native-ratio previews, no forced crop"). Built the second, because mixed shapes are the real case. Owner's call: the mixed-formats frame also swaps the platform chips for a format row (All formats, 9:16, 1:1, 16:9, 4:5, Carousel) and drops the score bar from the card. Not built: a second filter row breaks the one-filter-row rule, and the card keeps its score. Carousel is not an asset format in the product (Format is video or static), so it is not drawn.
- **Analysis overview variants.** The frames differ only in the preview's ratio and the content (their copy is illustrative, "Sample · overall creative fit", "Demo" badge). Built the ratio behaviour; the sample copy and badges are not built because they label made-up numbers.

- **Compare: vertical vs landscape.** The frame is a "Visual comparison" for creatives made for different placements: scores, deltas and rankings are hidden, a qualitative review sits below. The product has no such mode; it withholds scores only when the two analyses used different scoring methods (the "can't be compared fairly yet" state). Built the frame's previews (equal dark stages, native ratio) only. **Decided 2026-12-14: keep the scores, with the note** (the owner declined a visual-only mode).
- **Compare: original vs revision.** The frame adds a criterion table (original, revision, change) and "What changed" and "Still to verify" panels with illustrative copy. The screen already shows the per-category scores of both and the real "what changed" summary; the table is not built as a separate block.

- **Client-facing shared report.** The page keeps the report's own overview (score card, findings, platform readiness) and its section details, themed like the report. The frame draws a different arrangement: four category cards (Best practice, Creative, Technical, Platform fit), the improvements in two columns, a publishing-readiness table, "Shared by" with a Download PDF button, and a Signal lockup in the bar. Not built: the four categories are not the product's categories (its category scores are Opening hook, Messaging and so on, and Platform fit is not a score), so drawing them would invent figures; there is no public PDF download. Owner's call: whether the client page should be restructured to the frame, and which real scores it would show. The page follows the viewer's theme cookie, so a client with no cookie sees dark; whether clients get light is also undecided.
- **PDF.** The Copy file did not repaint the PDF; its frames use the earlier palette, which the generator already matches. No change made.

### Light rebuild (2026-12-11)

- **Three creams in light.** The file's hero cards are `#ece9e0`, the workspace selector `#f2f0ea`, and repeated cards (library, integrations) **white**. In dark all three are `#f2f0ea`. Split into `--sg-surface-feature`, `--sg-surface-selector` and `--sg-surface-feature-card`.
- **Inset rows are `#e6e1d5` in both themes** (placement table, timeline rows, setup example), and setup rows `#ede9de`; built from `--sg-surface-feature-inset` and `-row`.
- **No glow on buttons** in either theme (`--ws-btn-glow: none`); three stylesheets still carried the old green glow and now read the token.
- **Trend line on Overview is green** (`--sg-status-good`) in both themes, as drawn; it was the accent.
- **Plan label is grey** (`--sg-ink-label`) in both themes, as drawn; it was the accent.
- **Report preview width** for non-tall assets is `min(342px x ratio, 100% - 366px)`: the frame's 608px for 16:9 on a wide screen, never squeezing the score card under 350px on a narrow one. The file draws only wide frames for the variants.
- **Public sign-in pages and the shared client page** follow the theme cookie only; there is no switch on them. Whether a client should be able to choose a theme is undecided.

### Refinement pass (2026-12-11)

- **Destructive and warning red** (`--ws-warn`, `--ws-warn-text`, `--ws-error`): dark uses the file's red `#d9897d` (status poor); light uses a derived `#a63f33` (6.2:1 on white, 5.3:1 on the raised surface) with matching tints. The file draws no destructive text in light. The shared orange (`#ff7a59`) stays for Outlier and `/workspace`.
- **Disabled primary button** is a quiet raised pill with muted text in both themes (derived; the file draws no disabled state). Before, it was 50% yellow, which read as a washed-out live button in light.
- **Library: platform and placement** are separate facts (`src/app/signal/platform-info.ts`). The data's `Platform` is really a placement, so a row shows the platform's logo tile and name, then the placement (Reels, Stories, Feed, In-feed, Shorts, Demand Gen, In-stream). Snapchat and Pinterest have a single placement and show "—". Cards say the same in their meta line, led by the logo tile. The logo is the Overview's brand tile (`PlatformTile`), not a licensed mark. "In-feed" for TikTok is the file's own wording.
- Benchmarks meters take band colour; the Overview greeting is 34px; the workspace menu header is two lines (overline, then the organisation name, ellipsised).

### Polish pass 2 (2026-12-12)

- **Public pages follow the system theme** until the visitor chooses one (`FollowSystemTheme`, a script as the first child of the `.ws-signal` root: sign-in screens and the shared client page). A saved `signal-theme` cookie wins. The signed-in app still defaults to dark: its switch is explicit. The sign-in header shows the lockup for the theme (dark or light version).
- **`--sg-status-average` is `#b98600` in light** (derived; the file's `#f5d448` is 1.5:1 on white). 3.2:1 as a mark on white, 2.7:1 on the cream card; it still reads as yellow. Dark keeps `#f5d448`. The word beside the mark still carries the state.
- **Hover steps in light are kept as derived** (`--sg-surface-hover` `#e6e3da`, `--sg-line-hover` `#bdb8aa`, `--ws-accent-hover` `#ffdf33`). They sit one rung from the file's surfaces on the same ladder as dark. If the owner wants them drawn, ask for hover states on the file's rows and buttons; nothing else depends on them.
- **Menus and the command palette** use the Signal look: panel surface, 12px radius, 36px rows at 12px, overline labels, an accent hairline on the active row. Scoped (`.shell[data-skin="signal"]` and `.ws.ws-signal .ws-cmdk-*`), so Outlier and `/workspace` keep theirs.
- **Setup steps 2 to 4** compared with their dark frames and corrected: the example score is green with an ink label, rows are the inset tint, and the Next button's text is the accent ink (it had been a muted grey since the first token pass, so "Continue" read faintly on the yellow). Then all three steps were compared with their light frames too, and corrected: the header bar is white in light (the surface the sidebar uses), the completed step bar is the file's olive in both themes (`--sg-step-done`), the selected platform card is the amber tint, the radio is a dark-gold disc with a ground-coloured check in light (yellow in dark), the Connect buttons are 8px on the card's own surface (not cream pills), and the "Your defaults" card is on the field surface. Still different, and not fixed: the two-line wrap of the long titles ("Choose your primary platform", "Connect the tools you use"), which the frames fit on one line. That is the typeface (the file's face is narrower than the Helvetica fallback), an open decision below.
- **Analysis variants.** The 1:1 and 4:5 hero follows the asset's ratio (fixture `?ratio=1x1|4x5|9x16`). Checked against the dark and light 1:1 and 4:5 frames at 1440: the preview height (340), the card beside it, the gap and the card surface match. The 4:5 frame draws its preview 287px wide, which is 0.84 of the height; a true 4:5 is 272px. We keep the true ratio. The carousel frame (slide viewer, slide thumbnails) is not built: the product has no carousel asset type. The "Sample" and "Demo" labels stay out.

### Responsive and states audit (2026-12-13)

Measured, not eyeballed: every `/qa` screen at 1280 and 390, dark and light, for horizontal overflow, target size, text contrast and clipped text.

- **No screen overflows horizontally** in any of the 4 combinations. The opportunities matrix scrolls inside its own container on a phone, by design.
- **Neutral tone in light.** `--ws-neutral` and `--ws-neutral-tint` were defined only for dark, so a "neutral" chip or the matrix's "insufficient data" cell kept a near-black fill in light, with grey text at 2.6:1. Derived for light: `#eeece5` fill (the raised surface) and `#6b695f` ink (4.9:1). The file draws no neutral state in light.
- **Text-style buttons** ("Remove", "Cancel", "Rename", "Edit", the brand swatch ×) were 11 to 22px in a dimension, below the 24px floor in the skill's accessibility rules. They are now at least 24px, and 44px under `pointer: coarse` for the shared link button inside the Signal shell. Pixel change: up to 6px of row height on a desktop row of link buttons, none elsewhere.
- **Appbar icon buttons** were squeezed to 23px wide in a phone's flex row; they keep their 36px width.
- **Still open, not changed:** the report's player time ("0:00 / 1:00") measures 1.6:1 in light, but it sits on the video frame, which the check cannot see through; the frame draws it that way. The 8px labels in the report are the file's own sizes.
- **Analyses that are not finished are listed nowhere.** The library, Overview and Compare read finished analyses only. Once a person leaves the Analyze screen, a run that is still going, or one that failed and is queued for an automatic re-run (migration 0035), has no row, count or message anywhere until it completes; the only trace is the "Analysis failed" notification, which is held back while a re-run is queued. The file draws no in-progress or failed row. Needs a designed pattern (an "Analysing" row state in the library, or a strip on Overview) and the owner's call on whether failed runs should show at all. Not built; no pattern invented.
- **Analyze screen.** Already one purpose and one focal point as drawn (a single drop area, settings beside it, one primary action), so the "simplify the initial screen" task is met by the approved frame. The one candidate for hiding until asked is the "Platform intelligence included" note under the objective; the frame draws it, so it stays unless the owner says otherwise.

## Analysis status (2026-12-13)

The review workflow (eight statuses, reviewers, approval for testing) is replaced by one decision: a creative is "In progress" until a person marks its analysis complete (`docs/signal-analysis-status.md`).

- **The report has a "Mark analysis complete" button the Figma file does not draw.** It sits in the action row beside Upload revision, Share report and Export PDF as a secondary pill (not the yellow primary, which stays on Export PDF), and the sub line adds "Analysis complete" once marked. Checked at 1280 and 390 in dark and light on `/qa/report` and `/qa/report?status=complete`. Needs the owner's confirmation or a drawn frame.
- **The live library shows no status.** Cards and rows are as drawn, so a person cannot see which creatives are complete there. The Overview tile links to `/signal?review=analysis_complete`, but the library does not read that parameter (it does not read `readiness` either). Adding a status mark or filter to an approved screen changes its pixels, so it is left for the owner to decide.

## Carousel upload (2026-12-13, branch `carousel-assets`, not released)

- **The "Analyse as one carousel" switch is not drawn in the New analysis frame.** Built from the closest patterns: the shared `Switch` plus a title and one supporting line, as a row at the top of the file queue (panel rows, hairline above, no new container). It shows only when two or more still images are queued and only when carousels are enabled; it is off until chosen. In carousel mode each row is a slide ("Slide 2 of 3") with up and down buttons, and the header counts slides. Checked at 1280 and 390, dark and light, on `/qa/analyze?carousels=on`. Needs the owner's confirmation or a drawn frame.
- **Reordering is by buttons, not drag.** It works from the keyboard and on a phone. Drag could be added as an extra.
- **Not built yet (phases 2 and 3):** the carousel analysis, and the report, library card and filter the file already draws (frames `2018:941`, `2024:6684`, `2018:2`, `2024:4597`). The sample scores in those frames are illustrative. The sub-scores they name (Sequence clarity, Slide content, Card consistency, Carousel fit) need definitions before anything is scored: see `docs/signal-carousels.md`.


## Carousel report, library and PDF (2026-12-13, branch `carousel-assets`, phase 3, not released)

- **Built from frames `2018:941` / `2024:6684` (report) and `2018:2` / `2024:4597` (library).** The slide viewer, the per-slide safe-zone card and the findings follow the frame; checked at 1280 and 390, dark and light, on `/qa/report?format=carousel` (and `/qa/library?carousel=1`).
- **The slide roles in the frame ("01 Intro", "02 Product", "03 Action") are not built.** Signal does not label a slide's role (nothing in the analysis records one), so the thumbnails say "01", "02", "03" and the viewer says "Slide 02 of 03". Do not invent roles.
- **The four sub-scores (Sequence clarity, Slide content, Card consistency, Carousel fit) are not drawn as four columns.** The report keeps its two real sub-scores (Best practice, Technical), as for every other creative; the carousel checks sit inside Best practice. Whether to show per-category scores for carousels is the owner's call. The frame's "Sample", "Demo" and "Illustrative scores" labels stay out.
- **The "Carousel" filter in the mixed-formats library frame is not built** (same one-filter-row rule as before, entry "Mixed formats"). A carousel appears under its placement (Meta Feed) and its card reads "Carousel · N slides". The older format filter inside `library-grid.tsx` is not used by the live library.
- **Slide checks card.** The frame has no card for what was judged about the selected slide (Message, Text legibility, Product framing). Built from the side-card pattern with the new slide verdict pill; needs the owner's confirmation or a drawn frame.
- **Findings that name no slide read "Full sequence"** (for example a recommendation about the safe zones, whose evidence names the closest slide in its text, not in a finding). A finding row that does name slides says "Slide 02" or "Slides 02, 03" and is outlined when its slide is on screen. Selecting a slide from a finding is not built.
- **Placement preview.** The frame's note reads "Illustrative only". Ours says what it is: the placement's own guideline margins over the slide, and the measured distance of the nearest content to each edge (or "not measured").
- **Shared page and PDF.** The shared client page reuses the report, so it shows the viewer (read-only). The PDF's cover is the first slide uncropped, and page 2 carries a strip of every slide in order with the number of things to fix on each. The shared page and the PDF were checked in code and unit tests, not yet in the browser against real carousel data.
- **Compare** offers only another carousel (its checks overlap with nothing else). **Round export** ranks carousels in their own group. **Delete** removes every slide file, not only the first (it removed only the first until this phase).

## App switcher menu (2026-12-13)

- **Restructured at the owner's request, in the shared shell** (`ProductMenuItems` in `src/components/app/AppHeader.tsx`, used by the sidebar and header switchers, so it serves Signal, Outlier and the workspace alike): **Workspace home**, a hairline, an **Apps** overline title, then **Signal** and **Outlier**. The app you are in has a raised background, bold text and an accent dot; the others are full-ink (they were dimmed, which made every row look inactive). An app that is not available yet stays dimmed with "Coming soon". The old label "Creos Labs apps" and the entry "Creos Labs home" are gone. Not in the Figma file (it draws no switcher menu); built from the existing menu-item pattern. Checked dark and light on the Signal and Outlier shells; the workspace shell by test.

## Outlier: Add creator dialog (2026-12-13)

- **Rebuilt on the New analysis screen** (`src/app/outlier/add-creator.module.css`, in `creator-actions.tsx`): the left pane is the cream feature zone where a profile is added (handle or pasted link, black "Add" pill) with the list of what was added beneath it as rows with a remove button (the upload queue); the right pane is "Tracking settings" built like Analysis settings: creator name, **Platform as three option cards** (logo, name, what can be pasted, radio dot, tinted selected state; TikTok and YouTube use the marks Signal's cards use, Instagram its single-colour glyph), **Posts to pull as the pill select with the chevron**, the tinted note with the sparkle and a bold line, and one flat yellow primary "Add and pull now →" over a secondary "Add without pulling". It was two always-visible handle rows with dropdowns, a number box and two same-weight buttons.
- A pasted profile link names its platform and the platform card follows it as it is typed; a handle typed but not yet added is added on submit; a repeat is refused in words.
- **Changed from the old dialog:** posts to pull is 20, 30, 50 or 100 (it was any number from 5 to 100); the note says the same rule (latest 20 posts, under 12 is thin history) in plainer words. New work uses the type roles (12px names, 10px notes), a step larger than the 9px and 7px the file draws for the same cards. Not drawn in the Figma file (no Outlier dialogs). Needs the owner's confirmation of the four pull sizes.

## Outlier: post cards, thumbnails and the post page (2026-12-13)

- **One card for every list** (`PostCard`, used by Feed, Home, a creator's posts, tags and Favourites): the creator's handle at the top left and the platform's own mark (single colour, `/brand/platforms/*.svg`, the name kept as the accessible label) at the top right; a **9:16 thumbnail with rounded corners (12px) that fills its stage** (it was a landscape box with black bars); chips on the thumbnail (the transcript state at the left, "New", the duration or "Thin history" at the right); the caption (two lines); the score and the views set large (the 20px and 16px roles); then date, engagement and the "Outlier" pill. The Home top outlier and the post page use the same 9:16 rounded thumbnail.
- **Post page score card**: the score with the platform mark and rank in one pill, then three large figures (Views, Median, Engagement), a hairline, and Likes, Comments, Shares, Saves and Followers in one even row. It was eight same-size tiles that wrapped unevenly.
- **Transcript labels** (`src/lib/outlier/auto-analysis.ts`): "Transcribed", "Transcribing…", "Transcript due" (eligible and not yet done), "Transcript failed". Posts under the bar get no label (most posts), YouTube Shorts none (they cannot be transcribed). The rule the label reads is the rule the pull uses (one constant). Not in Figma. Cards are taller than before (9:16): the grid's minimum card width is 214px.

## Placement-specific analysis (2026-12-13, branch `placement-analysis`, methodology 2.3.0)

- **New analysis: a Placements checklist under the platform cards** (`PlacementSelector`, `src/components/signal/placement-selector.tsx`). Not drawn in the file (frames `1:3223` / `2024:*` show only the three platform cards and the objective select). Built from the platform option card (control fill, 1px control line, 7px radius, tinted and accent-bordered when ticked), one row per placement with a native checkbox, grouped under overlines (Meta: Feeds, Stories, Reels), and the status pill (Recommended green dot, May need adapting amber dot, Not supported neutral, always a word). The reason shows once a placement that may need adapting is ticked, or when it cannot be chosen; screen readers get it always. Approved by the owner as built (2026-12-14); no frame is to be drawn first. Checked at 1280 and 390, dark and light, on `/qa/analyze`.
- **Platform card notes changed from the file's text**: TikTok "In-feed, Spark Ads" is now "For You feed" (Spark Ads is an ad format, not a placement); YouTube "Feed, Video ads" is now "In-Stream, In-Feed, Shorts"; Meta "Feed, Stories, Reels" is "Feeds, Stories, Reels". The "Platform intelligence" note no longer names one platform's specifications. Correctness over the file's sample copy. **Decided 2026-12-14: keep the new wording**; the frames still show the old text until the file is updated.
- **Report Technical tab: the "Illustrative overlay, not a template" phone is replaced** by `PlacementPreview` (`src/components/signal/placement-preview.tsx`): a pill select of the assessed placements (and only those), the placement's own frame on a dark stage with the creative drawn whole at its own shape (never cropped or stretched; bars where shapes differ), the placement's top and bottom margins shaded and the safe area dashed (same language as the carousel slide card), and two facts: the creative's shape and the placement frame's shape and treatment. The old preview used `object-fit: cover`, which cropped the creative. The card now grows with its content (`.overlayCardFlow`, min 405px) instead of the drawn fixed 405px. The PDF's page 3 diagram does the same for the first placement. Approved by the owner as built (2026-12-14), with the hero's average note and the "Across placements" card. From 2.4.0 the side margins of Meta's Stories and Reels (6%) are shaded too, between the top and bottom bands.
- **Shaded bands over letterbox bars are hard to see in dark** (the bars and the shading are both scrim). Acceptable for now: what matters is that the picture is clear of them. A distinct "covered by the interface" token (both themes) would make the bands readable over any ground. **Decided 2026-12-14: leave as is.**
- **Report hero says how the score was made** when it is an average ("Average of 3 placements: …") and the sub-score notes read "Average of 3 placements". "Assessed for" lists the placements by name, and an analysis made before 2.3.0 says its placements came with the platform. New text in the file's caption role; not drawn.
- **Platform tab: an "Across placements" side card** (shared by all, and what differs per placement with each placement's word). Built from the existing side note card; not drawn. "Before publishing" now names the assessed placements instead of the sample "Reels controls … TikTok crop" copy.
- **Recommendation rows name the placements they matter for**: one name, "A and B", or "3 placements" (was the first placement only).
- **Header chip** names the first placement and "+N" for the rest.
- **Gaps not built (logged, not invented):** Meta's 6% side margins were not measured under 2.3.0; **from 2.4.0 they are** (owner's decision, 2026-12-14; `docs/signal-methodology-2.4.md`). TikTok and Google publish safe zones only as images or downloadable templates, so their margins stay Signal's guidelines, labelled as such; no official page says how Stories, Reels, TikTok or Meta's feeds show a creative of another shape, so the preview says "not published" and the safe zone stays in the creative's frame; TikTok publishes no In-Feed image spec, so still images are "Not supported" on TikTok (**kept by the owner, 2026-12-14**); Meta's Ads Guide and help centre disagree on the ratios Stories accept, so that check reads "Unable to verify".
- **Library card and row name the placement count** when there are several (built 2026-12-14 at the owner's request): the card's meta line reads "YouTube · 2 placements · 16:9", the row's Platform column names every platform assessed ("TikTok, Meta") and its Placement column "2 placements", with the names in a hover title (the report lists them by name, so the title is not the only place they live). The logo tile is the first placement's platform. Compare explains when both scores are averages; it compares the first placement's checks.
- **Equal weighting of placements in the overall score** is an assumption (Signal is not told the spend split). **Decided 2026-12-14: keep the plain average.**

- **Meta as three placements (2026-12-14, methodology 2.5.0, at the owner's request):** New analysis lists Feed, Stories and Reels under Meta, one row each with no group overlines (the Feeds / Stories / Reels overlines went with the per-app rows), each covering Facebook and Instagram. The Meta card's note reads "Feed, Stories, Reels". Reports name them Meta Feed, Meta Stories and Meta Reels; analyses made with the six per-app placements keep their names. Requirements take the stricter app (`docs/signal-methodology-2.5.md`).
- **Library placement label lists the names** (2026-12-14, building on the count label above): "Meta · Stories, Reels · 9:16", "YouTube · In-stream, In-feed"; a count ("4 placements") only when the names would run past 26 characters (older per-app analyses). Full names stay in the hover title.

- **Carousels are assessed for Meta's Feed only** (checked 2026-12-14). Meta's Ads Guide lists carousel specs for Stories and Reels on both apps too, shown differently (one to three cards at a time, images only, product tiles), with pages that contradict themselves; sources in `docs/signal-placements.md`, "Carousels". The New analysis reason now says "Signal assesses carousels for Meta's Feed only." instead of claiming the placement cannot run one. **Owner's call:** whether to build carousel assessment for Stories and Reels (new scoring work, a methodology version).

## Analysis overview: the score card re-laid out (2026-12-13)

- **Re-laid out at the owner's request** (a change to the approved Analysis overview card, `.ov*` in `figma-report.module.css`): the arc with "/ 100" beneath it on the left and the words on the right (overline, band title at 26px, one summary line, the percentile line), then three hairline-separated bands: the two scores side by side (Best practice, Technical: name, value, bar, caption), "Fix first" beside "Working well" (a check mark list), and one meta line (objective, placements, frames sampled, date). Reading sizes are 12 to 16px (the file's card used 7 to 11px).
- **Words:** the summary line is built from the same counts as the rest of the report ("12 findings to address. No confirmed technical issues.", plus "N could not be verified" when it applies), not from the model's paragraph, which could carry numbers of its own. The performance benchmark bar and "Top N%" are replaced by "20th percentile within this workspace" (the same number, said once); it still appears only where benchmarking is available. "Assessed for" moved to the meta line; the provisional-score note sits under it.
- The shared client page uses the same card. Checked dark and light at 1280 and at 390 (it stacks under 560px).

## Billing: online payment states (2026-12-14)

- **Built from the system, no frame** (Settings and forms). With Stripe on, the Signal panel keeps its figures and usage bar and adds: at most one state notice (`Callout`: past due in amber; cancelling; ended) plus a return-from-Checkout notice; a "Choose a plan" group (overline role, `.subTitle`) of the three paid plans as an `ItemList`, each with a **secondary** Subscribe pill, so the screen still has no competing primary; "Manage subscription" (secondary) in the panel head once subscribed. Invoices use `Table` with a status `Pill` and a link per row, as `validation.md` describes.
- **Members and viewers** see the plan and its status only; the card, billing details and invoices (hosted invoice pages carry the billing address) are shown to owners.
- **Admin accounts row: billing line** (2026-12-14, no frame; Admin is operator-only). Above the overrides disclosure in each row: a `Switch` ("Can pay online") with a visible label, at most one status `Pill` for the Stripe subscription (Paying, Paying ends <date>, Past due, Lapsed, Checkout unfinished), and one caption line saying what the switch means. The plan select is disabled while the account pays through Stripe. Built from the Outlier pause row pattern; no new tokens.
- **Open:** the plan list repeats the per-plan summary line that the "All Signal plans" disclosure uses (the disclosure is hidden while the list shows, so no fact appears twice). Whether a featured plan should be the one primary button is the owner's call; left all-secondary.
- Fixture: `/qa/billing?state=choose|subscribed|success|cancelling|pastdue|lapsed|member` (online) beside the existing `ready|customer|none|custom` (offline, unchanged). Checked dark and light at 1280 and 375.

## New analysis: platform tiles over one platform's placements (2026-12-14)

- **Placements may come from several platforms in one analysis** (the owner's decision, 2026-12-14: the analyse route's one-platform rule is lifted; scoring is unchanged, see `docs/signal-methodology-2.3.md` rule 7).
- **Layout is the owner's** (a mock sent 2026-12-14): the frame's "Primary platform" option cards (`1:3223`) are replaced by a row of icon-only platform tiles; choosing a tile shows that platform's placements; a tile turns yellow while any of its placements is chosen. Built from the closest patterns: the tiles take the option card's fill, line, radius and selected tint, and behave as `Tabs` (arrow keys, 2px accent underline on the one being looked at). Because colour may not carry meaning alone, a chosen tile also shows a count and says it in its accessible name. The label reads "Platforms" (no primary any more), and the list is headed "Meta placements" so the platform being looked at is named in words.
- **Unsupported placements get no row.** Before, each showed a disabled "Not supported" row with the same reason repeated under it. Now the reason is one caption line ("Signal assesses carousels for Meta's Feed only.", "TikTok runs video only.").
- **Hidden choices are named.** With one platform visible at a time, the line under the list names every chosen placement on every platform ("Chosen: Meta Stories and Reels; TikTok For You feed (In-Feed)."), and adds "Each placement is scored on its own; the overall score is their average." when there are several.
- Suggestions are made on the platforms the person chose placements on last time (remembered per workspace in this browser; Meta at first), and the screen opens on the first platform something is suggested for.
- TikTok's mark is drawn inline so its white stroke takes the ink colour (the file's SVG is white-only and disappears on light tiles); its red and cyan are marked `sg-literal`.
- **Open:** the count badge (9px bold) is fine print by the type floor; the owner may prefer the tint alone with the count only in the name.
- Fixture: `/qa/analyze?files=vertical|landscape|stills|carousel&platforms=meta,tiktok,youtube` (`platforms` = where suggestions are made). Checked dark and light at 1280 and 390.

## Report: methodology 3.0.0 results in the existing overview (2026-12-14)

- **No new screen or panel** (the brief: preserve the report structure). A 3.0.0 analysis reuses the Analysis overview card: the overline reads "Creative readiness"; the two score tiles become **Platform suitability** and **Creative strategy** (same tile, bar and band colour); "Fix first" names the first finding and its caption counts findings by class (mandatory publishing issues, strategic improvements, execution refinements). 2.x analyses render exactly as before (checked on `/qa/report`).
- **Placement readiness card** adds each placement's own readiness and its technical gate in words ("Readiness 79 · not technically ready: 1 requirement not met"), so a placement is never hidden in the average.
- **Finding rows** show the class as the row's "where" label, and when opened add the edit and up to three evidence lines (11px, `--sg-ink-muted`).
- **Attention timeline card** adds the evidence timeline under the strip: when the hook, product, brand, message, value proposition, offer and CTA first appear, each with how it was established ("heard in the transcript" / "first seen in a sampled frame" / "not observed"). New work, so 10px rather than the card's drawn 7 to 8px (`.v3Timeline*`).
- **Open (owner's call):** the Creative, Technical and Platform tabs still group 3.0.0 categories under the 2.x display groups (Hook, Message, Platform fit...) via `v3/view.ts` DISPLAY_GROUP. A component-led breakdown (Platform suitability / Creative strategy / Technical compliance, with the rubric level and evidence per category) would need a layout decision for those tabs. Not built, so as not to invent one.
- Fixture: `/qa/report?method=3` (Meta Reels + TikTok) and `&placements=feed` (adds Meta Feed, which the 9:16 fixture fails technically). Synthetic evidence through the real 3.0.0 scorer. Checked dark and light at 1280 and 375.

## Report: creative labels on the Overview (2026-12-15, owner request)

- **Not drawn in the file.** The labels the library and the opportunity map group by (visual format, messaging angle, hook tactic and the rest) appear as a fourth card in the Overview's side column, below Platform readiness and the Attention timeline (or the slide cards). It uses the slide-checks card's language: panel surface, 8px overline, then one row per labelled dimension (label in `--sg-ink-label`, value in caption-strong ink, hairlines between). New work, so 10px type and up (`.labels*` in `figma-report.module.css`). The score card and header are untouched.
- Only labelled dimensions get a row; the count says "N of 8 labelled" (the taxonomy has eight dimensions). A label the team set says "Set by your team"; the closing line says the rest are Signal's inference from the frames. Not classified: "Not classified yet."
- **Editing (owner request: choose from a fixed list).** Members and above get an "Edit labels" link button under the rows ("Add labels" when there are none, with a link to classify from saved frames). It opens a `Modal` with one `Field` + `SelectInput` per dimension (two columns, one under 560px). Each list is "Not known" plus the taxonomy's own values, never free text; where the team has overridden a label, a first option, "Signal's inference (X)", returns it. The hint under each field says where the current value came from (Signal's inference with its confidence and evidence, or set by the team and what Signal inferred). Save is disabled until something changes and counts the changes; it sends one request per changed label to the existing `PATCH /api/signal/assets/[id]` classification action, which validates the value against the taxonomy. A failure is shown in the dialog with how many were saved. Logic in `src/lib/signal/label-edits.ts` (tested).
- **Open (owner's call):** the card is left off the client-facing shared page, as an internal working label. The owner may want it there.
- The Review tab (`report-review.tsx`) that used to hold label editing is only used by the legacy `video-report.tsx` / `static-report.tsx`, which no route renders. The opportunities copy that sent people there now points to the report's Creative labels.
- Fixture: `/qa/report` (five labels, one set by the team, one marked not known), `?labels=none` (not classified), `?labels=off` (no card). Saving fails there (no session) and shows the error. Checked card and dialog dark and light at 1280 and 375; the shared fixture shows no card.

## Creative opportunities: gaps first, a quiet map (2026-12-15, owner request)

- **Not drawn in the file.** The screen now leads with its answer: an "Ideas to test / Not tried yet" panel (shared `ItemList`) listing up to five angle-and-format pairs that are each in use but never made together, then a quiet "Angles not used at all" row, then "N more combinations are marked Not tried in the map". The caveat (a hypothesis, not a prediction) is said once, in the panel's sub, instead of in every line. The old "Hypotheses to test" panel at the bottom is gone.
- **Gap order** (presentation only, nothing scored): pairs whose angle and format are most used on their own come first, then the grid's order. Each row shows why: "Angle in 5 · format in 6". `opportunityMap` now returns `gaps`, `unusedAngles` and `frequentAt` instead of prose `hypotheses`; the counting and the frequent rule are unchanged (tested in `src/lib/signal/opportunity.test.ts`).
- **The map is a heat map** (owner request, same day). Each cell with creatives takes one of five steps, `--sg-heat-1` (fewest) to `--sg-heat-5` (most), scaled to the map's largest count; the number is always printed, so the shade never carries the count alone. Dark runs from the panel to the accent yellow (count text flips to `--sg-heat-ink-high` from step 3, AA on every step); light runs pale yellow to deep gold `#c99a00` so the top steps read on white. A never-made pair still says "Not tried" with a dashed `--sg-line-soft` edge; below the minimum, an empty cell is a plain muted "0". The key is a five-swatch scale from "1 creative" to the largest count, plus "Not tried".
- **Deviation from the accent rule:** the heat runs through the accent, so the selected cell takes a 2px `--ws-ink` edge instead of the accent. The owner asked for the heat-map look; this is the one Signal screen where yellow means "more", not "selected".
- **Equal format columns** (`table-layout: fixed`, angle column 200px, 132px under 760px; the table scrolls inside the panel on phones). Row and column totals now say "N creatives".
- **Copy:** the media filter is "Media type" (Video and static / Video / Static), so "format" means only the visual format; "Assessed" is "Analysed"; the map's title is "What has been made". The selected-cell list shows each score as a status pill with its band ("74 · Minor fixes").
- **Open (owner's call):** whether the "Not tried yet" panel should be the cream feature card (it is the screen's focal point, but no frame draws this screen, so it stays a plain panel).
- Fixture: `/qa/opportunities` (a skewed mix with frequent cells and gaps), `?state=sparse`, `?state=empty`. Checked dark and light at 1280 and 390.

## Creative library: Delete on a creative (2026-12-15, owner request)

- **Not drawn in the file.** The library frames (`1:3735`, mixed `2018:2`) draw no actions on a creative. Delete now sits behind a small "more" button (24px mark, 36px target, 44px under 760px): on a grid card at the right of the head row (the head row keeps 37px on its right so the format word is never under it), and in the list as a last 36px column (top right of a stacked row on phones). It opens the shared Signal menu with one item, Delete, in `--ws-error`, which asks first with the shared confirm (names the creative, says it is removed everywhere in Signal with its share links, and cannot be undone). Closest patterns: the old library card menu and Settings' red Delete.
- The button is shown only where the delete route would accept it: an admin on every creative, a member on the ones they uploaded, a viewer on none. The page decides from the role and the creative's uploader (`Asset.uploadedBy`, now read with the library); the route checks again.
- **Layout change in the list when actions are shown:** a row can no longer be one link (a button cannot sit inside a link), so the name is the link, stretched over the row; clicking anywhere on the row still opens the report. A viewer's list is unchanged.
- **Open (owner's call):** whether the menu should also hold Rename (the dialog exists) or Archive, and whether Delete belongs on the report page too.
- Fixture: `/qa/library?delete=admin|member` (none without it). Checked grid and list, dark and light, at 1280 and 390; spec in `e2e/signal-fixtures.spec.ts`.

## Creative library: thumbnails in the creative's own shape (2026-12-15, owner request)

- **Deviation from the library frames (owner request, "like Outlier's post cards, keeping the original size"):** the grid card's preview is no longer the drawn 190px dark stage. It is the card's full width at the creative's measured ratio (`aspectOf`, the same ratio the card's "9:16" pill names), radius 9, so a 9:16 card is tall (282 by 501 at 1280), a 1:1 square, a 16:9 short; the card is as tall as its creative and the grid aligns cards to the top of their row (`align-items: start`), so a row of mixed shapes leaves space under the shorter ones. Before, the stored preview image was fitted (`contain`) into the fixed stage, so a frame stored at another shape showed that shape.
- **Columns (owner request, same day):** the grid fits as many cards as the width allows at 180px or more (`repeat(auto-fill, minmax(180px, 1fr))`, as Outlier's feed): 4 at a 1280 window, 5 at 1440, 7 at 1920, one on a phone. The drawn three columns and the 1000px two-column rule are gone.
- **Open (owner's call):** a masonry layout (CSS columns) would close the gaps in mixed rows but reads top to bottom per column instead of newest first across the row. In the list the thumbnail is 44px high and as wide as its ratio (25px for 9:16, 44 for 1:1, 78 for 16:9) in a 79px slot, left-aligned, instead of every creative cropped to 72 by 44.
- The image fills its box (`cover`): uncropped when the stored preview has the creative's shape, trimmed at the edges (never stretched) when it does not.
- Fixture: `/qa/library?carousel=1`, grid and list, dark and light, 1280 and 390.

## Reliability and refinement pass (2026-12-15, owner brief "comprehensive product refinement")

- **Type floor raised (supersedes D3 for Signal).** The owner asked for body 14-16, labels 13-14, metadata 12 minimum. Signal's type tokens are now overridden in the theme-independent `.ws.ws-signal` block (body 14/21, label and control 13/18, caption 12/17, micro and overline 11/15, eyebrow 10/14); Outlier and `/workspace` keep the shared scale. Literal 7-11.5px sizes in Signal's own CSS modules were raised to 12px (11px for overline-style text). The approved screens' Figma-exact type values are therefore no longer exact. Two new tokens: `--sg-type-score-xl` (52px, the report's readiness numeral) and `--sg-type-score-compare` (44px). Derived values, logged here.
- **Report readiness card:** numeral 52px (was 32), ring 156px; the verdict drops to 18px so the number leads. "How this score is calculated" is a quiet underlined disclosure under the two sub-scores (not a card), written from `lib/signal/score-model.ts`.
- **Sampled-frame viewer (new component, `src/components/signal/frame-viewer.tsx`).** Replaces the report hero's still with a play button (which did not play). Same anatomy and styles as the carousel slide viewer: kicker "Sampled frame · 0:12", the frame at the video's own shape on the dark stage, previous/next, Home/End and arrow keys, a scrolling strip of every sampled frame with its real time, optional placement margins (pill toggles), a "0:53 was not sampled, nearest 0:52" notice, and a footnote saying it is evidence, not playback. Recommendation timestamps, the attention-timeline thumbnails and the first-appearance moments open it. Landscape videos get a wider viewer (as the old preview did). The dashboard's latest-analysis still lost its play icon for the same reason.
- **Recommendation rows** (report and shared page): the meta line now reads the tier (Technical blocker, Material weakness, Placement improvement, Refinement, Optional) instead of "High impact"; opened, labelled fields (Evidence, Recommended edit, Timestamps as pills, Affected placements, Scoring check or "Optional refinement...", What the analysis recorded, Note). The Overview shows three and a "Show N more" pill.
- **Report tabs given one purpose each:** Creative shows category scores (same scope as the headline) with their evidence, the transcript and experiments, and no longer repeats the Overview's list; Technical adds "File as measured" and "Requirements by placement" panels (status pill per requirement, source link and checked date); Platform's table shows each placement's readiness, its placement-specific weakness and strength, and only placement-specific edits.
- **Mobile report order (D4 extended):** under 760px the title row dissolves (`display: contents`) so the actions move to the end of the page; the score card comes before the frame viewer; inside the card "Fix first / Working well" comes before the sub-scores. Measured at 390×844: score at 325px (was ~919), first recommendation at 573px (was ~1,364).
- **Compare below the previews:** one aligned table (Assessment, Creative 1, Creative 2), each row with its scope ("Average of 3 placements", "Whole creative") and a value plus a word pill; "By placement" disclosure; Material differences / Shared strengths / Shared weaknesses at category level; check-level differences in a disclosure. No arrows: every value names its creative. The score numeral on the cream card is ink (yellow on cream measured 1.28:1), with the band colour on a bar under it.
- **Library toolbar:** sort (pill select) and one "Filters" pill that opens a small panel of native selects (readiness, weakness, objective, placement, format, creative type, classification); active filters show as removable chips with "Clear all" and a result count. The non-functional folder button is removed. The card menu now holds Open report, Compare with…, Rename (members) and Delete (as before).
- **New analysis:** the stepper no longer implies a sequence: its markers light for what is in place (Creative, Placements, Analyse). Run analysis with nothing added shows an alert under it and outlines the drop zone instead of silently opening the picker. The "Platform intelligence" note now describes the score accurately ("How it is scored").
- **Insights:** a "Worth acting on" panel (observed fact, why it matters, a fix or a hypothesis to test, its basis and a link) leads the page.
- **Opportunities:** a never-made cell now shows a short test brief (concept, hook, structure, the one variable, starting creatives, evidence needed).
- **Open (owner's call):** none of these screens has a Figma frame for the new parts; each uses the closest approved pattern named above. The export modal does not yet show a branding preview.

## Second sprint (2026-12-15): completeness, PDF, compare

- **Analysis incomplete (new state, report Overview).** Takes the readiness card's place: capitals heading "Analysis incomplete", one
  sentence, a black pill "Retry analysis" (the feature-card action), and two columns: Assessed (checks) and Not available. No number,
  gauge, verdict, percentile or green state. Export PDF and Share report are disabled with a title saying why. Library cards show
  "No score" and "Analysis incomplete" in place of the number and band; dashboard rows show "—" and an "Incomplete" chip.
- **Limited assessment note.** Ink on the card's chip tint with a dark "!" mark (amber text on cream failed contrast).
- **Optional refinements** are listed after the corrections under an overline "Optional refinements · not tied to a scored weakness".
- **Compare:** headline "These creatives are similarly rated." when both scores are in the same readiness band (the product's own bands,
  no new threshold), the exact difference and any trade-off in the line under it. Select option lists use the cream card's surface and
  ink (17:1; they were 1.14:1 in dark).
- **PDF:** fixed one-sheet pages (841.5px × 1.3333) with a pagination pass that moves overflow to "(continued)" pages, drops blocks that
  repeat on-screen content rather than giving them a page, and numbers footers from the real count. Badges are tiers (no "HIGH
  IMPACT" on optional items); static creatives get spatial wording and no timeline; the safe-zone diagram uses the evidence frame.
- **Readiness panel** no longer stretches to the frame viewer's height (`align-items: flex-start`).
- **Open (owner's call):** whether a "Partial technical assessment" PDF should be offered for incomplete analyses (currently export is
  disabled with an explanation).

## Third pass (2026-12-15): eligibility everywhere, wording

- **"Review complete"** replaces "Analysis complete" for the person's status (labels, buttons, dashboard tile, portfolio). The stored
  value is unchanged. Reason: "Analysis complete" beside "Analysis incomplete" read as a contradiction, and the same words name the AI
  run finishing.
- **Platform tab, incomplete analysis:** chip "Readiness not available", each placement "Creative suitability not assessed" with its
  verified technical line, status pill "Not assessed" (neutral). No ready or review counts, no green state.
- **Disabled export on an unscored report** is drawn as a secondary pill, not a faded primary: the view's one primary is Retry.
- **Compare, incomplete side:** "Analysis incomplete" in the card title's type role in place of the number and bar; Export is disabled
  with its reason as the title and accessible name. Selects use `color-scheme: light` on the cream card so native lists are light.
- **Transcript:** a line whose brand name was corrected keeps what was heard as its title ("Transcribed as: …"). Open: whether to show
  it inline instead.

## Final pre-commercial pass (2026-12-16)

- **Report overview at short or narrow desktop sizes (derived, owner to confirm).** From 761 to 1100px wide, or up to 820px tall above
  phone width (1024 x 768, 1280 x 720, 1366 x 768), the overview card uses the phone order: score and verdict, then Fix first and
  Working well, then the two component bars. The card's padding is 22px and the ring 132px there. Reason: an audit found the first change
  below the fold at 1024 x 768. The 1440 x 900 reference and the Figma frame are unchanged. If the owner prefers the Figma order at these
  sizes, remove the media block at the end of `figma-report.module.css`.
- **PDF summary placements.** Every placement that counts towards the readiness gets a card on page 1 (the row wraps); category-only
  rows on earlier methods keep the four-card limit.
- **PDF priority steps.** Page 1's "What to change first" gives one sentence per change and points to its number ("See change 01"); the
  full text is given once, under Recommended changes.
- **Safe-zone guides (owner's reference layouts, 2026-12-16).** The sampled-frame viewer's control is "Safe zones" with two toggles,
  Meta and TikTok, shown for vertical creatives only (no "No margins" option: a second press hides the guide). The guide is one stepped
  shape on a 1080 x 1920 screen (`app/signal/safe-zone-guides.ts`), traced from the owner's layout files: Meta 269px top, 677px bottom,
  63px left, 66px right, 230px on the right from 1,151px down beside the buttons; TikTok 240px top, 660px bottom, 120px sides, 300px on
  the right from 840px down. The same guide is drawn in the
  placement preview and the PDF. The line uses `--sg-ink-on-inverse` because the frame always sits on the black stage.
  **Decided (owner, 2026-12-16):** only these layouts are used. From methodology 3.0.2 the scored check measures against the same
  shapes (v3/score.ts `safeZoneCheckGuided`); 3.0.0 and 3.0.1 analyses keep the margins they were scored with.

## Commercial readiness remediation (2026-12-16)

- **Platform readiness rows grow with their note (bug fix; the Figma value is unchanged where the note fits).** `.pl` in
  `figma-report.module.css` was a fixed 41px; it is now `min-height: 41px`. At the Figma frame's width every row is still exactly 41px.
  Where the side column is narrow (1024 and 1100 wide with the sidebar, 320 to 414, 1180 to 1440) the note wraps to two or three lines
  and used to spill over the next placement's name (28px at 1024, 13px at 1100, in both themes). Measured on the live dentist report
  as served and with the rule applied, at 18 widths from 320 to 1920 in dark and light: no overlap or spill with the rule.
- **PDF summary paragraph.** When a stored summary has no finished sentence left, page 1 shows no summary paragraph rather than
  rebuilding one from the readiness heading and the first change (which put both on the page twice). An opening sentence that only
  repeats the heading is dropped on screen and in the PDF. Open: whether the owner wants a short generated line in that case instead.
- **PDF readings card without frames and findings.** With "Include frames and findings" off there is no phone diagram, so the readings
  card keeps its own height (the 180px minimum applies only beside the diagram) and its readings keep a 6px gap. With the diagram, the
  card and the diagram (205px, the frame's value) are unchanged.

## Library: unscored creatives and the card menu (2026-12-16)

- **Decided (owner, 2026-12-16):** an analysis that could not be scored says "Reupload to score" in the library: the card's footer
  (where a scored card shows its band) and the list's Readiness column. In the list it is plain supporting text that wraps, not a pill:
  it is an instruction, not a status, and the column is 73 to 99px wide between 761 and 1100. The report, Compare and the dashboard
  still say "Analysis incomplete". Note: a still image can also be retried from its report without uploading again.
- **Fixed:** the card's "…" menu took the cream card's ink (re-pointed on the whole actions block) on the theme's dark menu surface, so
  its items were dark on dark in the dark theme. Only the button takes the card's ink now (`.cardWrap .actionsBtn`).
- **Open (found, not changed):** in the list view the "Major revision" pill (101px) overflows the Readiness column between 761 and 1100
  wide (75 to 96px). At 320 wide the library toolbar's view toggle makes the page scroll sideways by 16px. Both predate this change.

## Second remediation pass (2026-12-16)

- **Report overview, verdict beside the ring (derived).** `.ovTop` is a wrapping row: the verdict column has a 160px basis and goes
  under the ring when it would be narrower (a 273px card at 912 with the sidebar). Cards 320px and wider inside keep the Figma layout.
- **Library list, stacked by its own width (derived).** Under 720px the list uses the phone layout (one column, no header row, actions
  top right), by container query on the list panel. The toolbar wraps at any width when it runs out of room.
- **Dashboard recent analyses.** Label columns have a 76px minimum ("PLACEMENT" is 74px); from 1024 up the Figma proportions are
  already wider.
- **Platform matrix header.** The status chips wrap under the title when they do not fit (320).
- **Compare picker.** Never wider than its card (`max-width: min(240px, 100%)`).
- **PDF co-branded masthead.** The agency's logo and name, with "Powered by Signal" under the name in the masthead's existing secondary
  style; previously co-branded files showed Signal's mark only.
- **Recommendation notes.** Customers see only notes that explain the recommendation as given; the refine step's record of what it
  changed is never shown. Decided under the audit's rule against exposing internal repair language.

## Library: choosing several creatives (2026-12-16, owner's request; derived)

- **"Select"** sits beside the view switch, in the toolbar's chip style, pressed while choosing. While choosing, each card and list row is
  its creative's native checkbox (the whole card or row toggles it; in the list the box sits at the row's far right, in the menu's column,
  owner's request), the "…" menus are hidden, and a chosen card takes the accent border,
  drawn 2px (a ring, not a shadow) because 1px did not show on the cream card.
- **The selection bar** is the toolbar's panel, sticky at the foot of the window: the count (a live region), "Select all N" / "Clear
  selection", Compare (exactly two), Delete N (only what this person may delete; the confirmation says how many were left because
  someone else uploaded them) and Done. Escape leaves. Deletes go one at a time through the existing per-creative route, which checks
  permission again. No approved bulk-selection pattern existed: the closest were the option card's selected state and the
  "Compare with…" notice row. Open: whether other bulk actions (move to a client, tag) belong in the bar.
- **Outlier creators menu** moves with its button when the page scrolls and closes once the button leaves the screen (it closed on any
  scroll, which shut it as it opened on a phone).

## Uploads running in the background (2026-12-16, owner's request; derived)

- **Header note.** While this tab is uploading or analysing, the top bar shows a status pill, "Analysing 2 of 5" (spinner, 12px medium
  text, the theme switch's 36px height, field surface, control line), before the theme switch; for 12 seconds after, "3 analysed" or
  "2 analysed, 1 failed" with a dot and a link (the report for one creative, the library for several). On a phone the top bar has no
  room, so the same note floats at the foot of the screen (raised surface, overlay shadow), drawn at the theme root because the bar's
  backdrop blur would make a fixed position relative to the bar.
- **Shared shell.** `AppShell` gained one optional slot, `appbarExtra`, rendered before the theme switch; only Signal fills it, so
  Outlier and the workspace are unchanged.
- **Leaving.** Closing or reloading the tab while anything is in flight raises the browser's own "Leave site?" prompt (its wording cannot
  be set). Moving to another page in the app does not prompt: the queue keeps running and the note shows it. A one-file queue opens its
  report only if New analysis is still on screen when it finishes.
- **Open (found, not changed):** between 761 and about 900px the top bar shows both the round "+" and the full "New analysis" button: the
  shell's JavaScript "mobile" width and its CSS breakpoint differ.

## Report copy from the 16 December 2026 audit (derived; no new components, tokens or layouts)

- **Placement-specific edits, empty list** (`report-facts.ts placementListState`). The list's existing empty-text style now says why it is
  empty: "No placement-specific changes. Resolve the N shared creative improvements in Overview." / "…Resolve the outstanding technical
  requirement before publishing." / "Technical requirements met. Creative improvements are still recommended." / "No further changes
  recommended for this placement." / "Signal could not fully assess these placements." "Nothing to improve here." stays only for lists
  that are not about placements.
- **Ranking line** (`report-facts.ts benchmarkOf`): the overview's muted line and the PDF's benchmark block read "3rd of 5 comparable
  videos in this workspace" (ties: ", tied with 1 other"; from 20 creatives: "; readier than 47% of them"). The PDF's pill shows "3rd of
  5" where it showed "Top X%". Below 4 creatives: "Not ranked: …". Open: whether the overview should show the not-ranked sentence at all
  (it now does, so a missing ranking is explained).
- **Classify panel**: title "N creatives aren't fully classified"; eyebrow "Creative labels" unless every creative predates labels; the
  supporting text is one sentence per state (earlier / missing / partial).

## Brand profile: Clear and logo removal (16 December 2026; no new components, tokens or layouts)

- **Clear profile** sits first in the brand editor's floating dock as `Button variant="linkDanger"` (the destructive text link Settings
  uses for Remove member and Revoke invite), before Save and the one primary. It shows only when there is a saved profile or a guideline
  document, and always goes through `useConfirm` with `danger`, naming what is removed, what is kept (analyses) and that it can't be undone.
  Open: whether a destructive action belongs in the dock at all, or in its own quiet panel at the end of the page; no frame draws either.
- **Status card after a clear** reads "No profile in use" (not "No profile yet", because versions exist) with "Cleared <date>." before the
  usual line; cleared versions read "Version N · cleared" in Version history.
- **Logo**: a "Remove" link (`variant="link"`, like Remove on a source document) beside a logo found on a website. Before this a logo could
  not be removed, so a cleared-by-hand profile kept another site's logo.

## Found in the live review of 16 December 2026 (not changed: approved-screen pixels and scoring need the owner's say)

- **Report hero preview crops the creative.** Resolved, see "Presentation fixes (17 December 2026)" below (SIG-021).
- **Safe-zone finding names only the element nearest the edge.** On 7 of 21 live placements a disclosure or the hook sat in the margin
  but the recommendation named a packshot. Recommendation: name the most material element (disclosure or claim, then CTA, hook, logo,
  product, decoration), or list each, without changing the check's level. Owner decision (it changes recommendation text, not scores).
- **Partly labelled creatives** get one "Classify" pass on Creative opportunities; afterwards the panel points to Creative labels on the
  report. Same panel and button, no new component.
- **Dates written by client components.** Decided, see "Presentation fixes (17 December 2026)" below (SIG-027).

## Presentation fixes (17 December 2026; owner-approved SIG-021, SIG-026, SIG-027)

- **Report hero preview (SIG-021, approved: show the whole creative).** The Overview's preview box keeps its sizes (250 x 405 for tall
  creatives, the asset's own ratio otherwise; full width on phones), now as a dark stage (`--sg-surface-inverse`, as the slide and frame
  viewers), and the creative inside it is drawn whole at its own shape (`.previewFrame`, container units): never cropped or stretched. The
  frame takes the picture's measured shape once it loads, so an older analysis with no stored size still draws whole, and a finding's
  recorded region is placed on the picture. Before: a 9:16 creative lost 8.1% of its height at 1280 and 36.0% at 390 (the `cover` crop);
  after: 0% at every shape (9:16, 4:5, 1:1, 16:9), still and video, both themes, 1280 and 390. A 9:16 creative now shows 11px stage bars at
  each side in the 250px box (wider on a phone). The sampled-frame viewer was already uncropped and is unchanged. Fixture:
  `/qa/report?format=static|frames=none|frames=ratio&ratio=9x16|4x5|1x1|16x9[&size=unknown]`.
- **PDF pagination (SIG-026, approved).** Same pages, type and design; the pagination pass now chooses between layouts instead of applying
  one rule. Where a section ends on a continuation page and the next begins, both layouts are tried (joined on one page, or the next section
  on a page of its own) and the better one printed: fewer pages; then no continuation page holding a single finding or card; then sections
  kept whole (so the "Safe areas & export details" card stays on a Technical page that can hold its section); then more of the optional
  content kept; then the earlier rule (a mostly empty continuation page joins the next section). Before a card is pushed to a new page, a
  detail inside it that the report gives elsewhere gives way (the diagram's "The other N placements are previewed in the report."), and
  closing notes and the scoring-method line left off a full page now follow their section onto its continuation page instead of leaving a
  card alone there. Notes no longer print the same title twice. Fixture page counts (`/qa/pdf-file?variant=`), before → after: video 4 → 4,
  v3 4 → 4, static 3 → 3, carousel 3 → 3, long 6 → 6, limited 4 → 4, cut 4 → 4, static-ocr 3 → 3, video, static and v3 without
  evidence 3 → 3 each, the production-shaped 3-placement report (`placements3`) 5 → 4, the 6-placement report (`placements6`) 6 → 6. The
  card was alone on the last page in 6 of these 13 before; after, it is on the Technical page in 12, and in `placements6` it starts the last
  page with the section's notes and method line.
  **Trade-off (owner to confirm):** where the creative section ends with a short continuation (one or two findings) and the Technical
  section fills a page by itself, the continuation page is now left part-empty (32 to 39% full in the fixtures) rather than splitting the
  Technical section across two pages. **Remaining gap:** with five or more placements the readiness table and the card cannot share a page;
  the card then starts the last page with the notes and method line. The card is tall mainly because the diagram's caption column is 84px
  wide (a 205px card holding a 91px phone), so a stepped-guide caption wraps to about 15 lines; widening the caption or setting it under the
  phone would let the card fit more often, but changes the approved PDF layout. Owner's call.
- **Dates and times (SIG-027, decided).** One policy, in `src/app/signal/dates.ts` with the hook in `use-viewer-zone.ts`: (1) a calendar
  date is written in UTC on the server and in the browser alike (`calendarDate`), as the overview, portfolio and brand page already did;
  near midnight it is the UTC day, which can be a day off the viewer's calendar, but it never differs between the server, the browser and a
  reload; (2) a time of day, a greeting or "today" belongs to the viewer's zone and is written only after mount (`useViewerZone`, or a store
  whose server snapshot is null); before that the HTML carries a stand-in true anywhere ("16 Dec, 2:30 pm UTC", "Welcome back").
  Applied: `report-context.tsx`, `share-button.tsx`, `report-brand.tsx` (calendar dates, UTC; the share dialog keeps its US date format),
  `report-review.tsx` (times of day after mount), `dashboard/greeting.tsx` (was already after mount; now uses the shared helpers). Pinned by
  `src/app/signal/dates.test.tsx` at 2026-12-16T14:30:00Z (16 Dec in UTC, 17 Dec 1:30 am in Sydney), including a server-in-UTC, browser-in-
  Sydney hydration test. **Still local (shared components, not edited under the shared-component rule):** `src/components/app/AppSidebar.tsx`
  (usage "resets" date) and `src/components/app/usage-meter.tsx` format a date in the runtime's zone and can mismatch at a day boundary.
  Recommendation: `calendarDate` (or `timeZone: "UTC"`) there, checked against Outlier and `/workspace`.

## Recommendation counts and their wording (17 Dec, remediation)

Every count of recommendations on the report now comes from one helper (`recCounts` / `recCountText`, `src/app/signal/presentation.ts`):
recommended changes, with optional refinements beside them ("4 recommended changes · 2 optional"), over the same list the section shows.
The v3 Fix First line's third class reads "execution changes" (was "execution refinements", which clashed with "Optional refinements").
Layout, tokens and type roles are unchanged; checked at 1280 and 390 in dark and light on `/qa/report`. Open: the shared page counts
resolved and dismissed items (it has no statuses by design) and the PDF prints no total; whether either should change is the owner's call.

## Placement status "Review" (17 Dec, remediation; owner decision needed)

A placement shows "Review" whenever its readiness is under 85 (`report-facts.ts` `READY_AT`). With the model's usual rubric level 3
("achieves it, one minor refinement available") readiness tops out near 81, so almost no creative can show "Ready" (all 66 audited
placements were "Review"). The safe-zone check itself separates compliant from non-compliant creatives (fixtures in
`v3/safe-zone-fixtures.test.ts`). Changing the threshold or the level-to-points mapping is a scoring change and was not made.
