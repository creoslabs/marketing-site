import { NextResponse, after } from "next/server";
import { SUPPORTED_TYPES_TEXT, isOwnUploadPath, uploadKind } from "@/lib/signal/upload-types";
import { carouselsEnabled, isSlideFile, slidesProblem, type SlideInput } from "@/lib/signal/carousel";
import { requireOrg } from "@/lib/signal/org";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkAllowance } from "@/lib/signal/usage";
import { duplicateMessage, duplicateOf, RETRY_QUEUED_MESSAGE } from "@/lib/signal/request-guards";
import { isObjective, type Objective } from "@/app/signal/methodology";
import { cleanName, isPlatform, MAX_CAMPAIGN_NAME, type Platform } from "@/app/signal/data";
import { flushLogs } from "@/lib/posthog-logs";
import { currentPlacements, placementsProblem } from "@/app/signal/placements";
import { runAnalysis } from "@/lib/signal/run-analysis";
import { publicError } from "@/lib/signal/public-error";

// Video analysis (ffmpeg + a Claude vision call per frame batch) can run
// well past Vercel's default 10s function timeout — this needs at least a
// Pro plan for the higher maxDuration to take effect.
export const runtime = "nodejs";
// Equal to ANALYSIS_MAX_SECONDS (lib/signal/request-guards.ts): a literal, because Next reads it at build time.
export const maxDuration = 300;

export async function POST(request: Request) {
  // Viewers can look but not analyse; everyone else needs a workspace role.
  const auth = await requireOrg("member");
  if (!auth.ok) return auth.response;
  const { user, org } = auth;
  // Deliver any PostHog log lines queued by this request once the response is out.
  after(() => flushLogs());

  const body = await request.json().catch(() => null);
  // A carousel is several uploaded images analysed as one creative: `slides` lists them in order, and the first slide stands for it
  // wherever the asset needs a single file (its name, duplicate detection).
  const wantsCarousel = body?.format === "carousel";
  const slides: SlideInput[] = wantsCarousel && Array.isArray(body?.slides)
    ? body.slides.slice(0, 50).map((s: Record<string, unknown>) => ({
        path: typeof s?.path === "string" ? s.path : "",
        filename: typeof s?.filename === "string" ? s.filename : "",
        width: Number.isFinite(s?.width) ? Number(s.width) : null,
        height: Number.isFinite(s?.height) ? Number(s.height) : null,
      }))
    : [];
  const storagePath = wantsCarousel ? (slides[0]?.path ?? null) : typeof body?.path === "string" ? body.path : null;
  const filename = wantsCarousel ? (slides[0]?.filename || null) : typeof body?.filename === "string" ? body.filename : null;
  const format: "video" | "static" | "carousel" | null = body?.format === "video" || body?.format === "static" || body?.format === "carousel" ? body.format : null;
  // Only the placements the person chose are assessed (methodology 2.3.0): nothing is added for them and nothing is assumed. A
  // revision sent with its original's pre-2.3.0 placements gets today's equivalents of those (currentPlacements).
  const requested: Platform[] = Array.isArray(body?.platforms) ? [...new Set<Platform>(body.platforms.filter(isPlatform))] : [];
  const platforms = currentPlacements(requested);
  const revisionOf = typeof body?.revisionOf === "string" ? body.revisionOf : null;
  let objective: Objective | null = isObjective(body?.objective) ? body.objective : null;
  let clientId: string | null = typeof body?.clientId === "string" && body.clientId ? body.clientId : null;
  let campaign: string | null = cleanName(body?.campaign, MAX_CAMPAIGN_NAME);

  if (!storagePath || !filename || !format) {
    return NextResponse.json({ error: "Missing path, filename, or format." }, { status: 400 });
  }
  // At least one confirmed placement, from any platform, each able to run this media type (a still image is never assessed for a
  // video-only placement; a carousel only for Meta's Feed, the one placement Signal assesses carousels for).
  const placementError = placementsProblem(platforms, format);
  if (placementError) return NextResponse.json({ error: requested.length > 0 && platforms.length === 0 ? "These placements are no longer offered. Run a new analysis and choose its placements." : placementError }, { status: 400 });
  // The upload route makes the key `<user id>/<uuid>/<file name>`: nothing else is accepted, so a path that climbs out of the
  // person's own folder ("..") or names another folder can never be downloaded or deleted with the service role.
  const paths = format === "carousel" ? slides.map((s) => s.path) : [storagePath];
  if (!paths.every((p) => isOwnUploadPath(p, user.id))) {
    return NextResponse.json({ error: "That asset doesn't belong to this organisation." }, { status: 403 });
  }

  if (format === "carousel") {
    // Carousels are offered only once the whole feature is on; every slide is a still image of a supported type; the count is within
    // what the placement allows and no slide repeats.
    if (!carouselsEnabled()) return NextResponse.json({ error: "Carousels aren't available yet." }, { status: 400 });
    const problem = slidesProblem(slides) ?? (slides.every((s) => isSlideFile(s.path)) ? null : "Carousel slides must be JPG, PNG or WebP images.");
    if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  } else {
    // The upload route only issues keys for supported types, and the file kind has to match what is being asked for: a video file
    // cannot be analysed as a still, or the other way round. The file's own header is checked again once it is downloaded.
    const kind = uploadKind(storagePath);
    if (!kind || kind.format !== format) {
      return NextResponse.json({ error: `That file type isn't supported. Use ${SUPPORTED_TYPES_TEXT}.` }, { status: 400 });
    }
  }

  let admin;
  try {
    admin = createAdminClient();
  } catch (err) {
    return NextResponse.json({ error: publicError(err, "Analysis isn't available right now. Nothing was charged; try again shortly.", "analyze/config") }, { status: 503 });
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
  if (format === "carousel") {
    // The slides, in order. If they cannot be saved there is no carousel: the asset row goes too, so nothing half-made is counted.
    const { error: slidesError } = await admin.from("signal_asset_slides").insert(slides.map((s, i) => ({ asset_id: assetId, position: i + 1, filename: s.filename.slice(0, 200), storage_path: s.path, width: s.width, height: s.height })));
    if (slidesError) {
      await admin.from("signal_assets").delete().eq("id", assetId);
      return NextResponse.json({ error: /signal_asset_slides/i.test(slidesError.message) ? "Carousels need the latest database update." : "Couldn't save the carousel. Try again." }, { status: 500 });
    }
  }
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
