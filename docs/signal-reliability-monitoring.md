# Signal reliability monitoring

How to measure what customers actually experience, without a customer-facing dashboard. Every figure comes from what each analysis
already records (`signal_assets.analysis_meta`) or from the per-run log events; none reads creative content, transcripts or text.
Added 17 December 2026 (sprint section 15).

## What is recorded

Per analysis, in `analysis_meta`:

| Field | Meaning |
|---|---|
| `v3Run.evidence.attempts[]` | One entry per frame-reading attempt: `problem` (null when usable), `ms`, `outputTokens`, `stop` |
| `v3Run.evidence.source` | `"retained"` when the analysis was read again from its saved frames (recovery) |
| `v3Run.evidence.ms`, `v3Run.assessment.ms`, `v3Run.transcription.ms`, `v3Run.totalMs` | Stage times |
| `v3Run.evidence.tokens`, `v3Run.assessment.tokens` | Input and output tokens per model stage (0 when served from the cache) |
| `v3Run.evidence.cached`, `v3Run.assessment.cached` | Cache reuse |
| `v3Evidence.problem` | Why the frame reading was unusable: `unreadable`, `cut_off`, `refused`, `no_frames`, `few_frames`, `no_understanding` |
| `completeness.scored`, `completeness.state` | Whether it carries a score |
| `recoveries`, `autoRecoveries` | Manual and automatic recoveries so far |
| `versions` | Methodology, evidence, assessment, transcription and validation versions it was made with |

Per run, log events (PostHog logs): `signal analysis reliability` (attempts, stage, timings, tokens, cache, versions),
`signal analysis quality` (how often each output check acted, including heading fallbacks), `signal analysis auto recovery requested`,
`signal analysis auto recovery`, `signal analysis failed` (provider errors, with an error class).

Failure stages (`EVIDENCE_FAILURE` in `src/lib/signal/v3/evidence-prompt.ts`): `response_validation` (unreadable answer),
`response_cut_off`, `provider_refusal`, `insufficient_visual_evidence`, `partial_visual_evidence`. A provider that is down, slow or
limiting requests throws and is recorded as a failed run (`status = 'failed'`, retried by the daily job), not as an incomplete analysis.

## Queries (Supabase SQL editor, read-only)

First-attempt completion of the frame reading, and eventual completion, over the last 30 days (methodology 3 videos, statics and
carousels; failed runs counted, never excluded):

```sql
with runs as (
  select id, format, status,
         analysis_meta->'v3Run'->'evidence'->'attempts'->0->>'problem' as first_problem,
         (analysis_meta->'v3Run'->'evidence'->'attempts'->0) is not null as has_attempt,
         coalesce((analysis_meta->'completeness'->>'scored')::boolean, status = 'done') as scored,
         coalesce((analysis_meta->>'autoRecoveries')::int, 0) + coalesce((analysis_meta->>'recoveries')::int, 0) as recoveries
  from signal_assets
  where created_at > now() - interval '30 days' and methodology_version like '3%'
)
select count(*) as analyses,
       count(*) filter (where has_attempt and first_problem is null) as first_attempt_ok,
       round(100.0 * count(*) filter (where has_attempt and first_problem is null) / nullif(count(*) filter (where has_attempt), 0), 1) as first_attempt_pct,
       count(*) filter (where scored) as eventually_scored,
       round(100.0 * count(*) filter (where scored) / nullif(count(*), 0), 1) as eventual_pct,
       count(*) filter (where status = 'failed') as failed_runs,
       count(*) filter (where recoveries > 0) as recovered_or_retried
from runs;
```

Note: a recovery replaces `analysis_meta`, so `attempts` then describes the recovery run. The first run's outcome survives in the
`signal analysis reliability` log events (`recovery: false`), which are the source for first-attempt completion once recoveries happen.

Failure stages:

```sql
select analysis_meta->'v3Evidence'->>'problem' as problem, count(*)
from signal_assets
where created_at > now() - interval '30 days' and analysis_meta->'v3Evidence'->>'problem' is not null
group by 1 order by 2 desc;
```

Time and tokens per analysis (fresh model work only):

```sql
select format,
       round(avg((analysis_meta->'v3Run'->>'totalMs')::int) / 1000.0, 1) as avg_total_s,
       round(avg((analysis_meta->'v3Run'->'evidence'->>'ms')::int) / 1000.0, 1) as avg_reading_s,
       round(avg((analysis_meta->'v3Run'->'evidence'->'tokens'->>'output')::int)) as avg_reading_output_tokens,
       round(avg((analysis_meta->'v3Run'->'assessment'->'tokens'->>'output')::int)) as avg_assessment_output_tokens,
       count(*) filter (where (analysis_meta->'v3Run'->'evidence'->>'cached')::boolean) as reading_cache_hits,
       count(*) as n
from signal_assets
where created_at > now() - interval '30 days' and analysis_meta ? 'v3Run'
group by 1;
```

Estimated cost per analysis: multiply the token figures by the provider's current prices for the model in use. Prices are never
assumed here.

## Output checks

The `signal analysis quality` event counts how often each check acted on an analysis's recommendations, including `TITLE_FALLBACK` (no
complete heading could be made from the instruction, so a complete action for its check was used) and consolidations. Reports apply the
current rules on every read; the counts at generation are the generation-time picture.
