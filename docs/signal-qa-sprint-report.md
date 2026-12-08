# Signal: functional QA, UI refinement and stability sprint: implementation report

Date: 2026-12-08. Nothing here has been committed, pushed or deployed.

## 1. Issues, root causes, fixes

| # | Issue | Root cause | Fix |
|---|---|---|---|
| 1 | Two stacked org/workspace selectors | Separate account and workspace controls | One compact selector (`scope-switcher.tsx`) showing org, workspace and plan limits |
| 2 | Heavy sidebar, duplicate "Analyse", Help/Sign out and billing clutter | Accumulated nav items | Duplicate removed, profile menu holds Help/Sign out, slimmer rows, styled scrollbar, collapsed and mobile states kept |
| 3 | Brand website extraction failing opaquely | Errors swallowed; no schema guard; model id likely invalid for the account; extraction rate limit never triggered (refresh updated one row) | `brand-run.ts` with typed errors (migration, key, address, robots, refused, thin, provider_*, empty, rate_limit, save); drafts saved only when at least 2 fields are understood; model switched to the analysis `MODEL`; limit now counts retrievals in `sources[].retrieved_at` |
| 4 | SSRF gap in page fetch | Node skips `lookup` for IP literals, so 127.0.0.1 was reachable | IP-literal hosts refused in `brand-fetch.ts` (found by test) |
| 5 | Brand UX and PDF guidelines | Single flat form | Sectioned editor, swatches, PDF upload (`unpdf` text extraction, image-only PDFs disclosed) |
| 6 | Blank comparison previews | Detail loader lacked `assetUrl` | Reuse `getLibrary` / `signPreviews`; `compare.ts` incompatibility codes (format, method, objective, placement); no winner or delta when incompatible; resolved/remaining/new/shared; category scores |
| 7 | Score mismatch (63 vs 65) | Stored score vs re-derived readiness | `applyStoredScores`; stored score is authoritative; Methodology tab explains any difference |
| 8 | Dashboard imbalance and grammar ("weak in 5 of the 5…") | Layout and string building | Rewritten view, range/campaign filters, `weaknessSentence`, averages split by format |
| 9 | Library: names, checklist, counting, table overflow | Missing features | Rename (`display_name`, migration 0034), compact checklist, grid default, unclassified filter, Classification column |
| 10 | Classification backfill had no recovery or cost visibility | n/a | `classify-run.ts`, `/api/signal/classify`, progress panel, backfill table (migration 0034) |
| 11 | Marketing over-claimed | Copy ahead of product | `signal-plans.ts`, `SignalPage`, `IntegrationsBand` (status from env config), Log in link |
| 12 | Over-limit workspaces on a one-workspace plan | Legacy data | Left intact; team copy explains the over-limit state |
| 13 | Shared and video reports implied a continuous video | Sampled frames not disclosed | Disclosure notes in `video-report.tsx` and `shared-report.tsx` |
| 14 | **Production build broke this session** | `brand.ts` (imported by a client component) imported `MODEL` from `claude.ts`, which pulls in ffmpeg | `MODEL` moved to `src/lib/signal/model.ts`; `claude.ts` re-exports it |

## 2. Tests performed and results (final run, 2026-12-08)

- `npx tsc --noEmit`: clean.
- `npx eslint src scripts`: clean.
- `npx next build`: passes from a clean `.next`. The first two attempts, with a dev server running, hit a Turbopack panic (source-map emit). A clean build with the dev server stopped passes.
- Scratch suites, all passing: actions, dash, answers, roles, opp, brand, brand-run, pdf, compare, classify, stored, m21, engine, ent, recs, pres, pres2, scope.
- PGlite migration test (through 0034): passing, including RLS for backfilled classifications.
- `audit-regression` could **not** run: it imports a temporary file (`src/app/signal/zz-old-before`) that no longer exists. It passed earlier in the sprint and needs its fixture restored.

Scratch suites live outside the repo, in the session scratchpad, so they are not CI regression tests yet.

## 3. Performance (counted, not timed)

400 assets across 5 workspaces. Previously every page signed all 400 previews and ran a full frames query. Now the dashboard signs at most 13, opportunities and insights sign none, compare signs 2, and the library signs only the active workspace. React `cache` and entitlement passing remove duplicate queries, and loading skeletons were added. **No wall-clock before/after timings were taken.**

## 4. Not done or not verified

- Visual QA at desktop, laptop, tablet and mobile was only partly done; the final screens (sidebar profile menu, compare, brand editor, dashboard tiles, library table at about 1280px) have not had a complete pass after the last changes.
- Report hierarchy: score and preview are not moved higher, exec summary and top-fix duplication is not reduced, and report-nav scrollbar artefacts are not re-verified.
- Share flow (create, expiry, revoke, branding, mobile, PDF, historic compatibility) was code-reviewed but not exercised against a database.
- Live model calls (brand extraction, classification, alignment) were never run, because there is no AI key locally.
- Fresh audio-onset analysis could not be re-run for the same reason. The deterministic stage was tested on a real file.
- Library export verification and thumbnail loading were checked by logic only.

## 5. Commercial launch blockers

1. Run migrations 0028–0034 in order; 0032–0034 are required for classification, brand profiles, renaming and backfill.
2. Configure and verify the AI key in production, then confirm brand extraction, classification and alignment live. The `claude-sonnet-5` model id must be valid for the account.
3. Integrations (Slack, Gmail, Sheets, Notion) have no OAuth env config and show as "coming soon". Keep marketing in step.
4. The cut detector is not validated on representative footage (`CUT_DETECTOR_VALIDATED=false`); cuts are reported as a minimum.
5. Take real timings and complete visual QA and share-flow validation before launch.
6. Convert the scratch suites into CI tests.
7. Decide how to handle the legacy organisation with two workspaces on a one-workspace plan.
