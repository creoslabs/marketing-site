# Signal tokens (Signal Design File v2: dark and light)

Source of truth: the `.ws.ws-signal` block (dark, default) and the `.ws.ws-signal[data-theme="light"]` block (light) in `src/app/globals.css`. Each value there is commented with its role. This page is the same information, grouped for decisions. Registry of frames and routes: `docs/signal-figma-registry.md`.

Figma file `EoV0kvAbg4yKVxF58ad9e0` ("Signal Design File v2"; the Copy before it). Page `0:1` "Signal - Dark Mode", page `2024:2` "Signal · Light mode". The two pages draw the same 24 frames; only values differ. Frame ids are in the registry. The earlier file `mFtNWiPtaZmsyctFe9MYSo` (cool graphite, accent `#f2dd55`, dark only) is superseded; do not read values from it.

The file's own variables (`--sds-*`, "Corner/Medium", "Size/Caption 2") are a generic library default, not Signal tokens. The only real pair is `status/good #269258` and `status/average #f5d448`. Everything else is read from the frames.

## How themes work

- **One set of semantic names, two value sets.** A screen uses names only (`--ws-ink`, `--sg-surface-panel`, ...). It never writes a hex and never branches on the theme. Adding light support to a new screen costs nothing; breaking it needs a literal.
- Dark is the default. Light is `data-theme="light"` on the `.ws-signal` root. The server sets it from the cookie `signal-theme` (`src/components/app/theme-pref.ts`); the header sun/moon control (`theme-toggle.tsx`) flips the attribute and writes the cookie. In fixtures, click the control or set the cookie and reload.
- `color-scheme` is set per theme so native controls follow.
- Other products (`/workspace`, Outlier) keep the shared `.ws` palette; `--sg-*` tokens are defined for every product, so `src/components/signal/*` renders in each product's own palette. Do not copy Signal hex values.
- **Re-pointing inside a surface.** A card whose ground differs from the page (the cream feature card) sets local tokens so every rule inside it adapts (`--ws-ink: var(--sg-ink-on-feature)` and so on). Use this, not per-element colours.

## Colour

Values are dark / light. "derived" = not drawn in the file (a hover step); logged in `discrepancies-and-open-decisions.md`.

### Surfaces

| Token | Dark | Light | Used for |
|---|---|---|---|
| `--ws-ground` / `--sg-surface-ground` | `#0b0b0a` | `#f5f4f0` | Page ground |
| `--sg-surface-sidebar` | `#0b0b0a` | `#ffffff` | Sidebar, header (header is `--sg-header-bg`) |
| `--ws-surface` / `--sg-surface-panel` / `--ws-card-bg` | `#151513` | `#ffffff` | The standard panel. **Flat: no gradient in either theme** |
| `--sg-surface-field` | `#151513` | `#ffffff` | Search and text fields |
| `--sg-surface-raised` / `--sg-surface-tile` / `--sg-surface-control` / `--ws-surface-header` | `#1c1b19` | `#eeece5` | Rows, tiles, dropdowns, table header, secondary button |
| `--sg-surface-inset` | `#0b0b0a` | `#f5f4f0` | A well inside a panel (the ground, one step deeper) |
| `--sg-surface-hover` | `#242320` derived | `#e6e3da` derived | Hover |
| `--sg-surface-selected` | `#292721` | `#eeeae0` | Selected option card (with `--sg-line-selected`) |
| `--sg-surface-active` | `#1c1b19` | `#eeece5` | Current sidebar row (with an accent hairline) |
| `--sg-surface-feature` | `#f2f0ea` | `#ece9e0` | **The cream hero card**: latest analysis, drop zone, score and review cards, Compare cards, stat cards, setup and brand cards |
| `--sg-surface-feature-card` | `#f2f0ea` | `#ffffff` | **Repeated cards** (library, integrations): cream on dark, white on light |
| `--sg-surface-selector` | `#f2f0ea` | `#f2f0ea` | The workspace selector: the same cream in both |
| `--sg-surface-feature-chip` | `#ece8dd` | `#d9d3c6` | Chips and tracks on the feature card |
| `--sg-surface-feature-inset` | `#e6e1d5` | `#e6e1d5` | An inset row or table on the feature card (placement table, timeline rows, setup example) |
| `--sg-surface-feature-row` | `#ede9de` | `#ede9de` | A row inside an inset card (setup rows, takeaway) |
| `--sg-surface-feature-accent` | `#e9dfb9` | `#e9dfb9` | Icon tile on the feature card |
| `--sg-surface-inverse` | `#0b0b0a` | `#0b0b0a` | The black pill button and dark stages, black in both themes |
| `--sg-track` | `#3a3934` | `#dedbd2` | Empty part of a bar, meter or the score arc |
| `--sg-heat-1` … `--sg-heat-5` | `#3a3412` `#605310` `#967f0e` `#c4a60c` `#ffd60a` | `#fff6cc` `#ffe98a` `#ffd500` `#e8b900` `#c99a00` | Derived. Heat-map steps, fewest to most (Opportunities map) |
| `--sg-heat-ink-low` / `--sg-heat-ink-high` | `#f2f0ea` / `#0b0b0a` | `#141412` / `#141412` | Derived. Count text on heat steps 1-2 / 3-5 (AA on every step) |
| `--sg-header-bg` | `rgba(11,11,10,.88)` | `rgba(255,255,255,.88)` | Top bar, with `blur(18px)` |
| `--sg-hover-wash` | `rgba(255,255,255,.025)` | `rgba(20,20,18,.03)` | Row hover |
| `--sg-scrim` | `rgba(0,0,0,.6)` | `rgba(20,20,18,.4)` | Behind a dialog |
| `--sg-dot-grid` | `url(/brand/signal/dot-grid.png)` | `none` | 22px dot tile behind the dark page (the file's App fill) |

### Lines

| Token | Dark | Light | Used for |
|---|---|---|---|
| `--ws-hairline`, `--ws-rule`, `--ws-rule-soft`, `--sg-line-sidebar`, `--sg-line-tab` | `#2a2925` | `#dedbd2` | Panel border, row dividers, sidebar/header edge, rule under tabs |
| `--ws-hairline-strong`, `--sg-line-soft`, `--sg-line-strong`, `--sg-line-control`, `--ws-btn-secondary-border` | `#3a3934` | `#d5d0c5` | Inputs, dropdowns, secondary buttons, chips, tags |
| `--sg-line-hover` | `#55534d` | `#bdb8aa` derived | Hover border |
| `--sg-line-selected` | `#77703d` | `#c7a424` | Border of a selected option card |
| `--sg-line-feature` | `#cbc7bb` | `#cbc7bb` | Divider on the feature card |
| `--sg-line-feature-border` | `#f2f0ea` | `#dedbd1` | Border of the feature card. The drop zone is a **dashed** 1px `--sg-line-feature` in both themes |

### Text

| Token | Dark | Light | Use |
|---|---|---|---|
| `--ws-ink`, `--sg-ink-strong` | `#f2f0ea` | `#141412` | Headings, names, values |
| `--sg-ink-secondary`, `--ws-btn-secondary-ink` | `#d6d3cb` | `#37362f` | Button and nav labels |
| `--ws-ink-60` | `#b9b6ae` | `#514f46` | Supporting lines |
| `--sg-ink-label`, `--sg-ink-muted`, `--ws-ink-45` | `#9a978f` | `#605e53` | Labels, overlines, captions. The quietest text allowed in new work |
| `--sg-ink-faint` | `#55534d` | `#55534d` | Only where the file draws it (fine captions, sub-labels). **2.6:1 on the dark ground: never for new text** |
| `--sg-ink-on-feature` / `-soft` | `#0b0b0a` / `#55534d` | `#141412` / `#55534d` | Text on the feature card |
| `--sg-ink-accent-on-feature` | `#806300` | `#806300` | Accent as text or icon on the feature card |
| `--ws-accent-ink`, `--sg-ink-on-accent` | `#0b0b0a` | `#141412` | Text on the yellow |
| `--sg-ink-on-inverse` | `#f2f0ea` | `#f2f0ea` | Text on the black pill |

### Accent

| Token | Dark | Light | Meaning |
|---|---|---|---|
| `--ws-accent` | `#ffd60a` | `#ffd500` | The fill: primary action, current selection, a title's last word (dark). One accent |
| `--ws-accent-text`, `--ws-eyebrow` | `#ffd60a` | `#806300` | The accent **as text** (links, eyebrows, the accent word of a title, focus ring). In light it is the dark gold, never the yellow |
| `--ws-accent-hover`, `--ws-accent-text-hover` | `#ffe142`, `#ffe142` derived | `#ffdf33`, `#6b5300` derived | Hover |
| `--ws-accent-tint` | `#332b0c` | `#fff0b2` | Accent-tinted fill (current row, selected chip) |
| `--ws-accent-tint-border` | `rgba(255,214,10,.36)` | `rgba(199,164,36,.36)` | Hairline on an accent-tinted surface |
| `--ws-btn-glow` | `none` | `none` | The primary button has **no glow** in v2 |

### Status

| Token | Value (both themes) | Meaning |
|---|---|---|
| `--sg-status-good` | `#269258` | Ready, strong, passed: the file's `status/good`. Score arc, bars, dots, "PASSED" |
| `--sg-status-average` | `#f5d448` | Needs work, review: the file's `status/average` |
| `--sg-status-poor` | `#d9897d` | Major revision, overlap risk; also the unread dot (`--sg-error-dot`) |
| `--ws-success-tint` / `--sg-success-line` / `--sg-success-soft` | dark `#222623` / `#454d47` / `#f2f3ef`; light `#eaf0ea` / `#c6d2c7` / `#304336` | The status pill: fill, 1px line, text |
| `--ws-success`, `--ws-amber` | `#269258`, `#f5d448` (light amber `#806300` as text) | Older names; use the `--sg-status-*` tokens for fills and marks |

Score colour is one map, `src/app/signal/band-colour.ts` (`BAND_COLOUR`): Ready green; Minor fixes and Revise yellow; Major revision red. The file draws three colours for four bands; the word beside the colour carries the difference. Use it for every score bar, arc and meter; do not colour a score any other way. On the feature card, numerals stay `--sg-ink-on-feature`; only the bar and arc take band colour.

Status is a word plus a dot or icon. Colour alone never carries meaning (yellow on white is 1.5:1).

### Gradients and imagery

No gradients on panels or buttons in v2. What remains: the workspace avatar (`145deg #7c68d8 to #b18be1`), the profile avatar (`145deg #c87656 to #734f43`), image scrims over creatives (`rgba(12,8,5,.4)`, drawn art, `sg-literal`), and the logo.

Logo: the mark's upper chevrons `--sg-logo-top` (`#ecebe7` dark, `#141412` light), the lower chevrons `#F5C400`; the Creos Labs wordmark is the brand pack's SVG drawn as a mask in `--sg-logo-wordmark` (`#f2f0ea` dark, `#38372f` light). Never recreate the wordmark in text.

## Typography

Typeface: the file draws **Helvetica Now Display** (Regular, Medium, Bold). The app loads `"Helvetica Neue", Helvetica, Arial, sans-serif` (`--sg-font`); the licensed font is not installed (D1). Weights 400, 500, 700 only.

**Display type is capitals.** Page titles, section headings, panel headings and a card's one feature title are `text-transform: uppercase` with tracking `-0.035em` (the file's -1.05px at 30px, -1.19px at 34px, -0.98px at 28px, -0.735px at 21px, -0.63px at 18px). Body titles inside a card stay sentence case (card title 16, item title 14). A page title's **last word is the accent** (`AccentTitle`, or `line2` of `PageHeader`); a one-word title stays plain.

Use roles as `font: var(--sg-type-<role>)`; set case and tracking beside it.

| Role | Token / size / weight | Case, tracking | Used for (frame) |
|---|---|---|---|
| greeting | 34 / 700 | CAPS -0.035em | Overview "GOOD MORNING, ALEX" (name in accent) |
| display | `--sg-type-display` 30 / 38 / 700 | CAPS -0.035em, accent last word | Page title (every screen), one per screen |
| report title | 28 / 700 | CAPS -0.035em | Analysis title in the report |
| tier | 21 / 27 / 700 | CAPS -0.035em | "STRONG PERFORMER" on the score card |
| section / panel heading | 18 to 20 / 24 / 700 (`--sg-type-heading` 16 in panels built on `PanelHead`) | CAPS -0.035em | "RECENT ANALYSES", "WORKSPACE PERFORMANCE", `PanelHead` titles |
| feature title | 16 to 23 / 700 | CAPS -0.035em | "DROP YOUR CREATIVE HERE", "HOW THE CUT HOLDS ATTENTION", "SAFE AREAS & CROP CHECKS" |
| title | `--sg-type-title` 20 / 29 / 700 | sentence, -0.5px | Item title (latest analysis name, library card name at 12) |
| card title | 16 / 700 | sentence | Integration name |
| item title | 13 to 14 / 700 | sentence | Finding title |
| title-lg, lede, field-lg, button-lg | 32 / 14 / 14 / 13 | sentence | Focused forms (setup, sign-in) |
| body-strong, body | 12 / 18 / 500, 400 | sentence | Names, reading text |
| label, control | 11 / 15, 16.5 / 500 (700 on yellow) | sentence | Form labels, buttons |
| caption, caption-strong | 10 / 15 / 400, 700 | sentence | Meta lines, table cells |
| micro | 9 / 13.5 / 400 | sentence | Fine print, kbd hints |
| overline | `--sg-type-overline` 9 / 13.5 / 700 | UPPER, 0.81px | Group labels, card kickers ("LATEST ANALYSIS") |
| eyebrow | `--sg-type-eyebrow` 8 / 12 / 700 | UPPER, 0.64 to 0.72px | Page eyebrow, column heads, "PRO PLAN", impact labels (0.65px) |
| platform mark label | 8 / 400 | UPPER, 1.5px | Platform name on a library preview |

Floor for new work: reading text 12px or more, secondary 10px or more; micro (9) and eyebrow (8) only for overlines, key hints and fine print; never 7. The file draws pill words and sub-labels at 7px (`Ready`, `Review`, "1080 x 1920"); approved screens keep them, new work uses `caption`. Numerals use tabular figures. Score numbers: 30 to 40px bold (arc), 23 to 25px (category cards).

## Spacing, size and radius

Scale: 4, 6, 8, 12, 16, 18, 24, 36, 48.

| Thing | Value | Token |
|---|---|---|
| Section title, feature card title | 700 18/24, capitals, -0.035em (added 2026-12-13 for the Outlier rebuild) | `--sg-type-section` |
| Score numeral on a score card | 700 40/44, tabular figures (added 2026-12-13) | `--sg-type-score` |
| Filter tabs radius | 6px (added 2026-12-13) | `--sg-radius-filter` |
| Repeated card radius (library, integration, post cards) | 11px (added 2026-12-13) | `--sg-radius-tile` |
| Sidebar | 248px, `--sg-surface-sidebar`, 1px right rule | `--sg-sidebar-w` |
| Header | 68px (56 under 760px) | `--sg-header-h` |
| Page padding | left 36, top 33, bottom 47, right 15 | `--sg-page-pad-*` |
| Panel padding | 18px (22 with a side column) | `--sg-panel-pad` |
| Nav row | 40px, 11px side padding, 11px icon gap, 18px icon | `--sg-nav-row-h` |
| Button, search | 36px | `--sg-control-h` |
| Field, dropdown | 38px | `--sg-field-h` |
| Theme control | two 28px segments in a 7px-radius hairline (36px on touch) | `app.module.css` `.themeToggle` |
| Wizard column | header 590px, stepper 470px, panel up to 930px | `--sg-focused-col`, `--sg-form-max` |

Radii: **999 (`--sg-radius-pill`): action buttons, dropdowns, status pills, theme chips, filter pills**; 12 panels, feature cards, tables; 11 library and integration cards; 9 stages, drop zone, thumbnails; 8 inset tables, nav rows, icon tiles; 7 (`--ws-radius-control`): inputs, search, the theme control; 6 filter tabs (All, Meta, TikTok); 5 PDF category cards; 4 kbd, tags.

## Effects and motion

- Panels are flat: hairline, no shadow, no gradient. Overlays use `--ws-shadow-pop`. No glow on buttons.
- The dark page carries the dot grid on the main column (`--sg-dot-grid`, 22px); the light page is plain.
- Focus: 2px `--ws-accent-text` outline, offset 2px.
- Motion: 150ms colour, opacity, transform only; reduced motion removes it.

## Contrast (computed)

Ratios on the dark / light panel. Text needs 4.5:1; marks need 3:1.

| Pair | Dark | Light |
|---|---|---|
| `--ws-ink` | 16.0 | 18.4 |
| `--ws-ink-60` | 9.0 | 8.2 |
| label / muted / ink-45 | 6.3 | 6.5 |
| `--sg-ink-faint` | **2.4** (file only) | 7.7 |
| accent as text | 13.0 (`#ffd60a`) | 5.7 (`#806300`) |
| status good as a mark | 4.6 | 3.9 |
| status average as a mark | 12.5 | **1.5** (a word and dot always travel with it) |
| text on the feature card: ink / soft / accent | 17.3 / 6.7 / 5.0 | 16.2 / 6.7 / 5.0 |
| text on yellow | 13.9 | 13.0 |
| text on the black pill | 17.3 | 17.3 |
| status pill text | 13.8 | 9.2 |

Faint ink is the only value that fails, and only on dark. Do not use it in new work.

## File-internal drift

The v2 frames are far more consistent than the earlier file: about twelve warm neutrals carry every role, and the Copy repaint left a handful of old cool greys in a few frames (`#23272d`, `#282c32`, `#313338`, `#393c40`, `#35383b`; the Technical tab's "Placement preview" panel). Those are leftovers, not tokens; use the token for the role. Some frames repeat copy that is illustrative ("Sample", "Demo", "Top 18%, 2,840 beauty creatives"): never build illustrative figures.
