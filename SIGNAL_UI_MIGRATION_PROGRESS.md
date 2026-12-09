# Signal UI migration: progress

Branch: `signal-ui-migration`. Audit: `SIGNAL_UI_MIGRATION_AUDIT.md`. Standing rules: no deploy, no merge to `main`, no scoring/prompt/schema/API/billing changes, no paid analyses, Australian English.

## Open decisions (blocking later phases)

1. **Light mode.** Production is dark-only. Build a light palette and theme switch app-wide (large, touches `app.module.css` and inline styles), or ship dark-only and defer light? Blocks the scope of Phase 2.
2. **Test runner.** No automated tests exist. Add one (new dev dependency) for component-level tests, or rely on build/type/lint plus manual verification?
3. **`/workspace/*` pages** (billing, team, account, integrations, products, admin) share tokens with Outlier. In scope for Phase 7, or treated as platform pages outside this migration?
4. **Visual verification.** Needs a signed-in localhost session (owner signs in at `localhost:3000/login`) or a deployed preview. File screenshots also need a way to save captures.

## Checklist

- [x] Phase 1: Application discovery and coverage audit (documents written; baseline recorded; screenshots not saved as files, see audit section 2)
- [ ] Phase 2: Unified design system (waiting on decisions 1 and 2)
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
