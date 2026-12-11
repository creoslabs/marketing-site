# Validation: can the system carry screens that have no Figma frame?

Run on 2026-12-10. Evidence images are in `docs/ui-qa/signal-design-system/`.

## 1. Extraction did not change the live application

The token work replaced 196 literals in the six Signal screen stylesheets and 16 in the shell's Signal block with tokens of the **same value**; nothing was restyled.

- Method: capture every Signal fixture (`/qa/overview`, `library`, `analyze`, `integrations`, `welcome?step=1..4`, `report`, `shell`, `pdf`) at 1280 and 390 wide before the change and three times after; compare pixel by pixel.
- Result: 22 of 22 fixture captures match a pre-change capture byte for byte. Fixtures that contain photographs or gradients (library, report, pdf, shell) vary by 1 to 27 levels on a few channels between runs of the **same** code (image decoding), so for those the check is that an after capture equals a before capture, which held for all of them.
- Not touched: Outlier, `/workspace`, the shared `.ws` block's existing values, and every component in `src/components/app/*` apart from the Signal-only shell block.
- Added only: `--sg-*` tokens, `src/components/signal/*`, the dev-only `/qa/signal-system` and `/qa/signal-settings` routes (404 in production), `scripts/check-signal-design.mjs`, specs, and documentation.

## 2. Token sheet and component sheet

`/qa/signal-system` renders every surface, ink, accent and status token, all eleven type roles, and the shared components in Signal's theme inside the real shell (`reference-sheet-1280.png`). What it showed:

- The type roles and surface ladder read as one family and match the file.
- Shared `Chip` (uppercase tracked pills), `Alert` (emoji), `StatsRow` (large numerals), `Segmented` (white pill) and `Card` (padding 24) look different from anything in the file. They are recorded in `discrepancies-and-open-decisions.md` (section D) and replaced by Signal primitives for new work.

## 3. A real screen with no frame: Settings, Team and permissions

`/qa/signal-settings` (desktop `settings-team-1280.png`, empty `settings-team-empty-1280.png`, mobile `settings-team-390.png`). Workflow applied:

| Step | Result |
|---|---|
| Purpose | "A person manages who can analyse creative and see reports in this organisation." |
| Closest approved pattern | Summary and list (Overview table) for members; Report tabs for sections; New analysis form column for the invite form |
| Focal point | The members table. The one yellow button is "Send invite" (the page has one task form, so the header carries no second primary) |
| Reused | `PageHeader`, `AppMain`, `Button`, `Avatar`, `EmptyState` (shared); `Tabs`, `Panel`, `PanelHead`, `Table`, `Pill`, `Field`, `TextInput`, `SelectInput` (Signal primitives) |
| New CSS | Layout only (a 24px page gap, a 3-column form grid, a ghost "•••" button). Zero colour literals (`npm run check:design` passes) |
| States | Populated, empty (`?state=empty`), narrow (rows stack, form to one column), keyboard (arrow keys on tabs, covered by Playwright) |
| Copy | Sentence case, Australian spelling, verbs on buttons |

The first draft of this screen had a second primary button in the page header ("Invite teammate") duplicating the form below. Checking the draft against the density rules (one primary per view, no duplicate way to do the same thing) caught it, and the header action and the empty-state button were removed.

### What the demo exposed (all logged)

- Needed and missing in the shared set: Tabs, Table, Field, Pill, Panel. Added to `src/components/signal/` from the approved visuals.
- No shared kebab/actions menu (the "•••" button is inert here) (E).
- `Modal` has no focus management (D11), which any "Invite" dialog would need.
- The file's field border contrast is 1.4:1 (D10); the new `Field` follows the file until decided.
- The Settings archetype itself needs owner approval (D8).

## 4. Further screens walked through on paper (no code)

| Screen | Archetype and parts | Gaps found |
|---|---|---|
| Billing and usage | Settings and forms. Plan summary = Overview tile (overline, one number, one line) beside a `Panel` with the usage bar (the sidebar bar, 4px); invoices = `Table` with a `Pill` ("Paid") and a ghost button per row | Tile and bar are screen-local (promote on use, D12); no date/range control (E) |
| Client workspace detail | Detail with sections. Title block + tabs (Overview, Creatives, Team) as in the report; Creatives tab = library card grid; Team tab = the table above | Library card is screen-local; "back to clients" breadcrumb exists only in the report (promote) |
| Notification preferences | Settings and forms. `Panel` per group, each row a label, one sentence and a `Switch` | No settings-row pattern in the file; use `Field`-style label type with `Switch` (shared). Needs D8 approval before building |
| Compare | Comparison | **No safe derivation.** Needs a frame (D9) |
| A confirmation dialog ("Delete this creative?") | Dialog | No frame; build with `Modal` after fixing focus (D11) and approving the dialog layout (D7) |

## 5. Verdict

The system supports new list, form, detail and wizard-style screens from existing approved patterns with no new literals, and the gaps it hit are specific and listed. It does **not** yet cover comparison, dialogs, toasts, menus and charts, and mobile and interaction states are derived rather than drawn. Those are decisions, not guesses; they are in `discrepancies-and-open-decisions.md` (E and F).

## 6. How to validate the next screen

1. Fixture route `src/app/qa/<name>/page.tsx` (use `SignalFrame`; 404 in production; made-up data).
2. Build with the workflow in `SKILL.md`.
3. Add it to `SCREENS` in `e2e/signal-fixtures.spec.ts` and run `E2E_BASE_URL=http://localhost:3000 npx playwright test e2e/signal-fixtures.spec.ts`.
4. Capture 1280 and 390; compare with the closest approved screen side by side.
5. `npx tsc --noEmit`, `npx eslint <files>`, `npm run check:design`.
6. Re-capture the untouched fixtures and confirm they are unchanged.

## 7. v2 rebuild (2026-12-11): what was checked, and how to repeat it

The warm palette, the light theme and the new frames were applied screen by screen in dark (light comparison still to do). Per screen: fetch the dark frame (`get_screenshot` at its node id from the registry), open the fixture at the frame's width, compare side by side, fix, re-look. Screens matched in dark: shell, Overview, New analysis, Creative library (grid, mixed formats), Analysis overview with Creative, Technical and Platform tabs and the 16:9 variant, Integrations, setup step 1, Compare (cards), All workspaces, Brand profile. The shared report took the dot grid only; the PDF needed no change. The status table is in `docs/signal-figma-registry.md`.

Evidence and tests: type check, eslint and `npm run check:design` clean; Playwright `signal-fixtures`, `report-fixture` and `shell-fixture` (desktop, tablet, mobile projects) pass, including an overflow check at 390.

Findings worth keeping as rules (each is now in `SKILL.md`):

| Finding | Rule |
|---|---|
| Re-pointing tokens on the card (`--ws-ink: var(--sg-ink-on-feature)`) themed every inner rule at once, including nested primitives | The cream card is built by re-pointing tokens, not by colouring children |
| A rule with higher specificity (`.preview[data-fit]`) beat a media-query width and caused 9px of mobile overflow | After adding a more specific rule, re-check the responsive overrides; run the 390px overflow spec |
| An inline `style={{ display: "block" }}` silently defeated a stylesheet pill | Look for inline `display` when a class has no effect; remove it |
| `--ws-amber` is dark gold in light, so a yellow fill built on it vanished | Fills use `--sg-status-*`; `--ws-amber` is a text colour |
| The file's two library frames disagree (cropped previews against native ratio) | Where two frames disagree, build the one that serves the real data (mixed shapes), and log it |
| A frame's data (four invented category scores) did not exist in the product | Build the look; never the invented figures |

To validate the next screen: fixture route with `SignalFrame`; build per `SKILL.md`; add to `SCREENS` in `e2e/signal-fixtures.spec.ts`; capture dark and light at the frame's width, 1280 and 390; compare with both frames; run the checks in section 6.
