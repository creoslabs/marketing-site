// The decisions behind the analysis route's safeguards, kept pure so they can be tested without a database.
//
// An analysis spends real money, so three things are checked before one starts: the same upload is not
// analysed twice by a repeated request, a burst of requests cannot outrun the monthly count, and a run that
// crashed is not allowed to hold a place (or a credit) forever.

// The function is allowed 300 seconds (maxDuration in the analyse route). A run still marked "processing"
// well after that has crashed; ten minutes leaves room for clock differences and a slow database.
export const STALE_MINUTES = 10;

// The longest a request that runs an analysis may take: the analyze, retry and retry-cron routes' maxDuration (each route must state it
// as a literal; analysis-time.test.ts keeps them equal to this). 300 seconds is the most the Hobby plan allows: a deploy with 800 was
// refused (2026-12-16, "maxDuration between 1 and 300 for plan hobby"). A run that would not fit ends as incomplete (not charged,
// retryable) before the host cuts it off, using the deadline below. On Pro with Fluid compute this can go up to 800: change it here and
// in the three routes together.
export const ANALYSIS_MAX_SECONDS = 300;
// Kept back at the end for saving the result and closing the run.
export const SAVE_RESERVE_MS = 40_000;
// When a run that started at `startedAt` must have finished its model calls.
export const analysisDeadline = (startedAt: number) => startedAt + ANALYSIS_MAX_SECONDS * 1000 - SAVE_RESERVE_MS;
// Whether a second model attempt fits before the deadline: the first attempt's time again, and half as much more (a second attempt is
// given a larger budget), plus what must still run after it. When it does not fit, the run ends as incomplete (not charged, retryable)
// instead of being cut off by the host.
export function roomForAnotherAttempt(a: { deadline?: number | null; now: number; lastAttemptMs: number; reserveMs: number }): boolean {
  if (!a.deadline) return true;
  return a.now + a.lastAttemptMs * 1.5 + a.reserveMs <= a.deadline;
}

// At most this many analyses may be started by one organisation in a minute. The concurrency cap (usage.ts)
// limits how many run together; this limits how fast new ones may be queued behind them.
export const MAX_STARTS_PER_MINUTE = 12;

export type ExistingRun = { id: string; status: string; createdAt: string };

export function staleBefore(now: Date): Date {
  return new Date(now.getTime() - STALE_MINUTES * 60_000);
}

// A repeated request for an upload that already has a live or finished analysis is the same request: it must
// not create a second row (and a second model call). A failed run, or one that crashed, may be started again.
export function duplicateOf(existing: ExistingRun[], now: Date): ExistingRun | null {
  const cutoff = staleBefore(now).getTime();
  const live = existing
    .filter((r) => r.status === "done" || (r.status === "processing" && new Date(r.createdAt).getTime() >= cutoff))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return live[0] ?? null;
}

export function duplicateMessage(run: ExistingRun): string {
  return run.status === "done"
    ? "This file has already been analysed. Open it from your library."
    : "This file is already being analysed. It will appear in your library when it finishes.";
}

export function startedTooFast(startedInLastMinute: number): boolean {
  return startedInLastMinute >= MAX_STARTS_PER_MINUTE;
}

export const TOO_FAST_MESSAGE = "Analyses are being started very quickly for this organisation. Wait a moment, then try again.";
export const STALE_RUN_ERROR = "The analysis didn't finish and was stopped. It wasn't counted against your allowance.";

// ---------------------------------------------------------------------------
// Automatic re-runs
// ---------------------------------------------------------------------------

// A failure is put into a coarse class. Only the class (never the message, which can name a file) is stored on the
// run and sent to analytics. Order matters: the most specific match wins.
export type ErrorClass = "stale" | "provider" | "timeout" | "download" | "persist" | "analysis";

export function errorClassOf(message: string): ErrorClass {
  if (message === STALE_RUN_ERROR) return "stale";
  if (/overloaded|rate.?limit|too many requests|\b(429|500|502|503|504|529)\b|econnreset|etimedout|socket hang up|fetch failed|network|service unavailable|bad gateway/i.test(message)) return "provider";
  if (/timeout|timed out|aborted/i.test(message)) return "timeout";
  if (/download/i.test(message)) return "download";
  if (/keyframe|persist/i.test(message)) return "persist";
  return "analysis";
}

// Worth a second try: the cause is outside the file (the AI service was busy, a network blip, a storage hiccup). A run that
// failed inside the analysis itself (an unreadable or unsupported file) would fail the same way again, and each try costs real
// money, so those are left for the person. So is a run that crashed ("stale"): it ran for minutes before the function was
// stopped, which points at the file being too heavy for the limit, and trying again would spend the same minutes again.
const TRANSIENT: ErrorClass[] = ["provider", "timeout", "download", "persist"];

// A failed analysis is re-run automatically at most three times. After the third re-run fails it is left for the person.
export const MAX_RETRIES = 3;
// The first run plus the re-runs.
export const MAX_ATTEMPTS = 1 + MAX_RETRIES;

// Minutes to wait after the failure before the next try: long enough for a busy provider to recover, short enough that the
// person is still waiting for the result.
const BACKOFF_MINUTES = [5, 15, 60];

export type RetryDecision = { retry: false; reason: "permanent" | "exhausted" } | { retry: true; at: Date };

export function retryDecision(args: { attempts: number; errorClass: ErrorClass; now: Date }): RetryDecision {
  if (!TRANSIENT.includes(args.errorClass)) return { retry: false, reason: "permanent" };
  if (args.attempts >= MAX_ATTEMPTS) return { retry: false, reason: "exhausted" };
  const wait = BACKOFF_MINUTES[Math.min(args.attempts, BACKOFF_MINUTES.length) - 1] ?? BACKOFF_MINUTES[BACKOFF_MINUTES.length - 1];
  return { retry: true, at: new Date(args.now.getTime() + wait * 60_000) };
}

// A re-run is dropped when the person got there first: a newer run of the same upload is live or finished.
export function supersededBy(self: string, runs: ExistingRun[], now: Date): ExistingRun | null {
  return duplicateOf(runs.filter((r) => r.id !== self), now);
}

// What the person is told when a run failed but another try is queued. The real message stays on the run.
export const RETRY_QUEUED_MESSAGE = "Signal couldn't finish this analysis just now and will try again automatically. It will appear in your library when it's done, and it won't be counted twice.";
