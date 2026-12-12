import { NextResponse, after } from "next/server";
import { writeFile, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { requireOrg } from "@/lib/signal/org";
import { createAdminClient } from "@/lib/supabase/admin";
import { sanitiseStored } from "@/lib/signal/context-correction";
import { runVideoPipeline, runStaticPipeline, type JudgementCache } from "@/lib/signal/pipeline";
import { AI_VERSION } from "@/lib/signal/claude";
import { checkAllowance } from "@/lib/signal/usage";
import { duplicateMessage, duplicateOf } from "@/lib/signal/request-guards";
import { isObjective, type Objective } from "@/app/signal/methodology";
import { cleanName, isPlatform, MAX_CAMPAIGN_NAME, type Platform, type StaticFinding, type VideoFinding } from "@/app/signal/data";
import { shouldNotify } from "@/lib/notification-prefs";
import { emitSafe, kickDelivery } from "@/lib/integrations/deliver";
import { buildScorecardPayload } from "@/lib/integrations/messages";
import { track } from "@/lib/analytics";
import { logEvent, flushLogs } from "@/lib/posthog-logs";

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
  if (!storagePath.startsWith(`${user.id}/`)) {
    return NextResponse.json({ error: "That asset doesn't belong to this organisation." }, { status: 403 });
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
  const startedAt = Date.now();
  const analytics = { userId: user.id, orgId: org?.id ?? null, email: user.email ?? null };
  track({ ...analytics, event: "analysis_started", properties: { format, placements: platforms.length, is_revision: Boolean(revisionOf) }, dedupe: [assetId] });
  logEvent("info", "signal analysis started", { posthogDistinctId: user.id, asset_id: assetId, format, placements: platforms.length, is_revision: Boolean(revisionOf) });
  const tempPath = path.join(tmpdir(), `signal-${randomUUID()}${path.extname(filename)}`);

  try {
    const { data: fileBlob, error: downloadError } = await admin.storage.from("signal-assets").download(storagePath);
    if (downloadError || !fileBlob) {
      throw new Error(downloadError?.message ?? "Could not download uploaded file.");
    }
    await writeFile(tempPath, Buffer.from(await fileBlob.arrayBuffer()));

    // The model's answer for this exact file is kept per workspace, so
    // analysing it again costs nothing and returns the same result. Never
    // fatal: if the table isn't there yet, every analysis is simply fresh.
    const scopeId = org?.id ?? user.id;
    const cache: JudgementCache = {
      get: async (hash) => {
        const { data } = await admin
          .from("signal_analysis_cache")
          .select("payload")
          .eq("scope_id", scopeId)
          .eq("content_hash", hash)
          .eq("ai_version", AI_VERSION)
          .maybeSingle();
        return (data?.payload as never) ?? null;
      },
      set: async (hash, judged) => {
        await admin
          .from("signal_analysis_cache")
          .upsert({ scope_id: scopeId, content_hash: hash, ai_version: AI_VERSION, payload: judged }, { onConflict: "scope_id,content_hash,ai_version" });
      },
    };
    // A revision carries forward what the team has told Signal about the creative, so a corrected reading reaches the engine
    // and is not lost when the file is analysed again. (Never sent to the model: it is applied after the judgement.)
    let contextCorrection = null;
    if (revisionOf) {
      const { data: parent } = await admin.from("signal_assets").select("analysis_meta").eq("id", revisionOf).maybeSingle();
      contextCorrection = sanitiseStored(parent?.analysis_meta?.contextCorrection)?.current ?? null;
    }
    const pipelineOptions = { objective: objective ?? "general", cache, contextCorrection, ai: { distinctId: user.id, orgId: org?.id ?? null, sessionId: assetId } };
    const result =
      format === "video"
        ? await runVideoPipeline(tempPath, platforms, pipelineOptions)
        : await runStaticPipeline(tempPath, platforms, pipelineOptions);

    await admin
      .from("signal_assets")
      .update({
        status: "done",
        score: result.score,
        failed_checks: result.failedChecks,
        width: result.width,
        height: result.height,
        duration_seconds: result.durationSeconds ?? null,
        top_fix_title: result.topFix.title,
        top_fix_clears: result.topFix.clears,
        top_fix_criteria: result.topFix.criteria,
        top_fix_body: result.topFix.body,
      })
      .eq("id", assetId);

    // The fix plan, beats and per-frame momentum live in columns/tables added
    // by migration 0022. They're saved separately and never fail the analysis:
    // until that migration has been run these writes are simply skipped, and
    // the report shows its "upload a revision to unlock" state instead.
    const softWrite = async (label: string, run: () => PromiseLike<{ error: { message: string } | null }>) => {
      const { error } = await run();
      if (error) console.warn(`[signal] could not save ${label}: ${error.message}`);
    };
    await softWrite("fix plan", () => admin.from("signal_assets").update({ fix_plan: result.fixPlan }).eq("id", assetId));
    // Migration 0025: objective, summary text, richer top fix, provenance.
    await softWrite("methodology v2 fields", () =>
      admin
        .from("signal_assets")
        .update({
          objective: objective ?? "general",
          content_hash: result.contentHash,
          analysis_meta: result.meta,
          methodology_version: result.meta.methodologyVersion,
          assessment: result.assessment || null,
          top_fix_timestamps: result.topFix.timestamps,
          top_fix_benefit: result.topFix.benefit || null,
          top_fix_priority: result.topFix.priority,
        })
        .eq("id", assetId)
    );
    // Migration 0032: the two parts of the score, kept so the library can show and sort them. Skipped until the migration is run.
    await softWrite("score parts", () => admin.from("signal_assets").update({ strategic_score: result.strategicScore, technical_score: result.technicalScore }).eq("id", assetId));
    if (format === "video" && result.beats && result.beats.length > 0) {
      await softWrite("beats", () =>
        admin.from("signal_beats").insert(
          result.beats!.map((b, i) => ({
            asset_id: assetId,
            name: b.name,
            start_s: b.start,
            end_s: b.end,
            score: b.score,
            summary: b.summary,
            sort_order: i,
          }))
        )
      );
    }

    await admin.from("signal_criteria").insert(
      result.criteria.map((c, i) => ({
        asset_id: assetId,
        name: c.name,
        tier: c.tier,
        evidence: c.evidence,
        verdict: c.verdict,
        sort_order: i,
      }))
    );

    await admin.from("signal_platform_scores").insert(
      result.platformResults.map((p) => ({
        asset_id: assetId,
        platform: p.platform,
        score: p.score,
        failed_checks: p.failedChecks,
        criteria: p.criteria,
      }))
    );

    if (format === "video") {
      const findings = result.findings as VideoFinding[];
      await admin.from("signal_findings").insert(
        findings.map((f, i) => ({
          asset_id: assetId,
          criterion_name: f.criterion,
          tier: f.tier,
          body: f.body,
          failure: f.failure,
          t: f.t,
          sort_order: i,
        }))
      );

      // Persist the sampled keyframes as the report's only visual record of
      // this video, then drop the original upload — Claude never analyzed
      // continuous video, only these frames, and they're a fraction of the
      // storage cost of the source file.
      const frames = result.frames ?? [];
      if (frames.length > 0) {
        // .upload() resolves with an { error } field on failure rather than
        // throwing — awaiting it without checking silently produced
        // signal_frames rows pointing at files that were never written,
        // and the report showed no preview at all for those assets.
        const uploads = await Promise.all(
          frames.map(async (frame) => {
            const framePath = `${user.id}/${assetId}/frames/${frame.t}.jpg`;
            const { error } = await admin.storage.from("signal-assets").upload(framePath, frame.buffer, {
              contentType: "image/jpeg",
              upsert: true,
            });
            return { t: frame.t, storagePath: framePath, error };
          })
        );

        const persisted = uploads.filter((u) => !u.error);
        if (persisted.length === 0) {
          throw new Error("Could not persist any keyframes for this video.");
        }

        const { error: framesInsertError } = await admin.from("signal_frames").insert(
          persisted.map((u) => ({
            asset_id: assetId,
            t: u.t,
            storage_path: u.storagePath,
          }))
        );
        if (framesInsertError) {
          throw new Error(`Could not save keyframe records: ${framesInsertError.message}`);
        }
        const momentumByT = new Map((result.momentum ?? []).map((m) => [m.t, m.momentum]));
        await Promise.all(
          persisted
            .filter((u) => momentumByT.has(u.t))
            .map((u) =>
              softWrite("frame momentum", () =>
                admin.from("signal_frames").update({ momentum: momentumByT.get(u.t) }).eq("asset_id", assetId).eq("t", u.t)
              )
            )
        );
        await admin.storage.from("signal-assets").remove([storagePath]);
      }
    } else {
      const findings = result.findings as StaticFinding[];
      await admin.from("signal_findings").insert(
        findings.map((f, i) => ({
          asset_id: assetId,
          criterion_name: f.criterion,
          tier: f.tier,
          body: f.body,
          failure: f.marker === "B",
          marker: f.marker,
          region_top: f.region.top,
          region_left: f.region.left,
          region_width: f.region.width,
          region_height: f.region.height,
          sort_order: i,
        }))
      );
    }

    if (await shouldNotify(admin, user.id, "analysis")) {
      await admin.from("notifications").insert({
        user_id: user.id,
        title: `Analysis complete — ${filename}`,
        body: `Scored ${result.score} · ${result.failedChecks} check${result.failedChecks === 1 ? "" : "s"} failing.`,
        href: `/signal/report/${assetId}`,
      });
    }

    // Queue the scorecard for Slack / email / Sheets / Notion, then send it
    // as soon as the response is out rather than waiting for the cron.
    if ((await emitSafe(user.id, "scorecard_completed", () => buildScorecardPayload(admin, user.id, assetId))) > 0) {
      kickDelivery(after);
    }

    // Returning the score/counts here saves a round trip for callers that
    // want to show a result summary immediately — the batch scorecard in
    // analyze-dropzone.tsx, specifically — instead of a second fetch per
    // asset once the queue finishes.
    track({
      ...analytics,
      event: "analysis_completed",
      properties: {
        format,
        placements: platforms.length,
        is_revision: Boolean(revisionOf),
        cached: result.meta.cached,
        duration_ms: Date.now() - startedAt,
        score: result.score,
        tokens_input: result.meta.tokens?.input ?? 0,
        tokens_output: result.meta.tokens?.output ?? 0,
      },
      dedupe: [assetId],
    });
    logEvent("info", "signal analysis completed", { posthogDistinctId: user.id, asset_id: assetId, format, cached: result.meta.cached, duration_ms: Date.now() - startedAt, score: result.score });
    if (revisionOf) track({ ...analytics, event: "revision_uploaded", properties: { format }, dedupe: [assetId] });
    // Counts use the same words as the report: Strong, Opportunity, Weak. The
    // stored verdicts are pass / partial / fail underneath.
    const pass = result.criteria.filter((c) => c.verdict === "pass").length;
    const partial = result.criteria.filter((c) => c.verdict === "partial").length;
    const fail = result.criteria.filter((c) => c.verdict === "fail").length;
    return NextResponse.json({
      assetId,
      score: result.score,
      failedChecks: result.failedChecks,
      counts: { pass, partial, fail },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Analysis failed.";
    await admin.from("signal_assets").update({ status: "failed", error: message }).eq("id", assetId);
    // Only a coarse class of failure leaves the server, never the message (it can name a file).
    const errorClass = /download/i.test(message) ? "download" : /keyframe|persist/i.test(message) ? "persist" : /timeout|timed out/i.test(message) ? "timeout" : "analysis";
    logEvent("error", "signal analysis failed", { posthogDistinctId: user.id, asset_id: assetId, format, error_class: errorClass, duration_ms: Date.now() - startedAt });
    track({ ...analytics, event: "analysis_failed", properties: { format, error_class: errorClass, duration_ms: Date.now() - startedAt }, dedupe: [assetId] });
    if (await shouldNotify(admin, user.id, "analysis_failed")) {
      await admin.from("notifications").insert({
        user_id: user.id,
        title: `Analysis failed — ${filename}`,
        body: message,
        href: "/signal",
      });
    }
    return NextResponse.json({ error: message, assetId }, { status: 500 });
  } finally {
    await unlink(tempPath).catch(() => {});
  }
}
