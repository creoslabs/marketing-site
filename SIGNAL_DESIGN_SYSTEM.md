> **Status (2026-12-10).** Signal now has its own design system and project skill: `.claude/skills/signal-design/` (tokens, components, layout, accessibility, discrepancies, validation). It supersedes this file for anything Signal draws. The `--sg-*` tokens and the `.ws.ws-signal` palette in `src/app/globals.css` replace the values below for Signal (the Figma-derived graphite `#101112` and yellow `#f2dd55`; controls 7px; panels 12px with a gradient; Helvetica Now Display drawn in the file, Helvetica Neue loaded). The "Decisions in this phase" table and the heading roles below describe the earlier shared prototype and no longer apply to Signal; they still describe Outlier and `/workspace`. The "Shared-component rule" at the end still applies in full.

# Shared design system (Signal, Outlier and /workspace)

The file is named for the migration brief. The system itself is product-agnostic: every token and primitive below is shared by Signal, Outlier and the `/workspace` pages through the `.ws` scope. Signal-specific layouts and branding stay in Signal's own files.

Signal has two approved themes, dark (default) and light, from Signal Design File v2. They are two value sets for one set of semantic token names (`.ws.ws-signal` and `.ws.ws-signal[data-theme="light"]`); components never branch on the theme. The theme is the cookie `signal-theme`, set by the header sun/moon control.

## Where things live

| What | File |
|---|---|
| Tokens (colour, radius, control height, type scale, spacing, page frame, elevation, motion, focus, touch, reduced motion) | `src/app/globals.css`, `.ws` block |
| Primitives (Button, Chip, Card, Segmented, Switch, StatusBadge, Modal, filters, skeletons) | `src/components/app/ui.tsx`, `controls.tsx`, `modal.tsx`, `filter-menu.tsx`, `skeletons.tsx` and `app.module.css` |
| Report type roles (title, view, section, sub, body, meta, group) and spacing steps | `src/app/signal/report/[id]/report-type.ts` (Signal-only for now; promote when another product needs it) |

## Decisions in this phase

| Decision | Reason | How to revert |
|---|---|---|
| Controls (buttons, inputs, selects, segmented, header search, switcher) use an 8px radius instead of fully round | The prototype's flatter, more exact direction; "avoid excessive rounded shapes" | Set `--ws-radius-control: 999px` |
| Card radius 16px → 12px | Same | Set `--ws-radius: 16px` |
| Control height 36px (32px compact), 44px on touch devices | Prototype density; WCAG touch targets | `--ws-control-h`, `--ws-control-h-sm` |
| One focus treatment: 2px yellow outline, 2px offset, on every interactive element under `.ws` | Consistent keyboard focus across products | Remove the `.ws :focus-visible` rule |
| Reduced-motion rule disables animation and transitions under `.ws` | Accessibility | Remove the media block |
| Chips, switches and avatars stay round | They are marks, not controls | n/a |

The yellow `#ffd60a` accent, the graphite surfaces, the Helvetica stack and the semantic status colours are unchanged. The prototype's Inter font and white palette were not adopted.

## Tokens

- **Radius:** `--ws-radius` 12px (surfaces), `--ws-radius-sm` 8px (nested), `--ws-radius-control` 8px, `--ws-radius-control-inner` 6px.
- **Control height:** `--ws-control-h` 36px, `--ws-control-h-sm` 32px.
- **Type scale:** `--ws-text-xs` 12, `sm` 13, `md` 14, `lg` 16, `xl` 18, `2xl` 24, `3xl` 32; line heights `--ws-leading-tight` 1.25 and `--ws-leading-normal` 1.5.
- **Spacing:** `--ws-space-1..7` = 4, 8, 12, 16, 24, 32, 48.
- **Page frame:** `--ws-page-max` 1240px, `--ws-page-gutter` clamp(16px, 3.2vw, 40px).
- **Elevation:** `--ws-shadow-pop` for menus and dialogs only.
- **Motion:** `--ws-duration` 150ms, `--ws-ease` ease.
- **Existing colour tokens** (`--ws-ground`, `--ws-surface`, `--ws-ink*`, `--ws-hairline*`, `--ws-accent*`, `--ws-warn*`, status tints) are unchanged.

The new tokens are defined; most existing rules still use literal values and are moved onto the tokens screen by screen in later phases. That is deliberate: a bulk rewrite of ~2,000 lines of CSS at once would be unreviewable.

## Heading and text roles (report)

| Role | Size / line height / weight | Used for |
|---|---|---|
| title | 24 / 30 / 700 | The asset name |
| view | 24 / 32 / 700 | The heading of a view |
| section | 18 / 26 / 700 | A section inside a view |
| sub | 15 / 22 / 600 | Card and sub-section titles |
| body | 15 / 22 / 400 | Reading text |
| meta | 13 / 19 / 400, muted | Counts, dates, secondary lines |
| group | 13 / 19 / 600, muted | Row group labels |

## Tests

- `src/components/app/ui.test.tsx`: Button, Segmented, Switch and Chip behaviour without any product context.
- `src/app/signal/report/[id]/report-nav.test.ts`: report view addressing and legacy links.
- `e2e/public.spec.ts`: sign-in rendering, protected routes redirect, no horizontal overflow.

## Shared-component rule

Any change to `src/components/app/*` or the `.ws` block affects Signal, Outlier and `/workspace`. Before merging such a change: run `npm test`, `npx next build`, and (with a saved session) `npm run qa:shots`, then compare the Outlier and `/workspace` screenshots. As of this phase the Outlier and `/workspace` screens have **not** been visually compared; the changes were verified by type-check, build and unit tests only.
