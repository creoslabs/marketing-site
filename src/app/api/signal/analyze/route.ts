import { NextResponse, after } from "next/server";
import { SUPPORTED_TYPES_TEXT, uploadKind } from "@/lib/signal/upload-types";
import { requireOrg } from "@/lib/signal/org";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkAllowance } from "@/lib/signal/usage";
import { duplicateMessage, duplicateOf, RETRY_QUEUED_MESSAGE } from "@/lib/signal/request-guards";
import { isObjective, type Objective } from "@/app/signal/methodology";
import { cleanName, isPlatform, MAX_CAMPAIGN_NAME, type Platform } from "@/app/signal/data";
import { flushLogs } from "@/lib/posthog-logs";
import { runAnalysis } from "@/lib/signal/run-analysis";

// Video analysis (ffmpeg + a Claude vision call per frame batch) can run
// well past Vercel's default 10s function timeout — this needs at least a
// Pro plan for the higher maxDuration to take effect.
export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(request: Request) {
  // Viewers can look but not analyse; everyone else needs a workspace role.
  const auth = await requireOrg("member");
  if (!auth.ok) return auth.response;
  const { user, org } = auth;
  // Deliver any PostHog log lines queued by this request once the response is out.
  after(() => flushLogs());

  const body = await request.json().catch(() => null);
  const storagePath = typeof body?.path === "string" ? body.path : null;
  const filename = typeof body?.filename === "string" ? body.filename : null;
  const format: "video" | "static" | null = body?.format === "video" || body?.format === "static" ? body.format : null;
  const platforms: Platform[] = Array.isArray(body?.platforms)
    ? [...new Set<Platform>(body.platforms.filter(isPlatform))]
    : [];
  if (platforms.length === 0) platforms.push("Meta");
  const revisionOf = typeof body?.revisionOf === "string" ? body.revisionOf : null;
  let objective: Objective | null = isObjective(body?.objective) ? body.objective : null;
  let clientId: string | null = typeof body?.clientId === "string" && body.clientId ? body.clientId : null;
  let campaign: string | null = cleanName(body?.campaign, MAX_CAMPAIGN_NAME);

  if (!storagePath || !filename || !format) {
    return NextResponse.json({ error: "Missing path, filename, or format." }, { status: 400 });
  }
  // The upload route makes the key `<user id>/<uuid>/<file name>`: nothing else is accepted, so a path that climbs out of the
  // person's own folder ("..") or names another folder can never be downloaded or deleted with the service role.
  if (!storagePath.startsWith(`${user.id}/`) || storagePath.split("/").some((part: string) => part === "." || part === "..") || !/^[^/]+\/[0-9a-f-]{36}\/[^/]+$/i.test(storagePath)) {
    return NextResponse.json({ error: "That asset doesn't belong to this organisation." }, { status: 403 });
  }

  // The upload route only issues keys for supported types, and the file kind has to match what is being asked for: a video file
  // cannot be analysed as a still, or the other way round. The file's own header is checked again once it is downloaded.
  const kind = uploadKind(storagePath);
  if (!kind || kind.format !== format) {
    return NextResponse.json({ error: `That file type isn't supported. Use ${SUPPORTED_TYPES_TEXT}.` }, { status: 400 });
  }

  let admin;
  try {
    admin = createAdminClient();
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Not configured." }, { status: 503 });
  }

  if (revisionOf) {
    const { data: original } = await admin.from("signal_assets").select("user_id, format, org_id, client_id, campaign, objective").eq("id", revisionOf).maybeSingle();
    // A revision is of an asset in the same workspace (or, before workspaces
    // existed, one of the caller's own).
    const sameWorkspace = org ? original?.org_id === org.id : original?.user_id === user.id;
    if (!original || !sameWorkspace || original.format !== format) {
      return NextResponse.json({ error: "That original asset isn't valid to revise." }, { status: 400 });
    }
    // A revision stays with the client and campaign of the ad it replaces,
    // unless the caller says otherwise.
    if (!clientId) clientId = original.client_id ?? null;
    if (!campaign) campaign = original.campaign ?? null;
    // And the objective, so a revision is scored the same way and the two
    // versions can be compared like for like.
    if (!objective && isObjective(original.objective)) objective = original.objective;
  }

  // Everything lives in a client workspace: once an account has any, an
  // analysis has to say which one.
  if (org && !clientId) {
    const { count } = await admin.from("signal_clients").select("id", { count: "exact", head: true }).eq("org_id", org.id);
    if ((count ?? 0) > 0) return NextResponse.json({ error: "Choose a workspace for this creative." }, { status: 400 });
  }

  // The client has to be one of this workspace's own.
  if (org && clientId) {
    const { data: client } = await admin.from("signal_clients").select("id").eq("id", clientId).eq("org_id", org.id).maybeSingle();
    if (!client) return NextResponse.json({ error: "That client isn't in this workspace." }, { status: 400 });
  }

  // The same upload asked for twice (a double click, a retried request) is one analysis: it must not run, or be counted,
  // a second time. Checked before the allowance so a repeat is told what happened, not that a limit was hit.
  {
    const { data: existing } = await admin.from("signal_assets").select("id, status, created_at").eq("storage_path", storagePath).returns<{ id: string; status: string; created_at: string }[]>();
    const same = duplicateOf((existing ?? []).map((r) => ({ id: r.id, status: r.status, createdAt: r.created_at })), new Date());
    if (same) return NextResponse.json({ error: duplicateMessage(same), assetId: same.id, duplicate: true }, { status: 409 });
  }

  // The workspace's monthly allowance, checked before any work (or cost) starts.
  if (org) {
    const allowance = await checkAllowance(admin, org.id);
    if (!allowance.ok) return NextResponse.json({ error: allowance.reason, limit: true }, { status: 429 });
  }

  const { data: assetRow, error: insertError } = await admin
    .from("signal_assets")
    .insert({
      user_id: user.id,
      filename,
      format,
      platform: platforms[0],
      platforms,
      storage_path: storagePath,
      status: "processing",
      revision_of: revisionOf,
      // These columns come from migration 0024, so they're only sent once a
      // workspace exists.
      ...(org ? { org_id: org.id, client_id: clientId, campaign } : {}),
    })
    .select("id")
    .single();

  if (insertError || !assetRow) {
    return NextResponse.json({ error: insertError?.message ?? "Could not create asset." }, { status: 500 });
  }

  const assetId = assetRow.id as string;
  const outcome = await runAnalysis(admin, {
    assetId,
    storagePath,
    filename,
    format,
    platforms,
    objective,
    revisionOf,
    user: { id: user.id, email: user.email ?? null },
    orgId: org?.id ?? null,
    attempts: 1,
    schedule: after,
  });
  if (!outcome.ok) return NextResponse.json({ error: outcome.willRetry ? RETRY_QUEUED_MESSAGE : outcome.message, assetId, willRetry: outcome.willRetry }, { status: 500 });
  return NextResponse.json(outcome.body);
}
