# Signal analysis safeguards

What protects an organisation's allowance and the model bill when analyses are started. All of it is server-side, in
`src/app/api/signal/analyze/route.ts` and `src/lib/signal/usage.ts`; the decisions are pure functions in
`src/lib/signal/request-guards.ts` with unit tests beside them.

| Safeguard | Where | Behaviour |
|---|---|---|
| Monthly allowance | `checkAllowance` | Counted from `signal_assets` (failed runs and reused answers are free). 429 when used up. |
| Concurrent runs | `checkAllowance` | At most `MAX_CONCURRENT` (5) `processing` rows per organisation. |
| Start rate | `checkAllowance` | At most `MAX_STARTS_PER_MINUTE` (12) new rows per organisation per minute. |
| Duplicate request | analyse route | A second request for an upload that is already `processing` (and not stale) or `done` returns 409 with the existing `assetId`; no row, no model call. A failed or crashed run may be started again. |
| Crashed runs | `closeStaleRuns` | A row still `processing` after `STALE_MINUTES` (10) is closed as `failed` at the next start, which returns its credit and frees its concurrency slot. |
| Model call bounds | `createAnthropicClient` | `timeout` 100 s, `maxRetries` 2 (rate limits, overload and network errors), so a hung call cannot outlive the 300 s function. |
| Reused answers | `signal_analysis_cache` | The model's judgement for an identical file, per organisation and per `AI_VERSION`, is reused at no cost. |
| Re-run of transient failures | `retry-run.ts`, `/api/cron/analysis-retry` | Up to two automatic re-runs of a failed analysis whose cause was outside the file (see below). |
| Version record | `analysis_meta` | Each analysis stores `methodologyVersion`, `aiVersion` (`model/pPROMPT_VERSION`), tokens and whether it was cached. |

## Automatic re-runs of failed analyses

A run that fails for a reason outside the file is queued to run again, so the person finds a finished report instead of a
failure to retry by hand. The pieces:

- **Which failures:** `errorClassOf` sorts a failure into `provider` (the AI service busy, rate limited or unreachable),
  `timeout`, `download`, `persist`, `stale` (the function was stopped) or `analysis` (inside the pipeline). Only
  `provider`, `timeout`, `download` and `persist` are re-run. `analysis` (an unreadable or unsupported file) would fail the
  same way again, and `stale` means it ran for minutes before being stopped, so another try would spend the same minutes.
- **How many, and when:** the first run plus at most three automatic re-runs (`MAX_RETRIES` 3, so `MAX_ATTEMPTS` 4), after 5, 15 and then 60 minutes. If the third re-run fails too, it is left for the person to retry by hand. On the Hobby plan the job runs once a day, so each pass starts at most one re-run of a given analysis: three re-runs take three days there. The run records
  `attempts`, `retry_after` and `error_class` (migration `0035_analysis_retries.sql`).
- **Who runs them:** `/api/cron/analysis-retry` (`CRON_SECRET`), through `retryDueAnalyses` in `retry-run.ts`. It runs `runAnalysis`
  (`run-analysis.ts`, the same code as the analyse route) on the failed row, so one upload stays one report and costs one credit.
  Credit comes back if the re-run fails again, because failed runs are free.
- **Safeguards:** a re-run is dropped if the person already retried the upload by hand (`supersededBy`); it passes the same
  monthly and concurrent limits as a new analysis (it waits, without using an attempt, if they say no); it is claimed with an
  update that only matches a still-failed row, so two passes cannot run it twice; one pass stops starting new runs after 120 s.
- **What the person sees:** while a re-run is queued the failure message says Signal will try again and the "Analysis failed"
  notification is held back. If the last try fails, the notification goes out as before.
- **Schedule:** `vercel.json` runs it once a day, because Hobby plans allow daily crons only (see `INTEGRATIONS.md`). On Pro
  change it to `*/5 * * * *` and a re-run starts within minutes of its backoff.
- **Before migration 0035 is applied:** the failure is saved as before, nothing is queued and the cron reports `ready: false`.

Failure alerts are described in `docs/signal-alerts.md`.

Not done: a check of these limits and of the re-run queries against a real database (the decisions are unit-tested; the queries
were not run here because Supabase is not connected in development).
