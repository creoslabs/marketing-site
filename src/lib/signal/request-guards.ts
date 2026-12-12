// The decisions behind the analysis route's safeguards, kept pure so they can be tested without a database.
//
// An analysis spends real money, so three things are checked before one starts: the same upload is not
// analysed twice by a repeated request, a burst of requests cannot outrun the monthly count, and a run that
// crashed is not allowed to hold a place (or a credit) forever.

// The function is allowed 300 seconds (maxDuration in the analyse route). A run still marked "processing"
// well after that has crashed; ten minutes leaves room for clock differences and a slow database.
export const STALE_MINUTES = 10;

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
