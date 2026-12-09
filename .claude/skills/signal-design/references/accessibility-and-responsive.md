# Accessibility, responsive and theme rules

Product commitment (PRODUCT.md): controls meet the WCAG 2.2 target size, keyboard focus is always visible, status is never carried by colour alone, reduced-motion preferences are respected.

## Accessibility requirements

| Area | Rule | Where it is enforced today |
|---|---|---|
| Focus | Every interactive element shows a 2px `--ws-accent-text` outline with 2px offset (`.ws :focus-visible`). Never `outline: none` without a replacement. In clipped rows use `outline-offset: -2px`. Focus ring contrast on ground is 13.7:1. | `globals.css`, each primitive |
| Keyboard | All actions reachable by Tab, Enter, Space, Escape. Tabs and menus use arrow keys (the `Tabs` and sidebar do). Dialogs close on Escape and set `aria-modal` (`Modal`); it does not yet move focus into the dialog, trap it, or return it on close (D11): new dialogs must. Order in the DOM equals visual order. | `Tabs`, `AppSidebar` (Modal partly) |
| Names | Icon-only buttons have `aria-label`; inputs have a visible `<label>` (`Field`); tables use `role=table/row/columnheader/cell`; tab panels use `aria-labelledby`; regions are landmarks (`main`, `nav`, `aside` with `aria-label`). | review |
| Status | A word always (Pill), plus an icon where room allows. Never only a colour dot or a ring colour. | `Pill` |
| Contrast (new text) | 4.5:1 minimum for text under 18px. The text tokens `--ws-ink`, `--ws-ink-60`, `--sg-ink-label`, `--sg-ink-muted` all pass (16, 8.2, 7.6, 4.9 to 5.1). Status ink on its tint passes (7.0 to 8.2). Primary button text on yellow 13:1. **Not** for new text: `--ws-ink-45` (4.0:1) and any grey in the "faint" cluster in `tokens.md`. | `tokens.md` |
| Non-text contrast | Focus ring, selected tab underline and status marks must reach 3:1 against their background. Field borders drawn in the file (`#34373b` on `#1b1d20`) are 1.4:1: see decision D10 before shipping a new form. | open |
| Target size | 36px control height on desktop, 44px under `pointer: coarse` (`--ws-control-h`). Icon-only buttons have a 36px hit area. Links in running text are at least 24px high. | `globals.css` |
| Motion | Only 150ms colour/opacity/transform transitions. `prefers-reduced-motion: reduce` removes animation (`.ws` rule). No auto-playing motion. | `globals.css` |
| Forms | One column unless fields are short and related. Errors are text beside the field with `role=alert`, plus a red border; the submit button stays enabled and explains. Do not rely on placeholders as labels. | `Field` |
| Media | Frames and thumbnails have `alt` text that says what the creative is (name), or `alt=""` when the name is adjacent. Videos are never auto-played; sampled frames are never presented as playback. | report |
| Zoom and reflow | Layout holds at 200% zoom and 320px width without horizontal scroll (tables stack). | Playwright overflow checks |

The approved screens copy the file's 7 to 10px text and greys at 3.5 to 4.0:1 exactly. The owner chose "Keep as file" for those; they are listed here so nobody mistakes them for the standard.

## Responsive conventions

The file draws desktop frames only (1058 to 1155 wide; setup 1058; PDF 595). Everything below is derived and tracked as decision D4.

| Width | Behaviour |
|---|---|
| 1000px and up | Full layout: sidebar 248 + content. Supporting rails sit beside the main column. |
| 761 to 999px | Sidebar stays; two-column layouts collapse to one column when a column would be under 280px (use `minmax(0, 1fr)` with `auto-fit`). |
| 760px and under | Sidebar becomes a drawer opened from a 36px menu button; header 56px; search 200px; "New analysis" moves into a 36px "+" button; content padding 16px left and right; tables stack (header hides, one row per record, cells flow); panel padding stays 18px; `Tabs` scroll horizontally; forms are one column; dialogs go near full width with 16px margins. |
| 390px | The reference mobile width for checks. No horizontal scroll, no text clipped, primary action visible without scrolling on action screens (or sticky). |

Rules: design for 1280 first, then check 390; never hide the primary action; never shrink text below the floor to fit; stack, do not scale; images keep their ratio; no hover-only affordances (touch has no hover).

Check by running the fixture at both widths (`/qa/<screen>`), or use the pane's `resize_window` presets; the Playwright specs already assert no horizontal overflow at the desktop and mobile projects.

## Light and dark

- Dark is the only approved theme. PRODUCT.md defers light mode; the file draws a light/dark switch (node 1:3362) with dark selected and no light frames. Do not build the switch and do not invent a light palette (D2).
- Keep light possible: write colour only through semantic tokens (`--ws-*`, `--sg-*`), never `#fff`/`#000` or literals; avoid dark-specific tricks (`mix-blend-mode`, shadows used as borders); use `currentColor` for icons (masks) so they follow text colour; images with transparent dark art need a plan before light ships.
- When a light palette exists, every screen in `references/validation.md` and every fixture is re-captured in both themes, and contrast is re-run. Until then, "validate in light and dark" means: confirm the screen uses only tokens (`npm run check:design`) so it will follow the theme, and record the one dark capture.
- The report PDF is a light document (paper page, dark masthead) with its own values in `src/lib/signal/report-html-figma.ts`; it is not themed.

## Testing recipe

1. `npx tsc --noEmit` and `npx eslint <files>`.
2. `npm run check:design` (no new colour literals).
3. Open the fixture in the browser pane at 1280 and 390; tab through the page and confirm the ring is visible and the order is right.
4. For colour work, compute ratios (4.5:1 text, 3:1 non-text) rather than judging by eye.
5. Playwright: `E2E_BASE_URL=http://localhost:3000 npx playwright test e2e/signal-fixtures.spec.ts` (no overflow, heading present, screenshots).
6. Untouched screens must be pixel-identical before and after (capture, change, capture, diff).
