import { after, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireOrg } from "@/lib/signal/org";
import { recoverIncomplete } from "@/lib/signal/recover-run";
import { flushLogs } from "@/lib/posthog-logs";

// Retry an analysis that finished without a readiness score (lib/signal/recover-run.ts). Members and above, in the analysis's own
// workspace. Runs with the service role after the workspace check, like the asset routes beside it.
export const runtime = "nodejs";
// Equal to ANALYSIS_MAX_SECONDS (lib/signal/request-guards.ts): a literal, because Next reads it at build time.
export const maxDuration = 800;

export async function POST(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireOrg("member");
  if (!auth.ok) return auth.response;
  const { id } = await ctx.params;
  after(() => flushLogs());
  const outcome = await recoverIncomplete(createAdminClient(), { assetId: id, orgId: auth.org?.id ?? null, user: { id: auth.user.id, email: auth.user.email ?? null }, schedule: after });
  if (!outcome.ok) return NextResponse.json({ error: outcome.message, code: outcome.code }, { status: outcome.status });
  return NextResponse.json({ ok: true, scored: outcome.scored });
}
