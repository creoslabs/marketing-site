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
| `/signal/team` (Settings) | Legacy sections with mono-label chips, shared `Card`s | Settings and forms; demonstrated by `/qa/signal-settings` | Approval D8 |
| `/signal/compare` | Legacy comparison view; no entry from library or report | Comparison | Design D9; restore entry points (see removals LB-8, RP-6) |
| `/signal/insights` | Legacy charts and cards | Summary and list with real data only | Chart tokens (D6) |
| `/signal/brand` | Legacy brand editor | Settings and forms | none |
| `/signal/opportunities` | Legacy list and classify panel (no menu link now: SM-1) | Browse | Menu decision |
| `/signal/overview` (all workspaces) | Legacy portfolio table (no menu link: SM-3) | Summary and list | Menu decision |
| `/signal/benchmarks` | Legacy | Summary and list | |
| Dialogs: share, rename, delete, upgrade, revision upload | Shared `Modal` with legacy content | Dialog | Pattern approval D7, focus fix D11 |
| Toasts, confirm | `ws-toast`, `ws-confirm` legacy shapes | Dialog and toast patterns | D7 |
| Route errors, `error.tsx`, `loading.tsx` | Legacy and skeleton shapes | States table in `layout-and-patterns.md` | |

## D. Shared primitives that differ from the file

Shared with Outlier and `/workspace`, so changed only after checking those products. See `components.md` section 3 for replacements: `Chip`, `StatusBadge` (height and type), `Card`/`CardHead`, `StatsRow`, `Alert` (emoji), `Segmented` (paper pill), `EmptyState` large, `Tag`, `SettingsSection`/`SettingsRow`, `PageHeader.line2`.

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
| D8 | Approve the Settings archetype shown at `/qa/signal-settings` | Approve, then rebuild `/signal/team` from it |
| D9 | Design the Compare screen | Needs a frame; no safe derivation |
| D10 | Field border contrast (1.4:1 in the file; WCAG 1.4.11 asks for 3:1 to identify a field) | Raise the new `Field` border to about `#6a7078` and a fill difference, and ask whether New analysis follows |
| D11 | `Modal` focus management (move focus in, trap, restore) | Engineering fix in `src/components/app/modal.tsx` after checking Outlier and `/workspace` |
| D12 | Migrate each approved screen's local panel/table/tab/chip CSS onto the Signal primitives | When each screen is next touched, with a zero-diff screenshot check |
| D13 | Menu: restore links to Integrations, Brand profile, Opportunities, All workspaces (removed to match the file; see SM-1 to SM-4) | Put Integrations and Brand profile under Settings tabs |
