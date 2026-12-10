# Discrepancies, gaps and open decisions

Audit date 2026-12-10. The approved Figma file takes precedence; nothing below was changed in the live application while documenting it unless stated. Per-screen differences made on purpose while building the file's screens are in `docs/signal-figma-removals.md` (IDs OV, NA, LB, IN, OB, RP, PD, SM).

## A. Implementation differs from the approved file

| # | Where | File | Implementation | Status |
|---|---|---|---|---|
| A1 | Typeface, everywhere | Helvetica Now Display (Regular, Medium, Bold) | `"Helvetica Neue", Helvetica, Arial` (`--sg-font`) | Open: D1 |
| A2 | Overview heading | New analysis frame: 30/38, -0.8px. Overview heading is built at 30/39, -1px | Differs from the other screens | Verify against node `1:2352` before normalising; left as built |
| A3 | New analysis, objective | "Conversions" shown | Starts on "General best practices" (the scoring default) | Intentional |
| A4 | Workspace tile | "NL" for Northline Studio | Two initials of the name ("NS") | Intentional (initials cannot be derived) |
| A5 | Library | Score colour amber at 71; platforms Meta, TikTok, LinkedIn; folder button | Product bands (yellow at 71); real platforms; folder button inert | Intentional, logged LB |
| A6 | Menu | "Settings" and "Help & resources" | Settings opens organisation settings; Help opens an email to support | Intentional, logged SM |
| A7 | Header | Light/dark control, bell unread dot | Not built | Needs D2 and a notifications source |
| A8 | New analysis fields | Dropdown text 9px, option sub-labels 7px | Same on that screen; new fields use 12px (`Field`) | Open: D3 |
| A9 | Interaction states | Not drawn (default state only) | Hover, active, disabled, loading derived | Open: D7 |
| A10 | Mobile | Not drawn | Derived at 760px | Open: D4 |
| A11 | Page padding | Overview and library content ends 15px from the right; New analysis header 36px; report 8px | Opt-in via `data-appbar` | Matches file; do not "fix" |
| A12 | Shell search | `⌘ K` hint | Drawn; the command palette responds to it | Matches |

## B. Inconsistencies inside the file itself

Do not copy these into new work; they are kept on approved screens because the owner chose "Keep as file".

- Page-title tracking: -0.8px on New analysis and report; 0 on Integrations (`5:443`).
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
| `/signal/opportunities` | Legacy list and classify panel; linked from the Insights header | Browse | none |
| `/signal/overview` (all workspaces) | **Restyled** 2026-12-10 (AW-1 to AW-4); linked from Settings, Client workspaces | Summary and list | none |
| `/signal/benchmarks` | Legacy; linked from the Insights header | Summary and list | |
| Dialogs: share, rename, delete, upgrade, revision upload | Shared `Modal` with legacy content | Dialog | Pattern approval D7, focus fix D11 |
| Toasts, confirm | `ws-toast`, `ws-confirm` legacy shapes | Dialog and toast patterns | D7 |
| `/workspace/admin`, `/workspace/admin/analytics` | **Rebuilt** 2026-12-10 in the workspace palette (AD-1 to PA-4) | Settings and forms; Summary and list | Decision D15 |
| Route errors, `error.tsx`, `loading.tsx` | Legacy and skeleton shapes | States table in `layout-and-patterns.md` | |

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
| D2 | Light mode: build it or not; the file has a toggle but no light frames | Do not build the toggle until light frames exist; keep tokens semantic |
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
| D14 | Public pages are shared by Outlier, `/workspace` and Signal users: sign-in now shows Signal's graphite and `#f2dd55` yellow (Creos brand yellow is `#ffd60a`) | Keep one look for all products; confirm, or give Outlier and `/workspace` their own frame later |
| D15 | Workspace pages palette | Decided by the owner 2026-12-10: the workspace pages (home, Products, Team, Billing, Settings, Integrations, Admin, Product analytics) use Signal's look: graphite `#101112`, yellow `#f2dd55`, gradient panels and the Signal sidebar skin (`data-skin="signal"`). Outlier keeps the old shell until it is offered to customers |
| D13 | Menu placement of the pages the file's menu does not list | Applied: Integrations and Brand profile are Settings tabs; Benchmarks and Creative opportunities are buttons in Insights; All workspaces is a button in Settings, Client workspaces. Sidebar rows stay highlighted on those pages |

## Report, share page, export dialog and library list (owner-directed, not drawn in the file)

- **Add to action list** removed from the report findings (owner request). The `recStatus` it wrote is still read, so items already resolved or dismissed stay out of the lists.
- **Overview hero** gains a facts strip under the sub-scores: Fix first (`exec.highestImpact`), Working well (top three `exec.strengths`) and Assessed for (objective, placements, date, frames sampled; the provisional note when the score is provisional). Real data only; no frame draws it.
- **Client share page** is one scrolling page: the overview, then collapsible sections (Creative review, Technical checks, Platform notes). The link's view decides how many are open on load (executive: none, production: creative, comprehensive: all). Findings appear once, in the overview. No frame draws it.
- **Export PDF dialog** follows the New analysis settings panel (eyebrow, sentence, rule, option cards, callout). One report type (client, light), no theme toggle, no strategist notes; branding choices are enforced by plan (`options.allowed`), locked ones show as disabled with the plan named. The route still accepts `reportType`, `theme` and `notes`; the dialog just no longer sends them. This is the first dialog on the Signal primitives: it is a candidate for the D7 dialog frame.
- **Creative library list view**: a list toggle beside the grid toggle (the file draws grid and a folder button only; the folder button is kept, disabled). Rows are `Table` rows linking to the report.
