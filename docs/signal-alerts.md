# Signal alerts

Alerts are created in PostHog, not in code: PostHog holds the destination (Slack, email, webhook) and the thresholds people can
change without a deploy. What the code does is make sure there is something reliable to alert on. Nothing here is live until
someone sets it up in the PostHog project; nothing in the app sends an alert itself.

## Events the app raises

| Event | When | Properties |
|---|---|---|
| `analysis_failed` | A run failed (every try, not only the last) | `format`, `error_class` (`provider`, `timeout`, `download`, `persist`, `stale`, `analysis`), `attempt`, `will_retry`, `duration_ms` |
| `analysis_retry_started` | The retry job began an automatic re-run | `format`, `attempt` |
| `analysis_retry_exhausted` | The last allowed try failed too | `format`, `error_class`, `attempt` |
| `analysis_failure_spike` | At least 3 failures, and 40% or more of the runs, in the last hour (`health.ts`). Raised by the retry job, at most once an hour | `runs`, `failed_runs`, `window_minutes` |
| `$exception` | Uncaught errors in the browser (posthog-js) | PostHog's own |

`analysis_failure_spike` is the one to page on. It has the threshold built in, so the alert is simply "any occurrence".
Platform-admin accounts are left out of `analysis_failed` and the retry events (they are tracked as internal); the spike
event is system-level and is not.

## Alerts to create in PostHog

Create each as an insight, then **Alerts → New alert** on it, with a destination (Slack channel or email) under
**Project settings → Destinations** or the alert's own notify list.

1. **Failure spike** (page on this)
   - Insight: Trends, event `analysis_failure_spike`, total count, hourly interval.
   - Alert: value above `0`, check hourly. Notify the on-call person.
2. **Failed after every try**
   - Insight: Trends, event `analysis_retry_exhausted`, total count, daily.
   - Alert: value above `0`, check daily. These are analyses a person is still waiting on.
3. **Failure share, by class**
   - Insight: Trends, `analysis_failed` broken down by `error_class`, formula `A / analysis_started`.
   - Alert: above 20% for a day. A rise in `provider` means the AI service; `download` or `persist`, storage.
4. **Browser errors**
   - Insight: Trends, `$exception`, total count, hourly.
   - Alert: above a number that suits normal traffic (start at 20 an hour) so a deploy that breaks a screen is noticed.
5. **Model spend** (cost)
   - Insight: Trends, `$ai_generation`, sum of `$ai_total_cost_usd`, daily.
   - Alert: above the daily figure that would be a surprise for the current plans.

## What the retry job needs to run

- `CRON_SECRET` set (the same value the other cron routes use) and the job in `vercel.json` (`/api/cron/analysis-retry`).
- Migration `0035_analysis_retries.sql` applied. Until then the job reports `ready: false` and no failure is queued.
- The spike check needs only the database and `NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN` (or `POSTHOG_KEY`) on the server.
- On Hobby the job runs once a day, so a spike is noticed once a day. Change the schedule to `*/10 * * * *` on Pro for hourly
  detection (see `docs/signal-analysis-safeguards.md`).

## Not covered

- Infrastructure outages (Vercel, Supabase) that stop the app from running at all: nothing in the app can report that. Use the
  hosts' own status alerts, or an uptime monitor on the sign-in page.
- A check that the alerts are delivered: send a test notification from each alert after creating it.
