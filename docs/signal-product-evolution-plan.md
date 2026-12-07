# Signal product evolution: pre-implementation plan

Written 2026-12-08 from the code in this repository. It covers the nine deliverables your brief asks for before substantial implementation. Nothing in it has been built. Items I could not verify from the code say so.

## 1. Existing architecture (what is actually there)

**Stack.** Next.js 16 App Router (server components, `proxy` for subdomain routing), Supabase (Postgres with RLS, Storage, service-role admin client for the server), Claude API, Resend, PostHog (server-side), Puppeteer for PDFs, Vercel.

**Tenancy.** `organisations` is the paying account (plan, shared monthly allowance, team via `organisation_members` and `organisation_invites`). `signal_clients` is a client workspace inside an organisation. The UI currently calls the organisation a "workspace" and the client a "client", which conflicts with your brief's vocabulary (see risks). Roles: owner, admin, member, viewer (`lib/signal/roles.ts`, one definition shared by API and UI). Plan limits and feature flags: `lib/signal/entitlements.ts` (plans plus per-organisation overrides), enforced at the single detail loader and in routes. Usage: `lib/signal/usage.ts`, allowance shared at organisation level, re-analysis of an identical file is free.

**Data.** `signal_assets` (score, platforms, `objective`, `methodology_version`, `analysis_meta` jsonb, `revision_of`, `campaign`, `client_id`, `org_id`, `recommendation_status` jsonb), `signal_criteria`, `signal_platform_scores`, `signal_findings`, `signal_beats`, `signal_frames` (sampled frames kept in the `signal-assets` bucket), `signal_shares` (token, expiry, revoke), `signal_analysis_cache` (keyed by workspace, content hash and AI version). **The original upload is deleted after analysis** (`api/signal/analyze/route.ts`); only sampled frames and timestamps are retained.

**Pipeline.** ffprobe, frame plan, ffmpeg audio and shot analysis, one Claude call, code-side criteria and scoring (methodology 2.1.0), integrity validator, structured recommendations. Scores are re-derived on every read from stored criteria and `analysis_meta`, which is what protects historical analyses.

**App shell.** `src/app/signal/layout.tsx` renders `SignalChrome`, a horizontal `AppHeader` (shared with Workspace and Outlier) with a product switcher and `ScopeSwitcher`. Primitives are in `src/components/app/*` (`ui.tsx`, `modal.tsx`, `filter-menu.tsx`, `skeletons.tsx`, `usage-meter.tsx`, `route-error.tsx`, icons), styled by CSS variables `--ws-*`.

**Pages today.** Analyse, Library (grid with search, client and campaign filters, export), Insights (cohort-aware), Overview (portfolio, gated), Compare, Benchmarks, Team and settings, Integrations, Report (internal; tabs; PDF; share link), shared report page, welcome/onboarding.

## 2. Gap analysis

Status: **Have** (works), **Part** (partly there), **Missing**. Effort: S under 2 days, M under a week, L 1–3 weeks, XL over 3 weeks (one engineer, relative).

| Brief item | Status | What exists | Gap | Effort |
|---|---|---|---|---|
| 3 Left sidebar shell | Part | `AppHeader`, `ScopeSwitcher`, product switcher, `UsageMeter` | New persistent collapsible shell, mobile drawer, keyboard and tooltip behaviour, org vs workspace split, usage block. Workspace and Outlier share `AppHeader`, so the shell must be introduced for Signal first | L |
| 3 Usage indicator | Have | Allowance from backend (`usage.ts`) | Compact sidebar variant and reset date | S |
| 4 Design system | Part | Primitives and tokens exist | Audit and standardise; reduce borders and caps; tabs, tooltips, drawers, notifications as shared components; contrast check | L |
| 5 Workspace overview | Part | Portfolio Overview (org-level, gated), Insights, library summary | Workspace-level health dashboard, trends, filtered drill-down, evidence-backed insights with sample sizes | L |
| 6 Library grid and table | Part | Grid, search, client/campaign filters, export | Table view, column chooser and persistence, more filters, bulk actions with permission checks, score columns | L |
| 7 Structured classification | Missing | `creativeContext` (type, offering, presentation) already in the same model call | Taxonomy, confidence and evidence, user corrections, persistence for workspace queries. Reuses the existing call: no extra model request | L |
| 8 Report hierarchy redesign | Part | Report tabs, structured recommendations, executive summary | Three-question structure, sticky section navigation, progressive disclosure, strategic conclusion derived from analysis | L |
| 9 Interactive playback | Missing | Frames and timestamps only | Proxy transcode, private storage, signed access, retention, seek-from-finding. **Needs a decision on retention and cost (section 7)** | XL |
| 10 Interactive client report | Part | Share link with expiry and revoke, branded PDF | A separate client-facing web report, viewing modes, optional authentication, branding in the web view, internal notes excluded | XL |
| 11 PDF update | Part | Branded A4 PDFs (client, technical, white-label) | Restructure to the new hierarchy, annotated frames, size optimisation | M |
| 12 Website brand profile | Missing | None | Fetch (SSRF-safe), extraction, editable draft, approval, versions, document upload, untrusted-content handling | L |
| 13 Brand alignment | Missing | None | Separate dimension, unverified-not-fail states, never folded into the score without a new methodology version | L |
| 14 Version comparison | Part | `revision_of`, Compare page | Concept grouping across versions, compatibility disclosure (method, objective, placements), resolved/new/unresolved issues | M |
| 15 Review workflow | Missing | `recommendation_status` per recommendation only | Asset review status, reviewer, notes, approvals, history table; roles already exist | M |
| 16–18 Competitors, opportunity map, activity | Missing | Outlier has creator tracking (different data) | Provider abstraction, data source (see risks), classification of ads, snapshots, matrix | XL |
| 19–20 Briefs and role views | Part | Revision brief (structured recommendations and fix plan) | Concept briefs, editing, role-specific presentations of one structure | L |
| 21 Engine audit | Done | Audits and 2.1.0 (see `signal-engine-audit.md`, `signal-methodology-2.1.md`) | Review state in scoring; cut detector validation; AI repeatability and cost need an API key and more footage | M |
| 22 Performance | Part | Request timeouts, tab speed work | Measure first; library pagination and virtualisation, indexes, media delivery | M |
| 22 Progress and retries | Part | Analysis queue and status | Stage-based real progress; idempotency for usage records | M |
| 23 Cost control | Part | Token recording per analysis | Per-stage benchmarks (needs key), rate limits on new features | S–M |
| 25 Integrations | Missing (intentionally) | Webhook integrations exist | Architecture only; do not build now | S |

## 3. Reuse

- Tenancy, roles, entitlements, usage and share infrastructure stay as the single source of truth; new features add flags to `entitlements.ts`, not a second system.
- `AppHeader`'s product switcher and account menu logic move into the sidebar rather than being rewritten; `ScopeSwitcher`, `UsageMeter`, `useProductHref` and the `--ws-*` tokens carry over.
- `loadAssetDetail` stays the one loader for the report, shared report and PDF; new report sections read from `detail`, so surfaces cannot drift.
- `creativeContext` from the existing model call is the seed of the classification taxonomy (extend its schema; no additional call).
- Existing `signal_clients` is the workspace; no rename in the database.
- `revision_of` is the basis for concept versioning.

## 4. Database changes (proposals; all additive, none rewrites history)

| Change | Why |
|---|---|
| `signal_assets.review_status` (enum text, default `assessment_complete`), `reviewer_id`, plus `signal_review_events` (asset, actor, from, to, note, created_at) | Review workflow and approval history |
| `signal_asset_notes` (asset, author, body, internal boolean) | Internal notes, excluded from shares unless selected |
| `signal_asset_tags` (asset, tag) with per-client tag set | Custom tags |
| `signal_classifications` (asset, dimension, value, source `inferred`/`user`, confidence, evidence jsonb, taxonomy_version) | Structured metadata; user corrections stored as a new row with source `user`, inferred value preserved |
| `signal_concepts` (id, client_id, name) and `signal_assets.concept_id`, `version_label` | Group V1, V2, V3; `revision_of` retained |
| `signal_brand_profiles` and `signal_brand_profile_versions` (client, status draft/approved, fields jsonb, sources jsonb, approved_by) | Draft, approve, version, refresh |
| `signal_brand_documents` (client, storage_path, extracted_text) | Uploaded guidelines |
| `signal_playback_media` (asset, storage_path, bytes, duration, expires_at) | Proxy retention (only if playback is approved) |
| `signal_shares` add `title`, `mode`, `branding` jsonb, `require_login`, `include_notes` | Report sharing options |
| `signal_view_preferences` or `profiles.ui_prefs` jsonb | Sidebar state and library columns |
| `signal_competitors`, `signal_competitor_ads`, `signal_competitor_snapshots` (source, retrieved_at, coverage, sample_size, limitations) | Competitor module (phase 5 only) |
| Indexes: `(org_id, client_id, created_at)`, `(client_id, status)`, `signal_classifications(asset, dimension)` | Library and dashboard speed |

Every new table gets RLS tied to organisation membership and the client's `org_id`, tested the way the existing tables are (PGlite migration tests). Migrations are proposed in order and run by you; none is applied automatically.

## 5. Security and privacy

- **Tenant isolation:** all new queries scoped by `org_id` and `client_id` through the existing loaders; bulk actions re-check role and workspace per item on the server, never from client-supplied scope.
- **Shares:** new options (login required, notes excluded, branding) enforced in the share resolver on the server; a revoked or expired link returns the same page as a missing one (already true).
- **Playback media:** private bucket, short-lived signed URLs minted after an authorisation check, never public URLs.
- **Website and document ingestion:** server-side fetch only to public hosts (block private ranges and redirects to them, size and time limits, content-type allowlist, respect robots.txt); extracted text is data passed to the model inside delimiters with an instruction that it is untrusted, and the profile must be approved by a person before it influences any assessment.
- **Competitor data:** collected only through a provider that permits it; stored with source and retrieval date; no personal data of ad viewers.
- **Cost abuse:** per-organisation rate limits on brand profile refresh and competitor refresh, and monthly caps, since these call external services and models.

## 6. Effort and sequence

Relative effort in section 2. Proposed order, each increment shipped behind existing entitlements and tested before the next:

1. **Increment 1: shell and design foundations (P1).** Sidebar (expanded 232px, collapsed 64px, persisted preference, tooltips, keyboard, mobile drawer), organisation vs workspace switchers, persistent New analysis, usage block, only-implemented navigation items. Token and component standardisation done in the same pass for the primitives the shell uses; the rest standardised page by page.
2. **Increment 2: library (P1).** Table view, column chooser, filters, bulk actions with permission checks, pagination.
3. **Increment 3: workspace overview (P1).** Health metrics, trends, evidence-backed insights with sample sizes, drill-down to filtered library.
4. **Increment 4: classification and review status (P2).** Taxonomy added to the existing model call, correction UI, review workflow and history, concept versioning and comparison.
5. **Increment 5: report and PDF redesign (P2).** Three-question hierarchy, sticky navigation, progressive disclosure, new PDF layout. Interactive client report after the internal one.
6. **Increment 6: brand profile and alignment (P2).**
7. **Increment 7: playback (P2), only after the cost decision in section 7.**
8. **Later (P3 and P4):** competitor module, opportunity map, concept briefs and role views, integrations. Each depends on classification and (for competitors) on a data-source decision.

Nothing here replaces the P0 items: analysis accuracy, report reliability, isolation and billing correctness stay ahead of all of it. Open P0 items from the audits: detector validation on more real footage, AI repeatability and cost measurement (need `ANTHROPIC_API_KEY`), and the B2b category-weighting decision.

## 7. Infrastructure and API cost implications (estimates, to be confirmed)

- **Sidebar, library, dashboard, report redesign, review workflow, comparison:** no API cost; small extra database reads (mitigated by indexes and pagination).
- **Classification:** extends the existing single model call (more output tokens, estimated tens of tokens per field; order of a few percent of the observed A$0.045 average, which itself came from four analyses). No extra call. Not measured: no API key here.
- **Brand profile:** one fetch plus one model call per profile and per refresh, on the order of a few cents, rate-limited per organisation.
- **Playback:** the main new cost. Estimate for planning only: a 720p H.264 proxy at about 1.5–2.5 Mbps is roughly 11–19 MB per minute of video. An agency at 400 analyses a month of 60 s ads is about 5–8 GB of new proxies a month; at 90-day retention about 15–25 GB held. Object storage is typically cents per GB-month and egress is the larger variable (a 60 s proxy viewed ten times is roughly 100–200 MB). Transcoding adds CPU time per analysis (on the order of 10–20 s for a 60 s 1080p clip on a server core; on serverless this may exceed current function limits and need a worker). These need checking against current Supabase and Vercel pricing and limits before approval. Proposed defaults: proxies only for analyses a user opts to keep, 90-day default retention (configurable), signed access, lifecycle deletion; historical reports keep frame-based evidence.
- **Competitor data:** depends entirely on the provider; unknown until chosen.
- **Per-stage cost benchmarks and unit economics for each new feature** are to be measured once an API key is available; I will not publish invented figures.

## 8. Dependencies and risks

| Risk | Detail | Mitigation |
|---|---|---|
| Competitor data source | My understanding, not verified here: Meta's official Ad Library API covers political and social-issue ads (and ads in some regions), not all commercial ads in Australia, and scraping the public Ad Library is against its terms. A third-party provider has cost, coverage and compliance implications | Decide the provider first; build the provider interface and a manual/CSV import path; ship nothing that scrapes. Phase 3 only |
| Vocabulary clash | The product calls the account a "workspace" in places; your brief reserves "workspace" for the client space | Rename UI copy in Increment 1 (organisation / workspace), no database rename |
| Shared header | Workspace and Outlier use `AppHeader`; a Signal-only sidebar creates two shells | Build the sidebar as a shared shell used by Signal now and adopted by Workspace later; keep Outlier hidden (already) |
| Playback cost and limits | Transcoding on serverless, storage growth, egress | Decide retention and opt-in first; measure on real files; worker if needed |
| Classification quality | Labels from one model call can be wrong or overconfident | Store confidence and evidence, allow correction, never force a label, no portfolio claims below a sample threshold, human review of a labelled sample before relying on it |
| Brand alignment | Subjective; easy to overclaim | Separate from the score, unverified rather than fail, approved-profile only |
| Scope | The brief is several quarters of work | Ship increments independently; each is useful alone |
| Historical data | Older analyses lack classification, context, frames for playback | Everything new is additive and optional; older reports keep rendering as now |
| Testing capacity | Repo has no automated browser test runner | I will verify each increment in the browser pane (desktop and mobile) and with the existing scratch suites, and can add a repo test runner if you want one |

## 9. Decisions needed from you

1. Approve the sequence and **which increment to build first** (recommended: 1, the shell and design foundations, because everything else sits inside it).
2. Playback: opt-in proxies with 90-day default retention, or defer?
3. Competitors: do you have a data provider in mind, or should the module wait?
4. Vocabulary: rename "workspace" (account) to "organisation" and keep "workspace" for the client space?

## Increment 1 status: sidebar shell (built 2026-12-08)

**Built.** A persistent, collapsible left sidebar replaces the horizontal header on every Signal page (`src/components/app/AppSidebar.tsx`, wired through `signal-chrome.tsx` and `signal/layout.tsx`). Expanded 232px, collapsed 64px, preference remembered in a cookie (read on the server, so there is no flash). Contents: product switcher; separate **Organisation** and **Workspace** selectors (the organisation menu switches organisation for people in several, and a switch resets the workspace; the workspace menu is the existing server-checked scope switch); a persistent **New analysis** button (hidden for viewers, who cannot upload; also in the top bar on phones); navigation for what exists (Analyse, Creative library, Insights; Organisation: All workspaces when entitled, Integrations); footer with a usage block (plan, used of allowance, remaining, reset date, from the same backend `getAllowance` the billing page uses, shared across workspaces), Organisation settings, Subscription and usage, Help and support, Profile, Sign out. A slim top bar keeps search (⌘K) and notifications. Below 900px the sidebar is a drawer (dialog semantics, Escape closes, closed state hidden from keyboard and screen readers). Up/Down/Home/End move between destinations; collapsed items show tooltips; menus and tooltips are positioned so the scroll area cannot clip them. Content width on large screens rises from 1360px to 1560px.

**Deliberately not shown, because they do not exist yet:** Overview (workspace dashboard), Comparisons (hidden page), Reports list, Competitors, Creative opportunities, Creative briefs, Brand profile, Workspace settings. They appear when built.

**Vocabulary.** Customer-facing "agency account" and account-level "workspace" copy now says "organisation"; "workspace" means the client space. The default organisation name is "My organisation"; organisations still named "My workspace" are treated as unnamed everywhere (no data changed).

**Verification.** Checked in the browser pane on a temporary fixture page (removed): expanded, collapsed, tooltips, collapsed menus, persistence across reload, mobile drawer, Escape. The real signed-in layout (live allowance, memberships, roles) was **not** exercised in a browser because it needs a login; its data path is type-checked and uses the existing loaders. All earlier suites, `tsc`, `eslint` and `next build` pass.

**Known limits.** The preference is per browser (a cookie), not per account. The layout now runs the allowance query on each full page load (two counts and the entitlement load; cached by React per request, not across navigations). Workspace and Outlier still use the old header. The design-system standardisation is only done for the primitives the shell uses; the rest is page by page in later increments.

## Increments 2 to 7: what was built (2026-12-08)

Run these two migrations, in order, before the new features show data: `0032_library_review_classification.sql` and `0033_brand_profiles.sql` (after 0028 to 0031). Both are additive and re-runnable; nothing existing is changed. Until they are run, every new read falls back to "none yet" and nothing fails.

**Library (increment 2).** Table view with a column chooser (remembered in the browser) and click-to-sort headers; strategic and technical scores (stored from new analyses; older analyses show "not available", never recomputed); review status; classification columns; tags; campaign; version. More filters: score range, review status (including "open reviews"), messaging angle, hook tactic, funnel stage, tag, show archived. Selection with a bulk bar: review status, assign campaign, add tag, archive or restore, compare (2 to 4), export or summarise. Bulk and single actions go through one server layer (`lib/signal/asset-actions.ts`): role-checked, every asset must belong to the person's organisation and the active workspace (otherwise reported as "not found"), capped at 100, with a history of every status change and approval. Client-side paging of 60 at a time. Comparisons is available again in the sidebar (it already disclosed differing methods, objectives and placements before comparing).

**Overview (increment 3).** `/signal/dashboard`: assets assessed (unique files), average readiness (newest scoring method with enough analyses, never blended), ready to test (an assessment, not an approval), need revision, under review, 30-day change (only with 3 or more analyses in each period), monthly trend (3 or more months), distribution, most common weaknesses, original-against-revision, recent activity, needs attention. Tiles open the filtered library. Insights are rule-based, each states how many analyses it rests on, and below the stated minimums nothing is concluded and the minimum is shown.

**Classification and review (increment 4).** A controlled taxonomy (`lib/signal/taxonomy.ts`: 14 visual formats, 12 messaging angles, 11 hook tactics, plus funnel stage, offer, tone, CTA, seasonality) is added to the existing single model call (prompt version 6; no extra request). The model may answer "unclear", which stores nothing. Evidence is requested for format, angle and hook; confidence for all. Corrections are stored separately and win; the inferred value stays visible; reset restores it. A new Review tab on every report holds: review status, reviewer, internal notes (never in shared reports or PDFs), tags, the creative profile with corrections, and the history. Approval for testing needs an admin or owner and is recorded as an approval event. Intended audience and campaign objective are not inferred: objective is the user's setting, and audience is only in the brand profile.

**Report (increment 5, partly).** The Overview tab opens with the three questions answered from stored results (ready to test; what needs improvement; what to change, with every action of the top recommendation). Section tabs are sticky. The PDF cover carries the readiness answer. Recommendations can be viewed for a production role (editor, videographer, designer, UGC creator, copywriter, strategist, performance marketer): the same recommendation's own actions, timestamps and reasoning, selected and ordered, never rewritten.

**Brand profile and alignment (increment 6).** Per-workspace, versioned (draft, approved, superseded). A draft can start from the website (SSRF-safe fetch: public addresses only, checked at connection time; redirects re-checked; size, time and type limits; robots.txt honoured; generic client name; at most 5 drafts a day per workspace) or by hand, plus pasted or text-file guidelines. Website and document text is passed to the model as untrusted data. Inferred fields are marked "from the website" until a person edits them; requirements and prohibited messaging are never inferred; only an approved version is used. Brand alignment is its own tab on a report, on demand (one model call), against the approved version, kept apart from the readiness score. A dimension is judged only if the approved profile has something to compare it with; otherwise not applicable; anything the frames can't show is unable to verify; a verdict without evidence is not accepted.

**Opportunities (part of increment 8).** `/signal/opportunities`: messaging angle by creative format for this workspace's own creative, with sample size, filters, selectable cells, legend and a table for screen readers. Needs 10 creatives labelled with both. Unobserved combinations are labelled as gaps, offered only as hypotheses.

### Not built, and why
- **Competitor tracking, competitor activity reports and competitor coverage on the opportunity map.** There is no lawful, permitted data source chosen. To my understanding the official Meta Ad Library API does not cover all commercial ads in Australia, and scraping it is against its terms; building the module without a provider would be placeholder functionality. The opportunity map is therefore own-portfolio only, and says so.
- **Interactive video playback.** Needs the retention and cost decision in section 7 (transcoding on a worker, private storage, signed access). Historical reports keep working from frames. Not started.
- **Interactive client web report, optional authentication on shared links, and an annotated-frames PDF.** The existing share link (expiry, revoke, branding by plan) and the PDF (now with the readiness answer) remain. A separate client-facing presentation is a large build that should follow playback.
- **New concept briefs, and role-adapted briefs beyond the recommendations view.** They depend on competitor research and portfolio volume; revision briefs (the recommendations) exist and are role-viewable.
- **Platform integrations and performance validation** (deliberately deferred by the brief).
- **Brand alignment inside the readiness score.** Not done: it would need its own versioned weighting.
- **PDF and docx guideline upload.** Text and Markdown only; a PDF text extractor is not installed.

### Verification and limits
Checked in the browser on temporary fixture pages (removed): sidebar (all states, mobile), library table and bulk bar, overview, review tab, brand tab and editor. The signed-in pages themselves could not be exercised without a login; their data paths are type-checked, and the shared logic is covered by tests (actions 43, overview 17, three-questions 8, roles 8, opportunities 10, brand 51, migrations 30, plus all earlier suites). **Not exercised against a live model:** classification output, brand extraction and brand alignment (no API key here); their parsing and validation are tested with canned answers. **Cost (estimates, unmeasured):** classification adds on the order of 250 output tokens to the existing call (roughly 10 to 25% of the observed A$0.045 average, itself from four analyses); website extraction is one small-model call per draft; alignment is one call per check; the shell, library, overview, review, opportunity map and role views add no model cost. Library thumbnails are still signed for every asset on each load (an optimisation to measure and fix once real libraries are large).
