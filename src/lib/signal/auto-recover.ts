// Automatic recovery of an analysis whose frames could not be read (SIG-029).
//
// On the Hobby plan an analysis has one 300-second request, and reading a long video's frames takes about a minute, so a second
// attempt never fits after the first (request-guards.ts roomForAnotherAttempt). When the first reading comes back unusable, the run is
// saved as incomplete (not charged) and, once, handed to a fresh request with its own time: the internal route
// /api/cron/analysis-recover, which reads the video again from its saved frames (recover-run.ts) and charges only if it can be scored.
//
// Bounded: one automatic recovery per analysis, recorded in analysis_meta.autoRecoveries; the atomic claim in recover-run.ts stops two
// runs of the same analysis; a recovery is never itself followed by another automatic one.

export const MAX_AUTO_RECOVERIES = 1;
// How long the fresh request waits before reading again: a short pause, in case the failure was a passing condition at the provider.
export const AUTO_RECOVERY_DELAY_MS = 5_000;

type Meta = Record<string, unknown> | null | undefined;

// Whether a just-saved run should be handed to an automatic recovery: it could not be scored, the reason is a frame reading that
// another attempt can plausibly fix, and it has not been recovered automatically before. Pure, for testing.
export function shouldAutoRecover(args: { meta: Meta; format: string; automatic?: boolean }): boolean {
  if (args.automatic || !args.meta) return false;
  const completeness = args.meta.completeness as { scored?: boolean } | undefined;
  if (!completeness || completeness.scored !== false) return false;
  const problem = (args.meta.v3Evidence as { problem?: unknown } | undefined)?.problem;
  if (typeof problem !== "string" || !RECOVERABLE.has(problem)) return false;
  const done = Number(args.meta.autoRecoveries ?? 0) || 0;
  return done < MAX_AUTO_RECOVERIES && ["video", "static", "carousel"].includes(args.format);
}
const RECOVERABLE = new Set(["unreadable", "no_understanding", "cut_off", "no_frames", "few_frames"]);

// Where this deployment answers. Server-to-server only: the route checks CRON_SECRET.
export function internalBaseUrl(env: Record<string, string | undefined> = process.env): string | null {
  const explicit = env.SIGNAL_INTERNAL_BASE_URL?.trim() || env.NEXT_PUBLIC_SITE_URL?.trim();
  if (explicit) return explicit.replace(/\/$/, "");
  if (env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`;
  if (env.VERCEL_URL) return `https://${env.VERCEL_URL}`;
  return null;
}

// Asks the internal route to recover this analysis in a fresh request. Never throws: a recovery that cannot be requested leaves the
// analysis as it is (incomplete, retryable by the person), and the reason is returned for the log.
export async function requestAutoRecovery(assetId: string, fetcher: typeof fetch = fetch): Promise<{ ok: boolean; reason?: string }> {
  const base = internalBaseUrl();
  const secret = process.env.CRON_SECRET;
  if (!base || !secret) return { ok: false, reason: !base ? "no_base_url" : "no_secret" };
  try {
    const res = await fetcher(`${base}/api/cron/analysis-recover`, { method: "POST", headers: { authorization: `Bearer ${secret}`, "content-type": "application/json" }, body: JSON.stringify({ assetId }) });
    return res.ok ? { ok: true } : { ok: false, reason: `status_${res.status}` };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.name : "request_failed" };
  }
}
