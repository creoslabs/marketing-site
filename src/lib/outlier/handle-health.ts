// Scheduling and failure rules for scraped handles. Pure functions, no I/O,
// so the cron route and the tests share exactly one definition.

export type Cadence = "auto" | "daily" | "weekly";
export const CADENCES: Cadence[] = ["auto", "daily", "weekly"];
export const CADENCE_LABEL: Record<Cadence, string> = { auto: "Auto", daily: "Daily", weekly: "Weekly" };

export function isCadence(value: unknown): value is Cadence {
  return value === "auto" || value === "daily" || value === "weekly";
}

// A handle is paused after this many failed pulls in a row.
export const FAILURE_PAUSE_THRESHOLD = 3;

// "Auto" pulls a creator daily once they post at least this often, and weekly
// below it — a quiet account gains nothing from being re-scraped every day.
export const BUSY_POSTS_PER_WEEK = 3;

const HOUR_MS = 60 * 60 * 1000;
// A pull counts as due a little before its interval is up, so a cron that
// fires a few minutes early doesn't skip a whole extra period.
const DUE_BUFFER_HOURS = 4;

export function cadenceIntervalHours(cadence: Cadence, postsLast7Days: number): number {
  if (cadence === "daily") return 24;
  if (cadence === "weekly") return 24 * 7;
  return postsLast7Days >= BUSY_POSTS_PER_WEEK ? 24 : 24 * 7;
}

// `baseIntervalHours` is the account-wide floor (OUTLIER_PULL_INTERVAL_HOURS):
// no handle is pulled more often than that, whatever its own cadence says.
export function isHandleDue(
  handle: { cadence: Cadence; lastPulledAt: string | null; postsLast7Days: number },
  nowMs: number,
  baseIntervalHours = 24
): boolean {
  if (!handle.lastPulledAt) return true;
  const last = new Date(handle.lastPulledAt).getTime();
  if (Number.isNaN(last)) return true;
  const interval = Math.max(baseIntervalHours, cadenceIntervalHours(handle.cadence, handle.postsLast7Days));
  return nowMs - last >= (interval - DUE_BUFFER_HOURS) * HOUR_MS;
}

// What a failed pull does to a handle. Failures caused by the key or the
// Apify limit are never the handle's fault (every handle would fail the same
// way), so they don't count toward pausing it.
export function afterFailure(
  previousFailures: number,
  kind: "limit" | "token" | "other"
): { failures: number; pause: boolean } {
  if (kind !== "other") return { failures: previousFailures, pause: false };
  const failures = previousFailures + 1;
  return { failures, pause: failures >= FAILURE_PAUSE_THRESHOLD };
}
