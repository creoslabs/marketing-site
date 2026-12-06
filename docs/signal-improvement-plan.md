# Signal: creative analysis and reporting improvements

Audit, architecture, schema and plan. Written before implementation, against the code as it stands on 2026-12-07.

## 1. Audit of the existing implementation

### How an analysis works today
1. **Upload** → file goes straight to Storage; `/api/signal/analyze` downloads it.
2. **Probe** (`media.ts`) → ffprobe gives duration, width, height only (no container or codec).
3. **Sample** → up to 12 JPEG frames at **480px wide**, one per whole second (evenly spaced across the clip).
4. **One Claude call** (`claude.ts`, `claude-sonnet-5`, forced tool call) returns: 6 judged criteria, one pair of safe-zone numbers, hook timestamps, an average seconds-per-cut, 5-8 findings, beats, momentum, top fix, fix plan.
5. **Code** (`criteria.ts`, `pipeline.ts`) turns those measurements into per-placement criteria (aspect, resolution, duration, audio onset via ffmpeg `silencedetect`, safe zone, cut pace, four hook checks) and computes the score.
6. **Persist** → `signal_assets`, `signal_criteria`, `signal_platform_scores`, `signal_findings`, `signal_frames`, `signal_beats`. The video is deleted afterwards; frames stay.

### Scoring methodology as it exists
- One number per placement: **mean of all criteria, equal weight**, pass = 1, partial = 0.5, fail = 0.
- Technical and strategic checks are **in the same average**. `tier` (1 or 2) is a label only; it never changes the score.
- No campaign objective, no weighting, **no methodology version stored**, and no guarantee that the same file gives the same score twice (the AI call is repeated every time).
- Statuses are only pass / partial / fail. There is no "not applicable" or "unable to verify".

### What already exists, by requested item
| # | Item | State |
|---|---|---|
| 1 | Executive summary | **Missing.** Score ring, counts, top fix and beats exist but nothing summarises them. |
| 2 | Technical vs strategic | **Missing.** One flat list; "Duration" and "Safe zone" are judged the same way as "Native feel". |
| 3 | Campaign objective | **Missing.** |
| 4 | Independent platform assessments | **Mostly exists** (0017/0018, 0022): per-placement score and criteria, placement-readiness card. Missing: per-placement technical/strategic split and a consolidated "shared opportunities" view. |
| 5 | Top Fix | **Partial**: title, reason, criteria addressed, checks cleared. Missing: timestamps, expected benefit, priority. |
| 6 | Brand intelligence | **Missing.** Workspaces and clients exist (0024); no brand profile, no guideline parsing. |
| 7 | Version comparison | **Partial**: revision chain with scores (0014 + trail). Missing: category deltas, resolved / remaining / new findings. |
| 8 | White-label PDF | **Partial**: agency logo/name + "Prepared for" client (0024). Missing: three modes, brand colour, custom footer, contact, notes, stored preferences, entitlements. |
| 9 | PDF layout | **Weak**: US Letter, one continuous flow, no break control, no page numbers, no header/footer, **no thumbnails**. |
| 10 | Accuracy | **Five confirmed defects**, below. |
| 11 | Client insights | Partial building blocks (failure themes, streaks, per-client percentiles). No aggregation view. |
| 12 | Performance intelligence | Nothing stored that links an analysis to a live ad. |

### The five reported accuracy defects, with root causes
1. **`0:61`.** Every clock string is built as `0:${seconds padStart 2}` (`live-data.ts formatDuration`, `criteria.ts` duration and hook evidence, the Claude prompts' frame labels). There is no minutes carry.
2. **9:16 shown as 1.78:1.** `aspectRatioCriterion` prints `1 / ratio` for any portrait asset, and the report header hard-codes "9:16" for every video.
3. **Safe-zone contradiction.** The criterion's verdict comes from *one pair of numbers* the model reports as "worst case"; the timestamped finding is a *separate sentence* the model writes with its own `failure` flag. Two sources of truth.
4. **Median with one asset.** The median is the median of the asset's own score, and `MedianBar` draws it unconditionally (also in the PDF).
5. **Sampled-frame percentages.** The model writes strings such as "visible in 67%" from 12 sampled frames; nothing says they are samples, and nothing says which statements are measured versus inferred.

## 2. Architecture changes

- **Methodology module** (`methodology.ts`): versioned (`2.0.0`; legacy assets read as `1.0.0` and keep their stored score), defines categories, the objective weight table, status vocabularies and the readiness formula. One place; used by the pipeline, the dashboard and the PDF.
- **Two kinds of criterion.** Each criterion carries `kind` (technical | strategic), a `status` in that kind's own vocabulary, a `source` (measured | sampled | inferred) and a `category`. The existing `verdict` (pass / partial / fail) is kept, derived from `status`, so counts, themes, streaks, notifications and integrations keep working.
- **Deterministic wherever possible.** Aspect, resolution, file format, length and audio onset are computed from the file. **Cut frequency** moves from an AI estimate to ffmpeg scene detection. **Safe zone** becomes per-frame measurements, with the minimum and its timestamp computed in code; the timestamped safe-zone findings are generated from those same numbers and the model's own safe-zone narrative is dropped.
- **Consistency by caching, not temperature** (Sonnet 5 rejects sampling parameters). The structured AI result is cached per workspace by `sha256(file) + prompt/model version`. Re-uploading identical creative reuses it: same score, zero AI cost. Platforms and objective change only the code-side scoring, so they never change the AI part.
- **One authoritative result.** The PDF route stops accepting report data from the browser and builds it server-side from the stored analysis, through the same functions as the dashboard.
- **PDF renderer**: A4, content margins in code, running header and footer with page numbers via the print engine, `break-inside: avoid` on findings and rows, headings kept with their content, frame thumbnails embedded as data URLs.
- **Branding**: per-workspace report preferences plus a plan-to-entitlement map checked server-side.

## 3. Schema changes (migration `0025`)
| Table | Change |
|---|---|
| `signal_assets` | `objective`, `scoring_version`, `technical_score`, `strategic_score`, `content_hash`, `analysis_meta` (model, prompt version, sampled timestamps, token usage, cached flag), `exec_summary`, `top_fix_timestamps`, `top_fix_benefit`, `top_fix_priority` |
| `signal_criteria` | `kind`, `status`, `source`, `category`; `verdict` also allows `na` |
| `signal_platform_scores` | `technical_score`, `strategic_score` |
| `signal_analysis_cache` | new; `(org_id, content_hash, ai_version)` → result JSON; server-only |
| `organisations` | `plan`, `report_branding` (mode, colour, display name, footer, contact) |
| `signal_clients` | `logo_path` |

Later migrations: `brand_profiles` and `brand_documents` (P1), `ad_links` and `ad_performance` (P2). `analysis_meta` and `content_hash` are stored now so P2 can attach live-ad metrics to an exact analysis.

## 4. Plan, complexity and dependencies
| Pri | Item | Complexity | Depends on |
|---|---|---|---|
| P0 | Accuracy fixes (clock, ratio, median, provenance) | S | none |
| P0 | Methodology v2 + technical/strategic split + objective | L | migration 0025 |
| P0 | Deterministic cuts + per-frame safe zone + cache | M | methodology |
| P0 | Executive summary + Top Fix upgrade | M | methodology |
| P0 | PDF: A4, pagination, header/footer, thumbnails | L | server-side report input |
| P0 | White-label (3 modes, prefs, notes, entitlements, client logos) | L | PDF |
| P1 | Brand profiles + PDF extraction + Brand Alignment | XL | schema, one extra AI call per upload of a guideline PDF |
| P1 | Independent platform view (consolidated shared opportunities) | S-M | methodology |
| P1 | Version comparison (category deltas, finding diff) | M | methodology v2 stored on both |
| P1 | Client insights | M | methodology v2 history |
| P2 | Ad-account integration, performance validation | XL | `analysis_meta`, OAuth apps, platform review |

## 5. Decisions and open points
- **Objective weights are judgement, not empirical.** They are documented with reasons in `signal-methodology.md` and versioned so they can change.
- **Platform requirements** are kept in one table with a source URL and a verified date per value. Any value that could not be confirmed against an official page is flagged as such and is not enforced as a hard technical failure.
- **Entitlements** have no billing behind them yet; the plan is set per workspace (SQL) until a payment system exists.
- P1 and P2 are planned here and **not** implemented as part of P0.
