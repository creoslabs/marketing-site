---
name: signal-design
description: The design system and design rules for Signal (Creos Labs' ad-creative scoring product), v2: dark and light themes. Use BEFORE designing, building or changing any Signal UI - a screen, component, layout, style, empty or error state, dialog, table, form, chart, or on-screen copy - in src/app/signal, src/components/signal, the Signal shell (src/components/app, data-product="signal"), the public sign-in, password-reset and invitation screens (src/components/auth, src/components/signal/auth), the Signal fixtures in src/app/qa, or the report PDF. Also use when asked to "match the Figma", add a feature that needs a new screen, switch or check a theme, or review UI for consistency. Gives the approved tokens for both themes, the cream feature card, capitals type, hierarchy, density, accessibility and responsive rules, the mandatory workflow, and what is still undecided.
---

# Signal design (v2)

Signal must feel **simple, professional, premium and intentional**. This skill is how that is kept true without a Figma mockup for every screen. It is extracted from the approved **Signal Design File v2** (Figma `EoV0kvAbg4yKVxF58ad9e0`: page `0:1` dark mode, page `2024:2` light mode, the same 24 frames drawn twice) and the screens built from it. **The frame-to-route registry is `docs/signal-figma-registry.md`: read it to find the frame for a screen, and update it when a frame or route changes.** The earlier file `mFtNWiPtaZmsyctFe9MYSo` (cool graphite, accent `#f2dd55`, dark only) is superseded; none of its values apply.

## 1. Authority, in order

1. **The approved Figma file** (dark and light pages) wins over everything, for the screens it draws: Overview, New analysis, Creative library (and mixed formats), Report (4 tabs and the five format variants), Integrations, First-time setup (4 steps), Compare (three frames), All workspaces, Client-facing shared report, Brand profile, and the 3-page PDF.
2. **This skill and its references** apply to everything the file does not draw (Settings, Insights, Opportunities, dialogs, empty/error/loading states, mobile). They extend the file's language; they do not replace it.
3. **The shared tokens** (`--ws-*`, `--sg-*` in `src/app/globals.css`) and **shared components** are the implementation of 1 and 2.
4. **Legacy code is evidence, not authority.** A pattern in old Signal code is not approved because it exists. `references/discrepancies-and-open-decisions.md` lists what differs from the file.

A frame draws a **look**, usually with illustrative sample data. Where a frame and the real product disagree on function (a read-only brand summary against a brand editor, four invented category scores against the real ones), keep the function and apply the look. Never build illustrative figures, "Sample" or "Demo" labels, or categories the product does not score.

Never change scoring, analysis, data, billing or entitlement behaviour as part of design work (PRODUCT.md). Never invent data, claims, benchmarks or percentages: real data only; where the product has none, leave it out.

## 2. Mandatory workflow (every UI change, every new feature)

1. **Consult.** Read this file, then the references your task touches (index at the end). Read PRODUCT.md and the registry.
2. **Find the closest approved pattern.** Name the frame or component it resembles ("a list of rows with status: Overview's Recent analyses"; "the main object of the screen: the cream feature card"; "a form in a panel: New analysis settings"). If you cannot name one, go to section 7.
3. **Decide the hierarchy before any code.** Write down: the screen's one purpose; its one focal point; the 2 to 4 things a person needs next; what is hidden until asked. If two things compete for attention, remove or demote one.
4. **Reuse.** Use the components in `references/components.md` and the tokens in `references/tokens.md`. No new colour, size, radius or shadow literals. If a needed value has no token, add it **to both themes** first (section 6).
5. **Implement** in the established language: layout frame, type roles, capitals titles, spacing, states.
6. **Validate visually in both themes.** Add or update a dev-only fixture under `src/app/qa/` (404 in production, no Supabase needed). Open it in the browser pane at the frame's width, then at 1280 and 390. **Check dark, then click the header sun to check light.** Put the frame screenshot (`get_screenshot` on the dark and light node ids from the registry) beside yours; compare alignment, type, colour roles, radii, density, focus and contrast. Fix, then look again.
7. **Check**: `npx tsc --noEmit`, `npx eslint <files>`, `npm run check:design`, the Playwright fixture specs; confirm untouched screens did not change.
8. **Report** any gap (a missing component, an undecided rule, a frame the product cannot honour) in `references/discrepancies-and-open-decisions.md` instead of leaving it only in chat. Update the registry's status table.

## 3. Principles

- **One purpose, one focal point per screen.** The score and the creative carry the page; everything else supports them. A screen that needs a second headline is two screens.
- **The cream card is the focal point.** One feature card holds the screen's main object (section 4). The rest of the screen is quiet panels and ink.
- **Progressive disclosure.** Show the answer, then the evidence on request. Simplify the interface, not the intelligence: detail moves behind a clear control, it is not deleted.
- **Say what the evidence supports and no more.** Missing scores read "Not scored", never 0. Limits are shown, not hidden. No decorative numbers.
- **Restraint over decoration.** Hairlines and spacing separate things. The accent yellow means "primary action, current selection, or a title's last word", never ornament.
- **Consistency beats local cleverness.** A new pattern needs a reason the existing one cannot serve.
- **Both themes are one design.** A screen that only looks right in dark is unfinished.

## 4. Rules

### Themes, tokens and components
- **Colour comes from tokens only, so a screen is themed by construction.** `.ws.ws-signal` (dark, default) and `.ws.ws-signal[data-theme="light"]` define the same names. Never write `#hex`, `rgb()` or `rgba()` in new or changed CSS (`check:design` fails on it), never `#fff`/`#000`, and never branch on the theme in a component or CSS. A one-off illustration colour carries `sg-literal: <reason>`.
- The theme is a cookie (`signal-theme`) the server reads and the header control (`ThemeToggle`) writes. Do not add another way to set it.
- **The accent has two forms.** `--ws-accent` is the fill (buttons, tints). `--ws-accent-text` is the accent as text (links, eyebrows, the title's last word, the focus ring): yellow in dark, dark gold `#806300` in light. Never set text in `--ws-accent` on a light surface.
- Reuse before building. Order: (1) `src/components/signal/*`; (2) shared `src/components/app/*` primitives that match (Button, Avatar, PageHeader, AppMain, Switch, Disclosure, Modal, FilterMenu, Skeleton, UsageMeter); (3) a new component, added to `src/components/signal/` and documented.
- Do not use shared `Chip`, `Alert`, `StatsRow`, `Segmented` or `EmptyState` large variants on Signal screens without reading their notes in `references/components.md`.
- Icons are SVGs from `public/brand/signal/` or `src/components/app/icons.tsx`. A one-colour icon that must take a tile or theme colour is drawn as a CSS mask in `currentColor`. **No emoji as icons or status.**
- CSS modules next to the screen hold layout only (grid, gap, flex, widths). Visual treatment lives in tokens and shared components.
- Do not edit `src/components/app/*` or the shared `.ws` block for a Signal-only need; they serve Outlier and `/workspace` too (see `SIGNAL_DESIGN_SYSTEM.md`). Signal's shell rules are scoped `.shell[data-skin="signal"]`.

### The cream feature card
- One feature card holds the screen's main object: the latest analysis, the drop zone, the score card, a review panel, a creative in Compare, a stat. It is `--sg-surface-feature` (`#f2f0ea` dark, `#ece9e0` light). **Repeated cards** (library, integrations) use `--sg-surface-feature-card` (cream on dark, white on light); the workspace selector is `--sg-surface-selector`; inset rows are `--sg-surface-feature-inset` and `-row`. Text on all of them uses the same re-pointed `--sg-ink-on-feature` tokens.
- Build it by **re-pointing tokens on the card's own class** (`--ws-ink: var(--sg-ink-on-feature)` and so on, recipe in `references/components.md`), not by colouring each child. Buttons inside it are the black pill (`--sg-surface-inverse`); chips and tracks are `--sg-surface-feature-chip`.
- One or two per screen; never nested; surrounding panels stay `--sg-surface-panel`.

### Typography and hierarchy
- **Display type is capitals.** Page titles, section headings, panel headings and a card's one feature title are `text-transform: uppercase` with letter-spacing `-0.035em`. **A page title's last word is the accent** (`AccentTitle`, or `line2` in `PageHeader`); one-word titles stay plain. Titles inside a card body (card title 16, item title 14) stay sentence case. Roles and sizes: `references/tokens.md`.
- One display heading per screen; one `heading` per panel.
- Sentence case everywhere else except overlines and eyebrows (uppercase, tracked). US spelling on text the Figma file draws ("Analyze", "organize"); Australian English on text the product writes (PRODUCT.md).
- **Floor for new work:** reading text 12px or more, secondary 10px or more; `micro` (9) and `eyebrow` (8) only for overlines, key hints and fine print; never 7. (The approved screens keep the file's 7 to 10px text exactly, accepted as drawn; D3.)
- Text colour: `--ws-ink` to read, `--ws-ink-60` for supporting lines, `--sg-ink-label` for labels, `--sg-ink-muted` for the quietest text that must stay legible. `--sg-ink-faint` and `--ws-ink-45`'s old role are for the file's own fine print only; never for new text (faint is 2.4:1 on dark).

### Shape and controls
- **Action buttons, dropdowns, status pills and filter pills are pills** (`--sg-radius-pill`, 999). Inputs and search are 7px; panels and feature cards 12; library and integration cards 11; stages, the drop zone and thumbnails 9; filter tabs 6; kbd and tags 4.
- The primary button is flat yellow: **no glow**. One primary per view. Secondary is the raised surface with a hairline. On a feature card the action is the black pill.
- Panels are flat: hairline, no shadow, no gradient, in both themes.

### Score and status
- **A score takes its band's colour from one map** (`BAND_COLOUR`, `src/app/signal/band-colour.ts`): Ready green, Minor fixes and Revise yellow, Major revision red. Use it for every bar, arc and meter. On a feature card the numeral stays ink; the bar and arc carry the colour.
- **Status is one quiet pill**: tinted fill, 1px line, a word, and a dot that carries the state. Colour alone never carries meaning (yellow on white is 1.5:1).
- Creative previews are shown **at their own ratio, uncropped**, on a dark stage (library cards, Compare, the report hero). Never crop a creative to fill a box.

### Layout and alignment
- Everything sits in the page frame: sidebar 248px, header 68px, content padding 36px left, 33px top, 47px bottom, content left edge aligned across screens. Children align to the same left edge and column grid.
- One column of content up to the panel width; two columns only when the second is a supporting rail. Wizard and form screens use a centred header column of 590px and a panel up to 930px.
- Spacing from the scale (4, 6, 8, 12, 16, 18, 24, 36, 48). A panel's inner padding is 18px (22px with a side column).
- Panels are the only container. **Do not nest a panel in a panel** (the feature card's inset rows and chips are the exception: tinted rows, not boxes).

### Information density
- A screen shows at most: one page header, one primary action (the shell's "New analysis" is global chrome and does not count), one tab strip or one filter row (not both), and the panels of its purpose. A panel shows at most one title, one supporting line and one action.
- Lists show what identifies and what decides (name, status, one or two facts, date). Do not repeat a fact on the same screen. Do not add a badge, chip or count unless a person would act on it.
- Empty, loading and error states are part of the screen: a plain sentence, one next action, no decoration.

### Accessibility, responsive, themes
- Details and tests: `references/accessibility-and-responsive.md`. Summary: visible 2px accent focus ring (dark gold in light); status is a word plus a dot or icon; targets 36px desktop, 44px on touch; AA contrast for new text **in both themes**; reduced motion respected; keyboard order follows reading order; every control has an accessible name.
- Responsive: the breakpoint is 760px (sidebar becomes a drawer, header 56px, padding 16px, tables stack, two-column grids become one). The file draws no mobile layouts; those rules are derived (D4). The report preview and Compare stages go full width on phones.

## 5. Approved and prohibited

**Approved:** the Signal shell (cream workspace selector, accent-outlined current row, flat plan block, sun/moon control); flat panels with a 1px hairline and 12px radius; the cream feature card; capitals titles with an accent last word; underline tabs; grid tables with an 8px overline header; dot status pills; flat yellow pill button (one per view); black pill on a feature card; secondary pill (raised fill, hairline); 38px fields with a chevron select; stepper; platform option cards; score arc and band-coloured bars; native-ratio previews on dark stages; disclosure rows; skeletons that match the final layout.

**Prohibited:** a second accent colour; gradients other than the avatars and the creative scrims; drop shadows on panels (only overlays); a glow on any button; coloured left borders as decoration; emoji icons; centred body text blocks longer than two lines; more than one primary button in a view; cards inside cards; badges that restate the title; icon tiles above every heading; tooltips as the only place information lives; hover-only controls without a keyboard or touch equivalent; text under 10px for anything but overlines, key hints and fine print; any literal colour or radius in new CSS; **any colour value used in one theme and not defined in the other**; text in `--ws-accent` on a light surface; cropping a creative to fill a box; placeholder text as a label; new fonts; animation other than 150ms colour/opacity/transform transitions; illustrative figures or "Sample" labels from a frame.

## 6. Adding to the system

- **New token:** add it to **both** the `.ws.ws-signal` block and the `[data-theme="light"]` block in `src/app/globals.css` (the same name, each theme's value, a comment saying what it is for), add it to `references/tokens.md`, and only then use it. A value not drawn in the file (a hover step) is marked "derived" in the CSS comment and logged. A value used once for one illustration may stay a literal with `/* sg-literal: <reason> */`.
- **New component:** add it to `src/components/signal/`, built from tokens only, with a row in `references/components.md` (purpose, anatomy, dimensions, states, where it is used, which frame it mirrors). Check it in both themes.
- Never "tidy" an approved screen's values during unrelated work. Changing a Figma-exact value changes pixels; do it only when asked, with a before and after.

## 7. When the system has no answer

Do not invent a convention. Name the gap, pick the closest approved pattern, build it that way, and record the gap in `references/discrepancies-and-open-decisions.md` with a recommendation. If the gap would change how many screens look (a new component, a new rule), say so to the user in the same message you report the work.

## 8. Finish checklist

- [ ] One purpose, one focal point (the feature card where it applies); nothing competes with it.
- [ ] Closest frame named; components reused; no literals in new CSS; new tokens exist in both themes.
- [ ] Titles in capitals with the accent last word; type roles only; nothing below the floor; real data only.
- [ ] Pills for actions and dropdowns; flat primary, one per view; scores take band colour; previews uncropped.
- [ ] Aligned to the page frame and the shared left edge; spacing on the scale.
- [ ] Empty, loading, error and long-text states exist and look right.
- [ ] Looked at in the browser, **dark and light**, at the frame's width, 1280 and 390, beside the dark and light frames.
- [ ] Focus ring, keyboard path, names, contrast (both themes), touch size checked.
- [ ] `tsc`, `eslint`, `npm run check:design`, fixture specs pass; untouched screens unchanged.
- [ ] Gaps logged; registry status updated.

## Reference index

| File | Read when |
|---|---|
| `references/tokens.md` | Any colour, type, spacing, radius, layout or effect decision. Both themes' values, type roles, contrast. |
| `references/components.md` | Choosing or building a component or screen pattern. The feature-card recipe, dimensions, states, legacy warnings. |
| `references/layout-and-patterns.md` | Designing a screen: page frame, grids, archetypes, hierarchy and density, copy. |
| `references/accessibility-and-responsive.md` | Focus, contrast in both themes, targets, keyboard, motion, breakpoints, mobile, the theme mechanism. |
| `references/discrepancies-and-open-decisions.md` | Where code differs from the file, frames the product cannot honour, derived values, decisions the owner still owns. |
| `references/validation.md` | How the system was tested, and how to test the next screen in both themes. |

Related: `docs/signal-figma-registry.md` (frames, routes, rebuild status), `PRODUCT.md` (product and principles), `SIGNAL_DESIGN_SYSTEM.md` (shared `.ws` system and the shared-component rule), `docs/signal-figma-removals.md`.
