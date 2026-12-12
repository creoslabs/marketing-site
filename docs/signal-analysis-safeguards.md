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
| Version record | `analysis_meta` | Each analysis stores `methodologyVersion`, `aiVersion` (`model/pPROMPT_VERSION`), tokens and whether it was cached. |

Not done, and needing an owner decision or a live environment: alerting on failure rates (PostHog alerts are configured in
PostHog, not in code), a queue with automatic re-runs of failed analyses (today a failed run is retried by the person), and
a check of these limits against a real database (the checks above are unit-tested as decisions; the queries were not run
here because Supabase is not connected in development).
