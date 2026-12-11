@AGENTS.md

# Frontend and design work

**Signal UI is governed by the project skill `signal-design`** (`.claude/skills/signal-design/SKILL.md`). For any change to what a person sees or touches in Signal - a screen, component, style, layout, empty/loading/error state, dialog, on-screen copy, the Signal shell, the report PDF, or a Signal fixture under `src/app/qa/` - invoke the skill first (`Skill` tool, `signal-design`) and follow its workflow:

1. Read the skill and the references your task touches (`tokens.md`, `components.md`, `layout-and-patterns.md`, `accessibility-and-responsive.md`).
2. Name the closest approved screen or component pattern.
3. Decide the information hierarchy (one purpose, one focal point, what is hidden until asked) before writing code.
4. Reuse `src/components/signal/*`, the shared primitives the skill lists as fitting, and design tokens (`--ws-*`, `--sg-*` in `src/app/globals.css`). No new colour literals, raw type sizes or radii: add a token first. `npm run check:design` fails on added colour literals.
5. Build it in the established language; add a dev-only fixture in `src/app/qa/` so it can be seen without Supabase.
6. Look at it in the browser pane at 1280 and 390 wide in **dark and light** (both approved; flip the header sun), side by side with the dark and light frames from `docs/signal-figma-registry.md`. Check alignment, type roles, spacing, responsiveness, density, focus and contrast.
7. Run `npx tsc --noEmit`, `npx eslint <files>`, `npm run check:design` and the fixture spec; confirm untouched screens did not change.
8. Log any missing pattern or undecided rule in `references/discrepancies-and-open-decisions.md`; do not invent a convention.

Precedence: the approved Signal Design File v2 (Figma `EoV0kvAbg4yKVxF58ad9e0`, dark page `0:1`, light page `2024:2`; frame registry in `docs/signal-figma-registry.md`) over the skill, the skill over the shared tokens, the tokens over legacy code. Legacy styling is not approved because it exists. Never change scoring, analysis, data, billing or entitlement behaviour as part of design work, and never invent data or claims (PRODUCT.md). Do not tidy an approved screen's Figma-exact values during unrelated work; changing them changes pixels and needs the owner's say.

Shared components (`src/components/app/*`, the `.ws` token block) also serve Outlier and `/workspace`: see `SIGNAL_DESIGN_SYSTEM.md`, "Shared-component rule", before editing them.
