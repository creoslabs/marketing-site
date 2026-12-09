# Signal UI migration: progress

Branch: `signal-ui-migration`. Audit: `SIGNAL_UI_MIGRATION_AUDIT.md`. Standing rules: no deploy, no merge to `main`, no scoring/prompt/schema/API/billing changes, no paid analyses, Australian English.

## Owner decisions (2026-12-09)

1. **Light mode:** not now. Dark-only; semantic token names kept so light can be added later.
2. **Automated testing:** approved. Dev-only: vitest, jsdom, Testing Library, Playwright (uses installed Chrome).
3. **`/workspace/*` pages:** in scope for visual consistency through a product-agnostic design system. Signal branding and layouts stay scoped to Signal. Outlier's product screens are not redesigned, and shared changes are tested against both.
4. **Screenshots:** I capture them with Playwright into `docs/ui-qa/<set>/<viewport>/`. Needs an authenticated session saved with `npm run test:e2e:auth` (owner signs in once; file is git-ignored).
5. Proceed without pausing for routine decisions; escalate architectural conflicts, destructive changes, security, large scope changes. No deploy without approval.

## Checklist

- [x] Phase 1: Application discovery and coverage audit (documents written; baseline recorded; screenshots not saved as files, see audit section 2)
- [~] Phase 2: Unified design system (tokens, focus, reduced motion, control primitives and tests done; remaining primitives move onto tokens screen by screen; Outlier/workspace visual comparison pending a saved session)
- [ ] Phase 3: Application shell and navigation
- [ ] Phase 4.1: All Workspaces
- [ ] Phase 4.2: Workspace Overview
- [ ] Phase 4.3: Creative Library
- [ ] Phase 4.4: New Analysis
- [ ] Phase 5.1: Shared report header
- [ ] Phase 5.2: Report Overview (partly done in the earlier QA pass; the brief's preview-left, score-right layout and inline-expanding recommendations are not yet done)
- [ ] Phase 5.3: Recommendations (partly done: worklist/detail, stable split, mobile list-to-detail; role selector relocation not yet checked)
- [ ] Phase 5.4: Strategy (partly done: structure first, selectable beats, momentum toggle, compact context and brand rows)
- [ ] Phase 5.5: Checks
- [ ] Phase 5.6: Evidence
- [ ] Phase 5.7: Report secondary workflows
- [ ] Phase 6.1: Compare
- [ ] Phase 6.2: Insights
- [ ] Phase 6.3: Creative Opportunities
- [ ] Phase 6.4: Competitor functionality (none exists in production: document as deferred)
- [ ] Phase 7: All remaining screens
- [ ] Phase 8: Responsive and accessibility
- [ ] Phase 9: Functional regression testing
- [ ] Phase 10: First visual audit
- [ ] Phase 10: Visual corrections
- [ ] Phase 10: Second visual audit
- [ ] Phase 11: Final coverage matrix
- [ ] Phase 11: Final documentation
- [ ] Phase 11: Owner review
- [ ] Production deployment: awaiting explicit owner approval

## Phase 1: Application discovery

- **Scope:** routes, shared components, prototype, baseline, coverage classification.
- **Tasks completed:** route inventory from `src/app`; component inventory; prototype views, modals and actions extracted; token and theme audit; classification of every route; prototype-only features listed; branch created.
- **Files affected:** `SIGNAL_UI_MIGRATION_AUDIT.md`, `SIGNAL_UI_MIGRATION_PROGRESS.md`.
- **Decisions made:** keep the Creos yellow and dark identity as canonical; translate the prototype's layout, density and component styling; do not copy its CSS, data or scoring; new tokens must be Signal-scoped.
- **Tests performed:** `tsc`, `eslint`, `next build` clean on the baseline tree. No test suite exists.
- **Outstanding:** baseline screenshots as files (limitation); the four decisions above; the prototype was read for structure and tokens, not yet screen by screen. Each screen's prototype detail is read when its phase starts.
- **Acceptance:** met for discovery and classification. The "baseline screenshots" deliverable is not met and is documented as a limitation.

## Already in the branch history before Phase 2 (report QA pass, committed by the owner as `b8158c5`)

Shared type roles (`report-type.ts`), fixed tab slots, scroll-to-top on view change, 24px report rhythm, Overview action rows and secondary inspect button, Recommendations 38/62 split and mobile list-to-detail, Strategy restructure (structure first, selectable beats, momentum toggle, compact context and brand rows). Verified by `tsc`, `eslint` and `next build` only. **Not visually verified.**

## Phase 2: Unified design system (in progress)

- **Scope:** product-agnostic tokens and shared primitives; test tooling.
- **Tasks completed:** dev-only test tooling (vitest, jsdom, Testing Library, Playwright with installed Chrome); `SIGNAL_DESIGN_SYSTEM.md`; additive tokens in the `.ws` block; one focus style, reduced-motion and 44px touch rules; Button, input, search, segmented control and switcher moved to the control radius/height tokens; card radius 12px.
- **Files affected:** `src/app/globals.css`, `src/components/app/app.module.css`, `package.json`, `vitest.config.ts`, `playwright.config.ts`, `e2e/*`, `src/components/app/ui.test.tsx`, `src/app/signal/report/[id]/report-nav.test.ts`, `.gitignore`, `SIGNAL_DESIGN_SYSTEM.md`.
- **Decisions made:** controls 8px radius, cards 12px, controls 36/32/44px; keep yellow, graphite and Helvetica; revertible from tokens (see design system doc).
- **Tests performed:** `npm test` 15 passing; `e2e/public.spec.ts` 6 passing on desktop; `tsc` and `next build` clean.
- **Outstanding:** visual check of Signal, Outlier and `/workspace` after the radius/height change (needs a saved session); the remaining shared primitives (cards, tables, modals, empty states, skeletons, toasts) still use literal values; before screenshots should be taken from commit `b8158c5` in a separate worktree, since this branch's CSS has already changed.
- **Added after the sign-in problem:** local `.env.local` holds placeholder Supabase values, so no signed-in session is possible on localhost. A development-only preview sheet (`/qa/design-system`, 404 in production) renders the shared primitives on the shared `.ws` surface with no session. `e2e/design-system.spec.ts` checks control heights (36px; 44px on touch), no horizontal overflow, and a visible 2px focus outline on desktop, tablet and mobile (3 passing), and saves screenshots to `docs/ui-qa/after/<viewport>/design-system.png`. The desktop screenshot was inspected: buttons, inputs, segmented control, switch, status badges, cards, alert, empty state and skeletons render correctly.
- **Still not verified:** Outlier and `/workspace` screens, and every real Signal screen (all need a session against real data).
- **Acceptance:** primitives verified visually on the preview sheet; real-screen verification pending.
