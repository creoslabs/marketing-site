# Signal tokens

> **Current palette (Signal Design File (Copy), `EoV0kvAbg4yKVxF58ad9e0`).** The tables below were extracted from the earlier file (`mFtNWiPtaZmsyctFe9MYSo`) and describe the superseded cool-graphite palette; token NAMES and roles are unchanged, only values moved. The live values are the `.ws.ws-signal` (dark) and `.ws.ws-signal[data-theme="light"]` blocks in `src/app/globals.css`, each value commented with its role. Summary of the new system:
>
> | Role | Dark | Light |
> |---|---|---|
> | Ground `--ws-ground` | `#0b0b0a` | `#f5f4f0` |
> | Panel, sidebar, header | `#151513`, `#0b0b0a` | `#ffffff` |
> | Raised, control, table header | `#1c1b19` | `#eeece5` |
> | Hairline / strong line | `#2a2925` / `#3a3934` | `#dedbd2` / `#d5d0c5` |
> | Ink / secondary / label | `#f2f0ea` / `#b9b6ae` / `#9a978f` | `#141412` / `#514f46` / `#605e53` |
> | Accent (fill) | `#ffd60a` | `#ffd500` |
> | Accent as text | `#ffd60a` | `#806300` |
> | Accent tint / border | `#332b0c` / `#ffd60a5c` | `#fff0b2` / `#c7a4245c` |
> | Feature card (Overview "Latest analysis", workspace selector) | `#f2f0ea`, ink `#0b0b0a` | `#f2f0ea`, ink `#141412` |
> | Status good / average / poor | `#269258` / `#f5d448` / `#d9897d` | same |
> | Success pill text / border / fill | `#f2f3ef` / `#454d47` / `#222623` | `#304336` / `#c6d2c7` / `#eaf0ea` |
>
> The file draws small captions in `#55534d` (2.5:1 on the dark ground). That is `--sg-ink-faint`, used only where the file draws it; `--ws-ink-45` and `--sg-ink-muted` are AA-safe. The primary button has no glow (`--ws-btn-glow: none`) and panels are flat (no gradient). The dark page also carries a 22px dot grid (file asset `ae86c2c8864e2a65.png`, not yet built). Values marked "derived" in the CSS (hover steps) are not drawn in the file; they are logged in `discrepancies-and-open-decisions.md`.

Source of truth: the `.ws.ws-signal` block in `src/app/globals.css` (Signal's palette over the shared `.ws` tokens). Values below were extracted from the Signal Design File (Figma `mFtNWiPtaZmsyctFe9MYSo`) and checked against the built screens. Figma nodes: Overview `1:2352`, New analysis `1:3223`, Creative library `1:3735`, Report tabs `2:3171` `2:4047` `2:4923` `2:5799`, Integrations `5:186`, Onboarding `5:585` `5:600` `5:615` `5:630`, PDF `9:2` `9:47` `9:92`.

Two prefixes: `--ws-*` are shared by Signal, Outlier and `/workspace` (Signal overrides some); `--sg-*` exist only for Signal. In Signal code use whichever one names the thing; do not add a literal.

The file's own variables (`--sds-*`, "Corner/Medium", "Size/Caption 2") are a generic library default, not Signal tokens. The real values come from the frames.

## Colour

**Other products.** The `--sg-*` tokens are defined for every product: type, radius and layout are fixed; colours map to the product's own `--ws-*` palette in the shared `.ws` block (for example `--sg-surface-panel` is `--ws-surface`), and `.ws.ws-signal` replaces them with the values below. So `src/components/signal/*` renders correctly in `/workspace` and Outlier pages, in that product's palette. Use the primitives there; do not copy Signal's hex values.

### Surfaces (darkest to lightest)

| Token | Value | Used for | Seen in |
|---|---|---|---|
| `--ws-ground` / `--sg-surface-ground` | `#101112` | Page ground | all |
| `--sg-surface-sidebar` | `#131416` | Sidebar | 1:3227 |
| `--sg-surface-inset` | `#151618` | Wells inside a panel | |
| `--sg-surface-field` | `#171a1e` | Search field | 1:3352 |
| `--sg-surface-panel` | `#17191c` | Flat panel (New analysis panel) | 1:3410 |
| `--ws-card-bg` | `linear-gradient(154deg, #17191e 7.7%, #131519 92.3%)` | The standard panel. Panels that need another angle use `--sg-panel-start` / `--sg-panel-end` (Overview table uses 171deg) | Overview |
| `--sg-surface-raised` | `#1a1d21` | Rows, tiles and chips sitting on a panel | |
| `--sg-surface-tile` | `#191b1e` | Tiles | |
| `--sg-surface-control` | `#1b1d20` | Dropdowns, inputs, platform option cards | 1:3468 |
| `--sg-surface-hover` | `#20242a` | Hover | |
| `--sg-surface-active` | `#292d32` | Selected sidebar row | 1:3263 |
| `--ws-btn-secondary-bg` | `#181a1f` | Secondary button | 1:3421 |
| `--sg-header-bg` | `rgba(13,14,17,.88)` + `blur(18px)` | Top bar | 1:3351 |
| `--sg-hover-wash` | `rgba(255,255,255,.025)` | Row hover | |

Page glow: radial gradient `--sg-glow-page` (`rgba(242,221,85,.055)`) fading to 0, an ellipse 37.4vw by 393px at 65% / -106px, behind the page (the file's "App" fill).

### Lines

| Token | Value | Used for |
|---|---|---|
| `--ws-hairline` | `#303235` | The 1px border of panels, tables, secondary surfaces |
| `--ws-hairline-strong` | `#353940` | Stronger border (tags) |
| `--ws-rule` | `#272a30` | Divider between table rows |
| `--ws-rule-soft` | `#292c32` | Divider inside a panel |
| `--sg-line-soft` | `#30353b` | Soft borders |
| `--sg-line-strong` | `#353b43` | Borders on chips, tiles, cards |
| `--sg-line-hover` | `#4a4f58` | Hover border, dashed border |
| `--sg-line-sidebar` | `#22242a` | Sidebar and header edge |
| `--sg-line-control` | `#34373b` | Input and dropdown border |
| `--sg-line-tab` | `#292b2e` | Rule under tabs |
| `--ws-btn-secondary-border` | `#32353d` | Secondary button border |

### Text

| Token | Value | Contrast on panel | Use |
|---|---|---|---|
| `--sg-ink-strong` | `#f4f5f7` | 16:1 | Active nav, strong headings |
| `--ws-ink` | `#f3f5f7` | 16:1 | Headings, names, values |
| `--ws-ink-60` | `#a7b2be` | 8.2:1 | Supporting lines (secondary) |
| `--sg-ink-label` | `#a1acb9` | 7.6:1 | Labels, overlines, inactive tabs |
| `--sg-ink-muted` | `#858b94` | 5.1:1 (4.9:1 on raised and control surfaces) | The quietest text allowed in new work (passes AA) |
| `--ws-ink-45` | `#737985` | 4.0:1 | Only where the file draws it (tags, dates). Not for new text |
| `--ws-btn-secondary-ink` | `#c9cdd3` | | Secondary button text |
| `--ws-accent-ink` | `#151811` | | Text on yellow |

### Accent and status

| Token | Value | Meaning |
|---|---|---|
| `--ws-accent` | `#f2dd55` | Primary action, current selection, overline accent. One accent, nothing else is yellow |
| `--ws-accent-hover` | `#f6e67c` | Hover on the accent |
| `--ws-accent-tint` | `#302c1b` | Accent-tinted fill (pills, selected card uses `#252419` in the file) |
| `--ws-success` / `-tint` | `#71d2a4` / `#1c312a` | Strong, ready |
| `--ws-amber` / `-tint` | `#e9c271` / `#342c1b` | Opportunity, minor fixes, revise |
| `--ws-warn-text` / `-tint` | `#ff7a59` / `#1f1410` | Weak, major revision |
| `--ws-error` | `#f08a7c` | Errors and invalid fields |
| `--ws-neutral` | `#a8a59d` | Not applicable, unverified |
| `--sg-success-soft` | `#8eddb0` | Soft green borders and marks |
| `--sg-error-dot` | `#d9897d` | Unread mark on the bell |
| `--ws-btn-glow` | `0 0 12px rgba(185,242,124,.08)` | Glow on the primary button only |

Status is always paired with a word (and an icon where there is room). Colour alone never carries meaning.

Gradients that exist in the file: panel (`--ws-card-bg`), plan block (`161.8deg #222118 to #18191b`), workspace avatar (`145deg #7c68d8 to #b18be1`), profile avatar (`145deg #c87656 to #734f43`), page glow. No others.

## Typography

Typeface: the file draws **Helvetica Now Display** (Regular, Medium, Bold). The app loads `"Helvetica Neue", Helvetica, Arial, sans-serif` (`--sg-font`); Helvetica Now Display is a licensed font and is not installed (decision D1). Weights used: 400, 500, 700 only.

Use roles as `font: var(--sg-type-<role>)`; set tracking and case beside it.

| Role | Token | Size / line / weight | Tracking | Case | Used for | Figma |
|---|---|---|---|---|---|---|
| display | `--sg-type-display` | 30 / 38 / 700 | -0.8px (`--sg-tracking-display`) | sentence | Page title. One per screen | 1:3384 |
| title | `--sg-type-title` | 20 / 29 / 700 | -0.5px | sentence | Item title (latest analysis, report title) | Overview |
| heading | `--sg-type-heading` | 16 / 22 / 700 | 0 | sentence | Panel title, empty-state title | 1:3417 |
| (section) | `font: 700 18px/24px`, -0.4px | 18 / 24 / 700 | -0.4px | sentence | Section title on Overview ("Recent analyses"). Reserved for page sections; no token yet (see D6) | Overview |
| title-lg | `--sg-type-title-lg` | 32 / 40 / 700 | 0 | sentence | Title of a focused form screen (setup, sign-in, invitations). Use instead of `display` there | Onboarding `5:585` |
| lede | `--sg-type-lede` | 14 / 22 / 400 | 0 | sentence | The one sentence under a focused-form title; result messages | Onboarding |
| field-lg | `--sg-type-field-lg` | 14 / 21 / 400 | 0 | sentence | Text inside large fields (12px padding) | Onboarding |
| button-lg | `--sg-type-button-lg` | 13 / 20 / 700 | 0 | sentence | Large button text (12px 15px padding) | Onboarding |
| body-strong | `--sg-type-body-strong` | 12 / 18 / 500 | 0 | sentence | Names, nav labels, tabs | 1:3243 |
| body | `--sg-type-body` | 12 / 18 / 400 | 0 | sentence | Reading text, nav, field text | 1:3261 |
| label | `--sg-type-label` | 11 / 15 / 500 | 0 | sentence | Form labels | 1:3436 |
| control | `--sg-type-control` | 11 / 16.5 / 500 (700 on yellow) | 0 | sentence | Buttons | 1:3422 |
| caption | `--sg-type-caption` | 10 / 15 / 400 | 0 | sentence | Meta lines, table cells, hints | 1:3246 |
| caption-strong | `--sg-type-caption-strong` | 10 / 15 / 700 | 0 | sentence | Step labels, counts | 1:3396 |
| micro | `--sg-type-micro` | 9 / 13.5 / 400 | 0 | sentence | Fine print, kbd hints, usage note | 1:3328 |
| overline | `--sg-type-overline` | 9 / 13.5 / 700 | 0.7 to 1.2px (`--sg-tracking-overline` 1px) | UPPER | Group labels, card titles | 1:3254 |
| eyebrow | `--sg-type-eyebrow` | 8 / 12 / 700 | 1 to 1.3px | UPPER | Page eyebrow (accent), column heads, "PRO PLAN" | 1:3382 |

Also in the file and not given roles because new work should not use them: 7/10.5 (platform sub-label, callout body), 8px body text in the callout. Numerals: score numbers use tabular figures.

Large numerals: score gauge number 30 to 40px bold on Overview and the report (built per screen; D6).

## Spacing, size and radius

Spacing scale (use these): 4, 6, 8, 12, 16, 18, 24, 36, 48. Shared `--ws-space-1..7` = 4, 8, 12, 16, 24, 32, 48.

| Thing | Value | Token |
|---|---|---|
| Sidebar width | 248px | `--sg-sidebar-w` |
| Header height | 68px (56px under 760px) | `--sg-header-h` |
| Page padding | left 36, top 33, bottom 47, right 15 (36 on screens that opt in with `data-appbar="inset"`; 8 on the report) | `--sg-page-pad-x/-top/-bottom` |
| Panel padding | 18px (22px with a side column) | `--sg-panel-pad` |
| Nav row | 40px high, 11px side padding, 11px icon gap, 18px icon | `--sg-nav-row-h` |
| Button / search | 36px high | `--sg-control-h` |
| Field / dropdown | 38px high | `--sg-field-h` |
| Table row | 65px (thumbnail rows), 56px (text rows); header 38px; padding 8 17; column gap 18 | |
| Wizard header column | 590px; stepper 470px; form panel max 930px | `--sg-focused-col`, `--sg-form-max` |

Radii: 4 (`--sg-radius-xs`, kbd, tag), 7 (`--ws-radius-control`, buttons, fields, search, option cards), 8 (`--sg-radius-item`, nav rows, icon tiles), 9 (`--sg-radius-inset`, drop zone, thumbnails), 10 (`--sg-radius-card`, workspace tile, plan block), 12 (`--sg-radius-panel`, panels, tables), 999 (`--sg-radius-round`, pills, avatars, stepper dots).

## Effects and motion

- Elevation: panels are flat (hairline, no shadow). Overlays use `--ws-shadow-pop`. The only glow is `--ws-btn-glow` on the primary button.
- Focus: `.ws :focus-visible` is a 2px outline in `--ws-accent-text`, offset 2px (negative offset inside clipped rows).
- Motion: `--ws-duration` 150ms, `--ws-ease` ease; colour, opacity and transform only. `prefers-reduced-motion` removes it.

## Light mode

Not designed. The file draws a light/dark toggle (node 1:3362) with dark selected and no light frames. Tokens are semantic so a light palette can be added in one block; none is defined (decision D2).

## File-internal drift (do not copy; use the canonical value in new work)

The built screens copy the file exactly, and the file uses many near-identical greys. Approved screens keep them; new work uses the canonical token.

| Cluster | Values seen | Canonical for new work |
|---|---|---|
| Near-white text | `#f3f5f7` `#f4f5f7` | `--ws-ink` (body), `--sg-ink-strong` (active) |
| Secondary text | `#a7b2be` `#a6b0bc` `#a5b0bc` `#a4aeba` `#a3adb8` `#acb6c1` `#aeb4bd` `#b3bcc6` `#b6c0cb` `#b9c2cc` `#afb4bd` `#b4b8bd` `#c4c8cd` `#cdd0d5` `#d4d8de` | `--ws-ink-60` |
| Label text | `#a1acb9` `#9aa0aa` `#95a1ae` `#969c9f` | `--sg-ink-label` |
| Muted text | `#858b94` `#898f99` `#808690` `#7b818b` `#777d85` `#777e88` `#737985` `#737984` `#727984` `#747b84` `#717780` `#707680` | `--sg-ink-muted` (new) / `--ws-ink-45` (file) |
| Faint text | `#6f747c` `#6e747e` `#696f79` `#666c74` `#646b75` `#626870` `#60666f` `#5f656e` `#555b64` | none: do not use for new text (under 4:1) |
| Borders | `#303235` `#30343a` `#30353b` `#32353d` `#353940` `#353b43` `#363c44` `#34373b` `#393c40` | `--ws-hairline`, `--sg-line-strong` |
| Panel fills | `#17191c` `#17191e` `#171a1e` `#181a1f` `#191b1e` `#1a1d21` `#1b1d20` `#1b1e23` | the surface ladder above |

Consolidating these changes pixels slightly and needs the owner's sign-off (decision D5).

- `--sg-scrim` (`rgba(0,0,0,.6)`): the layer behind a dialog. Added 2026-12-10.
