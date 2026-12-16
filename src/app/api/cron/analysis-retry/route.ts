import { NextResponse, after } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { retryDueAnalyses } from "@/lib/signal/retry-run";
import { checkAnalysisHealth } from "@/lib/signal/health";
import { recoverIncomplete } from "@/lib/signal/recover-run";
import { AUTO_RECOVERY_DELAY_MS } from "@/lib/signal/auto-recover";
import { flushLogs, logEvent } from "@/lib/posthog-logs";

// Re-runs analyses that failed for a reason outside the file (a busy AI service, a dropped connection, a stopped function),
// then checks whether failures are piling up. See lib/signal/retry-run.ts and lib/signal/health.ts.
//
// vercel.json runs it once a day, because Hobby plans allow daily crons only. On Pro, change the schedule to every 5 minutes
// (`*/5 * * * *`) and a failed analysis is picked up shortly after its backoff (5, 15, then 60 minutes) instead of the next day.
export const runtime = "nodejs";
// Equal to ANALYSIS_MAX_SECONDS (lib/signal/request-guards.ts): a literal, because Next reads it at build time.
export const maxDuration = 300;

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) return NextResponse.json({ error: "CRON_SECRET not configured." }, { status: 503 });
  if (request.headers.get("authorization") !== `Bearer ${cronSecret}`) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let admin;
  try {
    admin = createAdminClient();
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Not configured." }, { status: 503 });
  }

  const retries = await retryDueAnalyses(admin, { schedule: after });
  const health = await checkAnalysisHealth(admin);
  return NextResponse.json({ retries, health });
}

// POST: the automatic recovery of one analysis whose frames could not be read (lib/signal/auto-recover.ts, SIG-029). Called once,
// server to server, by the run that saved the incomplete analysis, so the recovery has a request (and a time limit) of its own. It lives
// in this route rather than its own: the Hobby plan allows 12 functions per deployment and this one already has the same secret and time
// limit (a separate route made a thirteenth and the 17 Dec deploy was refused).
export async function POST(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) return NextResponse.json({ error: "CRON_SECRET not configured." }, { status: 503 });
  if (request.headers.get("authorization") !== `Bearer ${cronSecret}`) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { assetId?: unknown } | null;
  const assetId = typeof body?.assetId === "string" && /^[0-9a-f-]{36}$/i.test(body.assetId) ? body.assetId : null;
  if (!assetId) return NextResponse.json({ error: "assetId required." }, { status: 400 });

  let admin;
  try {
    admin = createAdminClient();
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Not configured." }, { status: 503 });
  }
  const { data: row } = await admin.from("signal_assets").select("id, org_id, user_id").eq("id", assetId).maybeSingle<{ id: string; org_id: string | null; user_id: string }>();
  if (!row) return NextResponse.json({ error: "Not found." }, { status: 404 });

  // The caller only needs to know the recovery was accepted; it runs after the response, inside this request's own time limit.
  after(async () => {
    await new Promise((r) => setTimeout(r, AUTO_RECOVERY_DELAY_MS));
    const outcome = await recoverIncomplete(admin, { assetId: row.id, orgId: row.org_id, user: { id: row.user_id, email: null }, schedule: after, automatic: true });
    logEvent("info", "signal analysis auto recovery", { posthogDistinctId: row.user_id, asset_id: row.id, ok: outcome.ok, scored: outcome.ok ? outcome.scored : false, code: outcome.ok ? null : outcome.code });
    await flushLogs();
  });
  return NextResponse.json({ accepted: true }, { status: 202 });
}
