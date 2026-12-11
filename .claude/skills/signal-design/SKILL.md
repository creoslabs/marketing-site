---
name: signal-design
description: The design system and design rules for Signal (Creos Labs' ad-creative scoring product). Use BEFORE designing, building or changing any Signal UI - a screen, component, layout, style, empty or error state, dialog, table, form, chart, or on-screen copy - in src/app/signal, src/components/signal, the Signal shell (src/components/app, data-product="signal"), the public sign-in, password-reset and invitation screens (src/components/auth, src/components/signal/auth), the Signal fixtures in src/app/qa, or the report PDF. Also use when asked to "match the Figma", add a feature that needs a new screen, or review UI for consistency. Gives the approved tokens, components, hierarchy, density, accessibility and responsive rules, the mandatory workflow, and what is still undecided.
---

# Signal design

Signal must feel **simple, professional, premium and intentional**. This skill is how that is kept true without a Figma mockup for every screen. It is extracted from the approved **Signal Design File (Copy)** (Figma `EoV0kvAbg4yKVxF58ad9e0`, a dark page and a light page) and the screens built from it. **The frame-to-route registry is `docs/signal-figma-registry.md`: read it to find the frame for a screen, and update it when a frame or route changes.** The earlier file `mFtNWiPtaZmsyctFe9MYSo` (cool graphite, accent `#f2dd55`) is superseded; its values survive only as history in `references/tokens.md`.

## 1. Authority, in order

1. **The approved Figma file** (dark and light pages) wins over everything, for the screens it draws: Overview, New analysis, Creative library (and mixed formats), Report (4 tabs and the five format variants), Integrations, First-time setup (4 steps), Compare (three frames), All workspaces, Client-facing shared report, Brand profile and the 3-page PDF. Its values are in `references/tokens.md` and `references/components.md` with node ids.
2. **This skill and its references** apply to everything the file does not draw (Settings, Compare, Insights, Brand profile, Opportunities, dialogs, empty/error/loading states, mobile). They extend the file's language; they do not replace it.
3. **The shared tokens** (`--ws-*`, `--sg-*` in `src/app/globals.css`) and **shared components** are the implementation of 1 and 2.
4. **Legacy code is evidence, not authority.** A pattern in old Signal code (Team, Compare, Insights, Brand, Opportunities, All workspaces, the shared `Chip`, `Alert`, `StatsRow`, `Segmented`) is not approved just because it exists. `references/discrepancies-and-open-decisions.md` lists what differs from the file.

Never change scoring, analysis, data, billing or entitlement behaviour as part of design work (PRODUCT.md). Never invent data, claims, benchmarks or percentages: real data only; where the product has none, leave it out.

## 2. Mandatory workflow (every UI change, every new feature)

1. **Consult.** Read this file, then the references your task touches (see the index at the end). Read PRODUCT.md.
2. **Find the closest approved pattern.** Name the screen or component it resembles (for example "a list of rows with status: Overview's Recent analyses table"; "a form in a panel: New analysis settings column"; "sectioned detail: Report tabs"). If you cannot name one, go to section 7.
3. **Decide the hierarchy before any code.** Write down: the screen's one purpose; its one focal point; the 2 to 4 things a person needs next; what is hidden until asked. If two things compete for attention, remove or demote one.
4. **Reuse.** Use the components in `references/components.md` and the tokens in `references/tokens.md`. No new colour, size, radius or shadow literals. If a needed value has no token, add the token first (section 6).
5. **Implement** in the established language: layout frame, type roles, spacing, states.
6. **Validate visually.** Add or update a dev-only fixture under `src/app/qa/` (404 in production, no Supabase needed), open it in the browser pane, and look at it at 1280 and 390 wide. Check dark mode (the only theme today) and, when light mode exists, light too. Compare against the closest approved screen side by side. Fix, then look again.
7. **Check** alignment to the page frame, type roles, spacing on the scale, responsiveness, density, focus states and contrast (`references/accessibility-and-responsive.md`), then run `npx tsc --noEmit`, `npx eslint <files>`, `npm run check:design` and the Playwright fixture spec.
8. **Report** any gap you hit (a missing component, an undecided rule) in `references/discrepancies-and-open-decisions.md` instead of leaving it only in chat.

## 3. Principles

- **One purpose, one focal point per screen.** The score and the creative carry the page; everything else supports them. A screen that needs a second headline is two screens.
- **Progressive disclosure.** Show the answer, then the evidence on request (a disclosure, a tab, a drawer). Simplify the interface, not the intelligence: detail moves behind a clear control, it is not deleted.
- **Say what the evidence supports and no more.** Missing scores read "Not scored", never 0. Limits are shown, not hidden. No decorative numbers.
- **Restraint over decoration.** Hairlines and spacing separate things, not boxes inside boxes. The accent yellow means "primary action or current selection", never ornament.
- **Consistency beats local cleverness.** A new pattern needs a reason the existing one cannot serve.

## 4. Rules

### Tokens and components
- Colours, sizes, radii, shadows and type come from tokens. In new or changed CSS there are **no** `#hex`, `rgb()` or `rgba()` literals (the `check:design` script fails on them) and no raw `font-size` pixel values: use `font: var(--sg-type-*)`.
- Reuse before building. Order of preference: (1) `src/components/signal/*` (Panel, Tabs, Field, Table, Pill); (2) shared `src/components/app/*` primitives that already match (Button, Avatar, PageHeader, AppMain, Switch, Disclosure, Modal, FilterMenu, Skeleton, UsageMeter); (3) a new component, added to `src/components/signal/` and documented in `references/components.md`.
- Do not use the shared `Chip`, `Alert`, `StatsRow`, `Segmented` or `EmptyState` large variants on Signal screens without reading their notes in `references/components.md`: they are legacy shapes that differ from the file.
- Icons are SVGs from `public/brand/signal/` or `src/components/app/icons.tsx`. **No emoji as icons or status.**
- CSS modules next to the screen hold layout only (grid, gap, flex, widths). Visual treatment (colour, border, radius, type) lives in tokens and shared components.

### Typography and hierarchy
- Use only the type roles in `references/tokens.md` (display, title, heading, body, body-strong, label, control, caption, micro, overline, eyebrow). One display heading per screen; one `heading` per panel.
- Sentence case everywhere except overlines and eyebrows (uppercase, tracked). US spelling on text the Figma file draws ("Analyze", "organize"); Australian English on text the product writes (PRODUCT.md).
- **Floor for new work:** primary reading text 12px or larger (`body`); secondary 10px or larger (`caption`); `micro` (9px) and `eyebrow` (8px) only for overlines, key hints and fine print. Never 7px. (The approved screens keep the file's 7 to 10px text exactly; that is accepted as drawn and is not a licence for new work. See open decision D3.)
- Text colour: `--ws-ink` for what to read, `--ws-ink-60` for supporting lines, `--sg-ink-label` for labels, `--sg-ink-muted` for the quietest text that must stay legible. Do not use `--ws-ink-45` for new text (4.0 to 4.3:1).

### Layout and alignment
- Everything sits in the page frame: sidebar 248px, header 68px, content padding 36px left, 33px top, 47px bottom, content left edge aligned across screens. Children of a screen align to the same left edge and the same column grid; nothing is centred by accident.
- One column of content up to the panel width; two columns only when the second is a supporting rail (as on Overview and the report). Wizard and form screens use a centred header column of 590px and a panel up to 930px.
- Spacing comes from the scale (4, 6, 8, 12, 16, 18, 24, 36, 48). Related things are closer together than unrelated things; a panel's inner padding is 18px (22px with a side column).
- Panels are the only container. **Do not nest a panel in a panel**; use a hairline divider or a tinted inset row.

### Information density
- A screen shows at most: one page header, one primary action (the shell's own "New analysis" button is global chrome and does not count), one tab strip or one filter row (not both), and the panels of its purpose. A panel shows at most one title, one supporting line and one action.
- Lists show what identifies and what decides (name, status, one or two facts, date). Everything else is in the detail.
- Do not repeat a fact on the same screen (a score in the header and again in a chip beside it). Do not add a badge, chip or count unless a person would act on it.
- Empty, loading and error states are part of the screen: each has a plain sentence, one next action, and no decoration.

### Accessibility, responsive, light and dark
- Details and tests: `references/accessibility-and-responsive.md`. Summary: visible 2px accent focus ring on everything interactive; status is a word (and icon), never colour alone; targets 36px desktop, 44px on touch; contrast AA for new text; reduced motion respected; keyboard order follows reading order; every control has an accessible name.
- Responsive: the breakpoint is 760px (sidebar becomes a drawer, header 56px, padding 16px, tables stack, two-column grids become one). The Figma file draws no mobile layouts; those rules are derived and logged as open decision D4.
- Light and dark: **both are approved**, drawn one-to-one in the file. `.ws.ws-signal` (dark, default) and `.ws.ws-signal[data-theme="light"]` define the same semantic names in `src/app/globals.css`; the theme is a cookie (`signal-theme`) set by the header sun/moon control. A screen uses token names only and is themed by construction: never write a hex, and never branch on the theme in a component. Verify every screen in both themes. The PDF stays a single light surface.

## 5. Approved and prohibited

**Approved:** the Signal shell; gradient panels with a 1px hairline and 12px radius; underline tabs; grid tables with an 8px overline header; pills with a word; yellow primary button with glow (one per view); secondary button (dark fill, hairline); 38px fields with a chevron select; stepper; platform option cards; score gauge and bar; disclosure rows; skeletons that match the final layout.

**Prohibited:** a second accent colour; gradients other than the file's (panel, plan block, avatar, page glow); drop shadows on panels (only overlays and the primary-button glow); coloured left borders as decoration; emoji icons; centred body text blocks longer than two lines; more than one primary button in a view; cards inside cards; badges that restate the title; icon tiles above every heading; tooltips as the only place information lives; hover-only controls without a keyboard or touch equivalent; text under 10px for anything but overlines, key hints and fine print; any literal colour or radius in new CSS; placeholder text as a label; new fonts; animation other than 150ms colour/opacity/transform transitions.

## 6. Adding to the system

- **New token:** add it to the `.ws.ws-signal` block in `src/app/globals.css` with a comment saying what it is for, add it to `references/tokens.md`, and only then use it. A value used once for one illustration may stay a literal with `/* sg-literal: <reason> */` beside it.
- **New component:** add it to `src/components/signal/`, built from tokens only, with a row in `references/components.md` (purpose, anatomy, dimensions, states, where it is used, which approved screen it mirrors).
- Do not edit `src/components/app/*` or the shared `.ws` block for a Signal-only need: they serve Outlier and `/workspace` too (see `SIGNAL_DESIGN_SYSTEM.md`, "Shared-component rule").
- Never "tidy" an approved screen's literals during unrelated work. Changing a Figma-exact value changes pixels; do it only when asked and with a before/after screenshot diff.

## 7. When the system has no answer

Do not invent a convention. Name the gap, pick the closest approved pattern, build it that way, and record the gap in `references/discrepancies-and-open-decisions.md` with a recommendation. If the gap would change how many screens look (a new component, a new rule), say so to the user in the same message you report the work.

## 8. Finish checklist

- [ ] One purpose, one focal point; nothing competes with it.
- [ ] Closest approved pattern named; components reused; no literals in new CSS.
- [ ] Type roles only; no text below the floor; sentence case; real data only.
- [ ] Aligned to the page frame and the shared left edge; spacing on the scale.
- [ ] Empty, loading, error and long-text states exist and look right.
- [ ] Looked at in the browser at 1280 and 390, dark theme; compared with the nearest approved screen.
- [ ] Focus ring, keyboard path, names, contrast, touch size checked.
- [ ] `tsc`, `eslint`, `npm run check:design`, fixture spec pass; no unrelated visual change (screenshot diff of untouched fixtures is zero).
- [ ] Gaps logged.

## Reference index

| File | Read when |
|---|---|
| `references/tokens.md` | Any colour, type, spacing, radius, layout or effect decision. Actual extracted values and Figma node ids. |
| `references/components.md` | Choosing or building a component. Dimensions, states, usage, examples, legacy warnings. |
| `references/layout-and-patterns.md` | Designing a screen: page frame, grids, screen archetypes, hierarchy and density rules, copy. |
| `references/accessibility-and-responsive.md` | Focus, contrast, targets, keyboard, motion, breakpoints, mobile behaviour, light/dark. |
| `references/discrepancies-and-open-decisions.md` | Where code differs from the file, file-internal inconsistencies, missing patterns, decisions the owner still owns. |
| `references/validation.md` | How the system was tested on screens with no mockup, and how to test the next one. |

Related: `PRODUCT.md` (product and principles), `SIGNAL_DESIGN_SYSTEM.md` (shared `.ws` system and the shared-component rule), `docs/signal-figma-removals.md` (what the file-matching build removed).
