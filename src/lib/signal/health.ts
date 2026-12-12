import type { SupabaseClient } from "@supabase/supabase-js";
import { track } from "@/lib/analytics";

// A check that Signal is analysing creative, run on a schedule. One bad file is normal; a burst of failures is not (the AI
// service is down, storage is unreachable, a deploy broke the pipeline). When the burst is big enough this raises one
// PostHog event, `analysis_failure_spike`, that an alert can be set on (docs/signal-alerts.md). It does not message anyone
// itself: who is told, and how, is configured in PostHog.

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- this project doesn't generate a Database type for the Supabase client.
type Db = SupabaseClient<any>;

export const HEALTH_WINDOW_MINUTES = 60;
// At least this many failures in the window, and at least this share of the runs that were attempted.
export const SPIKE_MIN_FAILED = 3;
export const SPIKE_MIN_SHARE = 0.4;

export type HealthCounts = { runs: number; failed: number };

// Pure, so the thresholds can be tested. A couple of failures out of a handful of runs is not a spike; three out of three is.
export function isFailureSpike({ runs, failed }: HealthCounts): boolean {
  if (runs <= 0) return false;
  return failed >= SPIKE_MIN_FAILED && failed / runs >= SPIKE_MIN_SHARE;
}

export async function checkAnalysisHealth(admin: Db, now = new Date()): Promise<HealthCounts & { spike: boolean; ok: boolean }> {
  const since = new Date(now.getTime() - HEALTH_WINDOW_MINUTES * 60_000).toISOString();
  const base = () => admin.from("signal_assets").select("id", { count: "exact", head: true }).gte("created_at", since);
  const [all, failed] = await Promise.all([base(), base().eq("status", "failed")]);
  if (all.error || failed.error) return { runs: 0, failed: 0, spike: false, ok: false };
  const counts = { runs: all.count ?? 0, failed: failed.count ?? 0 };
  const spike = isFailureSpike(counts);
  if (spike) {
    // One event per hour however often the check runs, so an alert on it is one alert, not a stream.
    const bucket = now.toISOString().slice(0, 13);
    track({ userId: "system", event: "analysis_failure_spike", properties: { runs: counts.runs, failed_runs: counts.failed, window_minutes: HEALTH_WINDOW_MINUTES }, dedupe: ["spike", bucket] });
  }
  return { ...counts, spike, ok: true };
}

