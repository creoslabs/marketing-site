# Signal sprint report: reliability, consistency and agency readiness

Everything here is in the working tree and nothing has been deployed. Test results are from real runs on this machine; where something could not be measured, it says so.

## 1. Audit: what was found

**Confirmed bugs**
- **Audio onset reported as the end of the file (the "Nicole" report).** The old code read the end of the *first silence anywhere* in the file, so sound from 0:00 with a pause at 0:50 was reported as starting at 0:50 (and "1:00" for a minute-long file). It also collapsed four different situations (no track, silent track, tool failure, unreadable file) into one value, and told the model "no audio track" for all of them. Fixed. The Nicole file itself is no longer stored (videos are deleted after analysis), so its historical result cannot be re-measured and has not been "corrected".
- **Recommendations claiming criteria they cannot fix.** "Works when silent" counted as an opening-audio fix, an end card counted as introducing the product earlier, "tighten comprehension" counted as editing pace, and any "trim" counted as shortening duration. Fixed.
- **Duplicate recommendations.** Several fix-plan edits asking for the same change in different words became separate tasks. Fixed by consolidation.
- **Inconsistent counts.** The overview, assessment, shared page and PDF each computed different numbers under different names ("priority changes", "areas to improve", "opportunities"). Fixed with one definition.
- **Truncated task titles** ending in an ellipsis. Fixed.
- **Report tabs were slow** because each click re-ran the server page (fixed earlier in this work).
- **A regression I introduced and then fixed:** the entitlement check added a serial database round trip to every report load. It now starts as soon as the asset is known and overlaps the other queries.

**UX improvements:** timeline had ~61 tab stops; hold curve could be read as measured retention; findings at one moment highlighted several cards; empty upload area stretched to the settings column; primary placement was chosen implicitly by preset order; Settings was one long page; no discoverability for insights; library showed several analyses of one file as separate creatives; library median mixed methodologies; no explicit evidence labels on tasks.

**Commercial feature gaps:** no portfolio overview for Agency Pro; no archiving of client workspaces; no analytics or cost record.

**Needs further investigation (not changed):** library loads every asset and signs a thumbnail URL per item (does not scale to thousands); `getClients` reads every asset row just to count; live route-transition timings (no production access from here).

## 2. What was done (P0, then P1 where it was bounded and verifiable)

| Area | Result |
|---|---|
| Audio evidence | Four explicit states (detected, silent, no track, unavailable), measured from the file, never defaulted. Unavailable shows as "Unable to verify" and carries no weight. Legacy results that did not pass carry a visible re-measure caveat; **no historical score changed**. |
| Model grounding | The model is told it does not know the campaign objective, audience or claims, must not invent them, and must use conditional wording ("If this creative is intended to…"). Prompt version bumped (new analyses only; cached answers for old versions are not reused). |
| Mapping | Stricter relevance rules; every task states criteria addressed, placements it matters for, and evidence source. |
| Consolidation | Tasks asking for the same work fold into one; the top fix leads and absorbs its group. Wording-based grouping is stricter than relevance rules (a test caught "move end-card text" wrongly merging with captions). |
| Counts | One definition (`reportCounts`): assessment findings, editing tasks, high priority, confirmed technical issues, unable to verify, resolved. Used by overview, assessment, shared report and PDF. |
| Resolution | "Resolved" is labelled as marked by the team; it is never shown as verified. |
| Methodology | 75/25 weighting drawn; explains unverified, not-applicable, missing evidence, placement differences and that earlier analyses keep their score. |
| Timeline | One keyboard slider (arrows, Shift+arrows, Home/End, Page Up/Down between flagged moments, Previous/Next flagged); one active finding group; sampled-frames notice; "Estimated hold" renamed "Creative momentum" with an accurate description. |
| Analyse | Explicit primary placement; shorter empty drop area; credit policy text verified against backend (one credit per creative, cached re-runs free, failures not counted). |
| Requests | Every long request has a ceiling and a plain-English error with a next step (upload, analysis, PDF). |
| Library | Analyses of one file (by content hash) group under one creative with an expander; "N creatives (M analyses)"; median limited to the current method with its sample size. |
| Navigation | Analyse, [Overview], Library, Insights, Settings. Overview only where entitled. |
| Insights | Cohorts by format, placement, objective and method; median only for 3+, trend only for 6+; revisions compared only like-for-like (otherwise the reason is shown); recurring weaknesses and strengths; weekly activity; recommendation marks. Gated to Agency and above. |
| Portfolio overview | Agency Pro and Enterprise: workspaces and capacity, usage, recent activity, creative with failed checks, recurring weaknesses, quiet workspaces. Counts and dates only; readiness is never averaged across clients. |
| Settings | Sections (General, Client workspaces, Team and permissions, Report branding, Billing and usage) with navigation; archive and restore for workspaces (nothing deleted; archived workspaces leave the plan count); delete only when empty. |
| Entitlements | "Custom arrangement" is shown instead of a plain plan label when an account has overrides. |
| Analytics | Server-side PostHog events, allowlisted properties only, opaque ids, deduplicated, operator/dev activity excluded; model token counts stored with each analysis as the cost record. |

## 3. Affected routes and components

New: `/signal/overview`, `/signal/insights`, `src/lib/signal/{portfolio,insights}.ts`, `src/app/signal/grouping.ts`, `src/lib/analytics.ts`, `src/lib/request.ts`, migration `0031`.
Changed (main): `lib/signal/{criteria,pipeline,claude,usage}.ts`, `app/signal/{methodology,presentation,live-data}.ts`, report components (`video-report`, `static-report`, `report-tab-content`, `report-depth`, `report-assessment`), shared report, `report-html`/`report-data`, analyse dropzone, library grid and page, Settings page and panels, signal chrome and layout, analyze/report-pdf/clients/invites/recommendations API routes.

## 4. Performance

No live baseline could be taken (no production access from here), so these are measurements of what is measurable locally, plus structural changes. Targets in the brief are unverified against production.

| Measurement | Result |
|---|---|
| Report tab switching | No server round trip (state only), instant by construction. Previously a full server re-render per click. |
| Report load, round trips added by entitlements | 0 net (overlaps the existing parallel queries). |
| PDF generation, local Chromium | 0.4 s warm, 1.0 s cold launch; 184 to 369 KB. Vercel cold start will differ. |
| Production build | passes in ~8 s. |
| Bundle sizes | Not reported by this build output; not measured. |

Findings that need measuring on production before optimising: library signed-URL fan-out, `getClients` asset scan, report page serial queries after the first batch.

## 5. Report export validation (actual generated files)

Generated and inspected: portrait and landscape video, static, multiple placements, light and dark, signal / co-branded / white-label branding, client and technical reports.
- All pages A4 (594.96 x 841.92 pt); client reports 3 to 4 pages, technical 10.
- White-label technical report contains zero occurrences of "Signal" or "Creos".
- Counts in the PDF match the on-screen wording ("9 assessment findings · 3 editing tasks · 1 high priority").
- Pages 1 and 2 inspected visually: no clipping, correct image ratios, readable type.
- Known: page 1 of the client report leaves about a third of the page empty before the revision plan (a deliberate page break; could be tightened).
- Not validated: very long creative names on every layout; Vercel's Chromium build (only local Chrome was used).

## 6. Subscription entitlement validation

Tested with representative Brand, Agency and Agency Pro accounts, a founding-partner "unlimited at cost" override, legacy per-account columns, malformed overrides, an unmigrated "team" plan, a missing account, and pre-0029/0030 databases (85 and 10 checks). Gating is applied at the single report loader, so the signed-in page, PDF and share link cannot disagree; the technical PDF is refused server-side.

**The live account you saw (Brand plan, two workspaces, advanced sections):** that is the legacy/founder state, not a bug in the new system. After migration 0029/0030 a Brand account is capped at one workspace (existing workspaces are kept) and no longer sees advanced sections. To keep the founder account fully featured, open Admin, find the account and apply the "Founding partner" or "Unlimited, at cost" preset, or set its plan to Agency Pro. Until then it will behave as a Brand account.

## 7. Known limitations and deferred work

Not built, and why:
- **Assessment tab progressive-disclosure restructure.** Substantial UI redesign; labels and statuses are consistent but the duplication between placement comparison and per-placement sections remains.
- **Stage-by-stage processing states** (validation, transcription, evaluating placements…). Analysis is one server call, so only "uploading" and "analysing" are known; adding more needs streaming or a job table. No progress percentages are shown, deliberately. There is no transcription step in the pipeline, so no transcript-derived findings exist.
- **Verified-by-revision for resolved tasks.** Resolved is labelled honestly; automatic verification against the next analysis is not built.
- **Library:** editable display names, bulk selection and export from selection, saved filters, pagination, contextual comparison. Creative comparison and a benchmarking dashboard remain hidden and are still marked "Coming soon" on the website.
- **Grouping** works for analyses that recorded a content hash; older analyses without one stand alone.
- **Brand intelligence, guideline PDF ingestion, saved workspace defaults on the server, white-label live preview, client logos.** P2 or not approved.
- **Analytics:** report-viewed is server-side only (no browser SDK); Stripe is not integrated, so `subscription_started` is defined but not emitted.
- **Older stored task statuses** keyed to fix-plan edits that now fold into another task will not carry across; the tasks are still all there.
- Insights and Overview read up to 5,000 recent analyses.

## 8. Testing results

- `tsc --noEmit`, `eslint src scripts`, `next build`: pass.
- Logic and integration tests (all pass): entitlements 85, entitlement loader 10, plans 15, audio 23 (real ffmpeg-generated files incl. the reported case), recommendations 32, analytics 19, portfolio 13, insights 16, grouping 7, presentation 33, methodology 39, pipeline 18.
- Migrations 0028 to 0031 apply cleanly in order, are idempotent, and preserve existing data (tested with team-plan and co-branded accounts).
- Responsive: the report across 1440, 1280, 1024, 768 and 390 px and all five tabs: no horizontal overflow or clipped elements.
- Not tested: anything against live Supabase, Stripe, PostHog or Vercel; real Claude analyses after the prompt change; screen-reader testing of the new slider (semantics and keyboard operation were verified, not a screen reader).

## 9. Before this ships

1. Run migrations 0028, 0029, 0030, 0031 in Supabase, in order.
2. Give the founder account an entitlement preset (see section 6).
3. Optional: set `POSTHOG_KEY`, `POSTHOG_HOST`, `ANALYTICS_SALT`; set `PLATFORM_ADMIN_EMAILS`.
4. Run one real analysis end to end and open its report, shared link and PDF on production.
