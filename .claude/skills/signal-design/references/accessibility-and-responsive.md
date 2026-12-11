# Accessibility, responsive and theme rules

Product commitment (PRODUCT.md): controls meet the WCAG 2.2 target size, keyboard focus is always visible, status is never carried by colour alone, reduced-motion preferences are respected.

## Accessibility requirements

| Area | Rule | Where it is enforced today |
|---|---|---|
| Focus | Every interactive element shows a 2px `--ws-accent-text` outline with 2px offset (`.ws :focus-visible`). Never `outline: none` without a replacement. In clipped rows use `outline-offset: -2px`. Focus ring contrast on the ground is 13.9:1 in dark (`#ffd60a`) and 5.2:1 in light (`#806300`). | `globals.css`, each primitive |
| Keyboard | All actions reachable by Tab, Enter, Space, Escape. Tabs and menus use arrow keys (the `Tabs` and sidebar do). Dialogs close on Escape and set `aria-modal` (`Modal`); it does not yet move focus into the dialog, trap it, or return it on close (D11): new dialogs must. Order in the DOM equals visual order. | `Tabs`, `AppSidebar` (Modal partly) |
| Names | Icon-only buttons have `aria-label`; inputs have a visible `<label>` (`Field`); tables use `role=table/row/columnheader/cell`; tab panels use `aria-labelledby`; regions are landmarks (`main`, `nav`, `aside` with `aria-label`). | review |
| Status | A word always (Pill), plus an icon where room allows. Never only a colour dot or a ring colour. | `Pill` |
| Contrast (new text) | 4.5:1 minimum for text under 18px, **in both themes**. `--ws-ink`, `--ws-ink-60`, `--sg-ink-label`, `--sg-ink-muted` pass on every Signal surface (dark panel 16.0, 9.0, 6.3; light panel 18.4, 8.2, 6.5; on the cream card 17.3 / 6.7 dark, 16.2 / 6.7 light). The status pill text passes (13.8 dark, 9.2 light). Text on yellow 13.9 dark, 13.0 light; on the black pill 17.3. **Not** for new text: `--sg-ink-faint` (`#55534d`, 2.4:1 on the dark panel; the file draws fine captions in it). The accent **as text** is `--ws-accent-text`: `#ffd60a` on dark (13.0:1), `#806300` on light (5.7:1); yellow text on a light surface fails (1.2:1). Full table: `tokens.md`. | `tokens.md` |
| Non-text contrast | Focus ring, selected tab underline and status marks must reach 3:1 against their background. Field borders in v2 are `#3a3934` on `#1c1b19` (dark, 1.4:1) and `#d5d0c5` on `#eeece5` (light, 1.2:1): see decision D10 before shipping a new form. Status marks (a band-coloured bar, a dot) are 4.6:1 (good) and 12.5:1 (average) on dark, but 3.9:1 and **1.5:1** on light: the word beside them is what carries the state, never the mark. | open |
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

- **Both themes are approved** (Figma `0:1` dark, `2024:2` light, drawn one-to-one). Dark is the default; light is `data-theme="light"` on `.ws-signal`.
- The theme is the cookie `signal-theme`, read by `src/app/signal/layout.tsx` (and the workspace layout and the QA frames) and written by `ThemeToggle` in the header. The server renders the attribute, so there is no flash. Do not add `prefers-color-scheme` logic or a second store: the attribute is the one source.
- **A screen is themed by construction** when it uses semantic tokens only. The rules that keep it true: no hex, `rgb()` or `rgba()` in new CSS; never `#fff` or `#000`; no per-theme branches in components or CSS; icons that must follow a colour are masks in `currentColor`; every new token is defined in **both** blocks.
- **Accent as text.** Never `color: var(--ws-accent)`; text uses `--ws-accent-text` (yellow dark, gold light). A one-time sweep found 19 CSS and 13 inline uses; yellow on a light surface is 1.2:1.
- Different content, same names: the accent fill is `--ws-accent`; the accent as text is `--ws-accent-text` (dark gold in light); the feature card is cream in both; band colours are the same in both. Check the pairs that differ in meaning, not just in value: `--ws-amber` is text-gold in light, so a yellow fill uses `--sg-status-average`.
- **Verify every screen in both themes** at its frame's width, 1280 and 390, beside the dark and the light frame. Light-specific checks: faint captions (they get darker, not lighter), yellow marks on white (1.5:1, so a word must accompany them), the dot grid (dark only), image scrims and the logo (`--sg-logo-top`, `--sg-logo-wordmark`).
- The report PDF is a separate light document and is not themed. The client-facing shared page follows the viewer's cookie; a client with none sees dark (whether clients should get light is undecided).
- Shared components (`.ws` block, Outlier, `/workspace`) keep the shared palette; only pages carrying `ws-signal` take the Signal themes.

## Testing recipe

1. `npx tsc --noEmit` and `npx eslint <files>`.
2. `npm run check:design` (no new colour literals).
3. Open the fixture in the browser pane at the frame's width, 1280 and 390, **in dark and in light** (click the header sun, or set the cookie `signal-theme=light` and reload); tab through the page and confirm the ring is visible and the order is right.
4. For colour work, compute ratios (4.5:1 text, 3:1 non-text) rather than judging by eye.
5. Playwright: `E2E_BASE_URL=http://localhost:3000 npx playwright test e2e/signal-fixtures.spec.ts` (no overflow, heading present, screenshots).
6. Untouched screens must be pixel-identical before and after (capture, change, capture, diff).
