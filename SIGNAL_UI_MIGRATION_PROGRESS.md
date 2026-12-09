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
- [~] Phase 3: Application shell and navigation (sidebar regrouped, mobile workspace label; verified on the shell fixture only)
- [ ] Phase 4.1: All Workspaces
- [ ] Phase 4.2: Workspace Overview
- [ ] Phase 4.3: Creative Library
- [ ] Phase 4.4: New Analysis
- [ ] Phase 5.1: Shared report header
- [ ] Phase 5.2: Report Overview (partly done in the earlier QA pass; the brief's preview-left, score-right layout and inline-expanding recommendations are not yet done)
- [ ] Phase 5.3: Recommendations (partly done: worklist/detail, stable split, mobile list-to-detail; role selector relocation not yet checked)
- [ ] Phase 5.4: Strategy (partly done: structure first, selectable beats, momentum toggle, compact context and brand rows)
- [x] Phase 5.5: Checks (verified on the fixture; static report changed identically but not visually checked)
- [~] Phase 5.6: Evidence (keyboard help into a disclosure, safe zone off by default, observation labels; viewer/list split already stable)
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

## Report fixture (development only) and what it found

- **Added:** `/qa/report` renders the real `VideoReport` on synthetic data (a made-up 60-second video run through the real assessment, summary and recommendation code; 404 in production). `e2e/report-fixture.spec.ts` checks each view for horizontal overflow and tab-width stability on desktop, tablet and mobile (3 passing) and saves screenshots to `docs/ui-qa/after/<viewport>/fixture-report/`. The fixture is not production data and proves nothing about any real creative or score.
- **Visually inspected on desktop:** Overview, Recommendations, Strategy, Checks, Evidence. Tablet and mobile screenshots were captured but not yet looked at.
- **Fixed from what the fixture showed:**
  - Mobile tab widths shifted by a few pixels (tabs were shrinking): fixed with `flex: none`.
  - The role selector ("View for") sat permanently in the Recommendations toolbar: now a disclosure ("Brief for a specific role"); behaviour unchanged.
  - Strategy drew an empty ruled block when there was no context or brand card: hidden when empty.
  - Safe-zone overlay defaulted to on in Evidence: now off (no stored preference exists).
  - **Finding labels:** a finding for a check the engine had set aside as not applicable (or unverified, or not Strong) was labelled "Strength" with a tick, while its text said the opposite (for example "No text appears in the first seconds" shown as a Strength). New `finding-outcome.ts` labels those "Observation" and keeps "Strength" for Strong/Pass checks only. Display only: scoring, findings text and `reconcileFailure` are unchanged. 6 unit tests. This is the likely cause of the 0:11 and 0:08 mismatches in the QA brief; the real report should be rechecked once a session is available.
- **Done (5.2):** Overview recommendations are collapsed rows that expand inline to show the recommended change, with a link to the full recommendation; resolved and dismissed items no longer count as outstanding priorities. Recommendation status moved up into the report so the Overview, the Recommendations view and the review count agree and a change survives switching tabs (previously the view re-read stale server data when remounted). Tested on three viewports.
- **Done (responsive):** tabs fit a 390px viewport (clamped padding and size, active tab scrolled into view); the recommendation list uses the full width below 900px. Tablet and mobile screenshots of the fixture were viewed.
- **Still open from the brief:** Overview right column stops short of the header's right edge; beat tiles for strong beats use the paper fill and look heavy.

## Phase 3 (in progress), Phase 5.5 and 5.6 changes

- **Shell fixture:** `/qa/shell` (development only) wraps the report fixture in the real `SignalChrome` with made-up workspace and usage data. `e2e/shell-fixture.spec.ts` checks overflow, that every Signal destination is still reachable from the sidebar (desktop), and saves screenshots.
- **Navigation:** primary "Workspace" group is now Overview, Creative library, Insights (the prototype's three). Comparisons, Creative opportunities and Brand profile moved to a "Workspace tools" group; Organisation group unchanged. All routes unchanged. Comparisons is also reached from library selection, the report and revision history. Brand profile and Opportunities have no other entry point yet, so they stay in the sidebar until a workspace settings page exists.
- **Mobile:** the top bar now shows the workspace name (new optional `contextLabel` on the shared `AppShell`; Outlier does not pass it, so is unchanged).
- **Checks (5.5):** one toolbar for analysis view and placement; summary then the checks list (defaults to "Needs improvement"); technical requirements collapsed unless one failed, with its summary line still visible; weighting is shown beside the score only when a non-standard weighting qualifies it, otherwise it and the category bars sit under "How scoring works". Disclosures show a "Show" cue.
- **Not done in Phase 3:** the prototype's "Workspace settings" footer area and a unified settings page; consolidating Organisation items; the organisation/workspace separation beyond the existing sidebar sections.
- **Verification status:** type-check, lint, production build clean; 21 unit tests and 37 browser tests passing (5 skipped by design: desktop-only sidebar test on tablet and mobile). All visual checks were on development fixtures, not real data.
