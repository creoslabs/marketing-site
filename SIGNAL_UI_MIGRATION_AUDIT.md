# Signal UI migration: Phase 1 audit

Branch: `signal-ui-migration` (from `main`). Written 2026-12-09. Source: the repository's actual routing and components, and `Signal prototype.html` (1,066 lines, single-file SPA, hash routing).

Everything below was read from the code. Nothing here has been run against production data. Where a fact could not be established, it says so.

## 1. Findings that change the plan

These need an owner decision or change the scope of later phases.

1. **There is no light theme. (Resolved: owner deferred light mode on 2026-12-09; dark-only.)** The brief requires light and dark tokens everywhere. Production is dark-only: `.ws` in `src/app/globals.css` defines one palette, and its own comment mentions a `.ws[data-theme="light"]` override that does not exist. The only light surfaces are the `.onboardPaper` card and the PDF/share paper styles. The prototype supports both through `color-scheme: light dark` and `light-dark()` tokens, with a manual `data-theme` override. Phase 2 therefore means building a second palette and an app-wide theme switch, not "refining" tokens. All ~2,000 lines of `app.module.css` and many inline styles (`style={{ color: "var(--ws-ink)" }}` and similar) have to work in both. **Decision needed: build light mode now (large), or ship the redesign dark-only and treat light as a follow-up.**
2. **The shared token file is not Signal-only.** The tokens live under `.ws` in `globals.css`, which Outlier and `/workspace` also use. The brief says not to affect Outlier. Phase 2 must introduce Signal-scoped tokens (or a scoped class on the Signal layout) rather than editing `.ws` in place.
3. **There is no automated test suite. (Resolved: dev-only vitest and Playwright added, see progress file.)** `package.json` has only `dev`, `build`, `start` and `lint`. There are no unit, integration or end-to-end tests in the repo. The brief's "run existing tests" has nothing to run. The baseline is build, type-check and lint. Component-level tests would need a test runner added, which is a new dependency and needs approval.
4. **The prototype is stylistically different from production's identity.** It uses Inter, a white/graphite palette, 8–12px radii and 13–14px type. Production uses a graphite/yellow dark identity with 16px radii and a Helvetica display style. The brief says to preserve graphite and yellow and to translate rather than copy. I read that as: keep the Creos yellow `#ffd60a`, keep the dark theme as the canonical one, and adopt the prototype's layout, density, radii and component styling.
5. **The prototype contradicts the brief in places.** The brief says the preview goes left and the score right on the Overview, and that the score is the largest number. I will check the prototype's Overview against that when Phase 5.2 starts. The brief wins.
6. **Several prototype elements are simulated.** The prototype marks integrations as "Simulated", and has competitors, "Import ad" and its own scoring. Those are prototype-only and out of scope (section 5).

## 2. Baseline

| Check | Result |
|---|---|
| `npx tsc --noEmit` | Clean (run on the tree that became `b8158c5`). |
| `npx eslint src` | Clean (same tree). |
| `npx next build` | Exit 0, same tree. |
| Automated tests | None exist. |
| Baseline screenshots | **Not captured as files.** The browser pane returns screenshots to me but does not save them to disk, and localhost has no signed-in session. The live site (signal.creos-labs.com) was inspected in the pane with measured DOM values for the report screens (section 6). File-based before/after screenshots need a way to save captures, or the owner capturing them. |

The baseline already includes the report work from the previous QA pass (shared type roles, stable tab slots, Overview/Recommendations/Strategy refinements), committed by the owner as `b8158c5` before this branch was cut.

## 3. Production screen inventory

Routes under `src/app` that belong to Signal, plus the platform pages that Signal depends on. "Prototype" is the prototype view or modal that covers it.

### Signal workspace-level (`/signal/*`)

| Route | Purpose | Prototype | Classification |
|---|---|---|---|
| `/signal` (`page.tsx`, `library-grid`, `library-table`) | Creative library: search, filters, sort, grid/table, bulk select and actions, export, onboarding checklist, upgrade card, revision grouping (`grouping.ts`) | Library | Directly represented |
| `/signal/dashboard` | Workspace overview: KPIs, trends, recurring weaknesses, activity | Overview | Directly represented |
| `/signal/analyze` (`analyze-dropzone`) | New analysis: upload, placements, objective, context, credit/allowance | New | Directly represented |
| `/signal/insights` | Score trend, weaknesses, strengths, revision fixes, placement breakdown, opportunities | Insights | Directly represented |
| `/signal/compare` (`compare-controls`, `compare-view`) | Two-creative comparison with eligibility safeguards | Compare | Directly represented |
| `/signal/brand` (`brand-editor`) | Brand profile editor, PDF import | Settings → Brand | Partially represented |
| `/signal/opportunities` (`classify-panel`, `opportunity-view`) | Creative opportunities, classification | Insights → Strategic opportunities (a single list) | Partially represented |
| `/signal/integrations` | Workspace integrations | Settings → Integrations (simulated) | Partially represented |
| `/signal/team` (`team-panels`) | Members, invites, roles, organisation settings | Settings → Access / Team; Organisation | Partially represented |
| `/signal/overview` (`portfolio-view`, `client-table`, `activity-chart`, `range-control`) | Organisation portfolio ("All workspaces"), activity | Workspaces | Partially represented |
| `/signal/welcome` | First-run onboarding | None | Not represented |
| `/signal/benchmarks` | Redirects to `/signal` | None | Legacy redirect, keep |
| `/signal/report/[id]` | The report (see below) | Report | Directly represented |

### Report (`/signal/report/[id]`)

Tabs: Overview, Recommendations, Analysis with modes Strategy, Checks, Evidence. Modals: Revision history, Human review. Other: header menu, share, PDF, compare entry, re-analyse, brand alignment, creative-context correction. Legacy `?tab=` aliases are preserved in `report-nav.ts`.

| Part | Prototype | Classification |
|---|---|---|
| Header, Overview | Report → overview | Directly represented |
| Recommendations worklist and detail | Report → recommendations | Directly represented |
| Strategy (beats, momentum, context, brand, placements, testing) | Report → analysis → strategy | Partially represented (prototype beat structure only) |
| Checks (criteria, categories, technical) | Report → analysis → checks | Directly represented |
| Evidence (frames, safe zones, findings) | Report → analysis → evidence | Directly represented |
| Revision history, upload revision | `uprev`, `rev` | Partially represented |
| Human review | `review`, `dorev` | Partially represented |
| Share, export, PDF | `share` | Partially represented |
| Role-specific recommendation views, modelled effects | None | Not represented |

### Shared and public

| Route | Purpose | Classification |
|---|---|---|
| `/share/signal/[token]` | Public client report | Not represented (must keep unchanged semantics; private notes must never leak) |
| `/invite/[token]`, `/invite/customer/[token]` | Invitation acceptance | Not represented |
| `/login`, `/login/forgot`, `/reset-password` | Authentication | Not represented |

### Platform pages used by Signal (`/workspace/*`)

| Route | Purpose | Ownership |
|---|---|---|
| `/workspace` | Workspace home / org switcher | Creos platform, shared with Outlier |
| `/workspace/billing` | Subscription, usage | Signal-relevant, platform-hosted |
| `/workspace/team`, `/workspace/account`, `/workspace/integrations`, `/workspace/products` | Team, account, integrations, products | Platform, shared |
| `/workspace/admin`, `/workspace/admin/analytics` | Operator admin and product analytics | Internal operator tools |

These use the same `.ws` tokens as Signal. Whether they belong in this migration is an ownership question for the owner: they are reachable from Signal's sidebar (billing, organisation settings), but they also serve Outlier.

### Out of scope (other products and marketing)

`/outlier/*`, `/products/*`, `/about`, `/privacy`, `/terms`, `/cookies`, and the root marketing pages. Not modified.

## 4. Shared components and layout

`src/components/app/`: `AppSidebar`, `AppHeader`, `ui.tsx` (Button, Card, Chip, Mono, StatusBadge, AppMain, CardHead, Segmented via `controls.tsx`), `modal.tsx`, `filter-menu.tsx`, `skeletons.tsx`, `usage-meter.tsx`, `settings.tsx`, `announcement.tsx`, `route-error.tsx`, `icons.tsx`, `media.tsx`, `remote-image.tsx`, `anchored-menu.ts`, `sidebar-pref.ts`, and `app.module.css` (2,048 lines). Also top-level `ws-*` components (`ws-button`, `ws-empty-state`, `ws-page-header`, `ws-toast`, `ws-confirm`, `ws-command-palette`, `ws-ui-provider`) and `notification-bell`.

Signal chrome: `src/app/signal/layout.tsx`, `signal-chrome.tsx`, `scope-switcher.tsx`, `client-picker.tsx`.

Loading and error states exist for most routes (`loading.tsx` on 12 Signal and workspace routes; `error.tsx` at `/signal` and `/workspace`).

Dialogs found with `<Modal>`: rename asset, report PDF, share, revision history, human review, compare button, integrations view.

API surface used by Signal (not to be changed): 66 route handlers; the Signal ones are `signal/analyze`, `assets`, `assets/bulk`, `assets/[id]` (+ `recommendations`, `share`), `brand` (+ `alignment`, `pdf`), `classify`, `clients`, `export`, `onboarding`, `report-pdf`, `scope`, `team/*`, `upload-url`.

## 5. Prototype-only features (deferred, not in scope)

- Competitors view, competitor library, "Import ad", "Add competitor" (`importad`, `addcomp`, `mkcomp`, `mkimp`).
- Simulated integrations in Settings.
- Prototype scoring, criteria and demonstration data.
- Prototype notification and access settings where they have no production equivalent.

Production has no competitor feature, so Phase 6.4 is "document as deferred".

## 6. Existing report measurements (live site, 1363×936, before the QA pass)

Tab widths shifted by up to 5px on selection. Heading sizes for the same role differed (section headings 20, 18 and 16px; view headings 26 and 24px). Header-to-tab gap was 56px. The QA pass on this branch addressed these; the measurements are kept as the migration's starting point.

## 7. Per-screen preservation notes

Detailed per-screen preservation lists, risks and validation needs are tracked in `SIGNAL_UI_MIGRATION_PROGRESS.md` under each phase as the phase starts, so the notes are written when the screen is actually opened. The cross-cutting preservation rules (from the brief) are:

- Scores, criteria, weights and methodology versions are rendered from stored data and never recomputed.
- Plan entitlements (`beatByBeat`, `crossPlacementComparison`, `detailedBriefs`, `messagingRecommendations`) gate the same content wherever it moves.
- Private review notes never appear in shared reports or PDFs.
- Missing scores show as "Not scored", never 0. Sampled frames are never labelled as video playback. Momentum is an AI reading, not retention.
- Each client is an independent workspace.

## 8. Known risks

| Risk | Mitigation |
|---|---|
| Light theme touches every inline style | Introduce semantic tokens first; audit inline colours with a grep before any screen work |
| `.ws` token changes leak into Outlier and `/workspace` | Scope new tokens to Signal's layout |
| No tests, so regressions are caught only by build and manual inspection | Add targeted tests only with approval for a test runner; otherwise document the limit |
| Visual verification needs a signed-in session on localhost | Owner signs in once at `localhost:3000/login`, or verify on a deployed preview |
| Compare screen can load Client A assets while Client B is active | Investigate in Phase 6.1; no permission changes without a separate decision |
| Very large scope for one session | Phase-by-phase commits; progress file is the source of truth for resuming |

## 9. Coverage matrix (initial)

Final matrix columns (production route, prototype coverage, implementation status, functionality preserved, visual QA, functional QA) are filled in Phase 11. At Phase 1 every screen above is classified; none is implemented beyond the report QA pass already on this branch.
