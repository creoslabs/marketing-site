import { NextResponse, after } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { recoverIncomplete } from "@/lib/signal/recover-run";
import { AUTO_RECOVERY_DELAY_MS } from "@/lib/signal/auto-recover";
import { flushLogs, logEvent } from "@/lib/posthog-logs";

// The automatic recovery of an analysis whose frames could not be read (lib/signal/auto-recover.ts, SIG-029). Called once, server to
// server, by the run that saved the incomplete analysis, so the recovery has a request (and a time limit) of its own. Not a schedule:
// nothing in vercel.json calls it.
export const runtime = "nodejs";
// Equal to ANALYSIS_MAX_SECONDS (lib/signal/request-guards.ts): a literal, because Next reads it at build time.
export const maxDuration = 300;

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
