import { writeFile, unlink } from "node:fs/promises";
import { runCarouselPipeline } from "@/lib/signal/carousel-pipeline";
import type { CarouselFinding } from "@/lib/signal/claude";
import { UNSUPPORTED_FILE_MESSAGE, sniffFormat } from "@/lib/signal/upload-types";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { sanitiseStored } from "@/lib/signal/context-correction";
import { runVideoPipeline, runStaticPipeline, type JudgementCache } from "@/lib/signal/pipeline";
import { AI_VERSION } from "@/lib/signal/claude";
import { runV3Pipeline, type RetainedVideo, type V3Cache, type V3RunStats } from "@/lib/signal/v3/pipeline";
import { EVIDENCE_AI_VERSION, EVIDENCE_FAILURE, type EvidenceProblem } from "@/lib/signal/v3/evidence-prompt";
import { TRANSCRIBE_CONFIG } from "@/lib/signal/v3/transcribe";
import { VALIDATION_VERSION } from "@/lib/signal/rec-refine";
import { qualityCounts } from "@/lib/signal/quality-diagnostics";
import { ASSESS_AI_VERSION, type BrandContext } from "@/lib/signal/v3/assess-prompt";
import { newAnalysisMethodology } from "@/lib/signal/v3/rollout";
import { V3_VERSION } from "@/lib/signal/v3/config";
import { approvedProfile } from "@/lib/signal/brand-server";
import { hasBrandContent, sanitiseFields } from "@/lib/signal/brand";
import { analysisDeadline, errorClassOf, retryDecision, type ErrorClass } from "@/lib/signal/request-guards";
import { requestAutoRecovery, shouldAutoRecover } from "@/lib/signal/auto-recover";
import type { Objective } from "@/app/signal/methodology";
import type { Platform, StaticFinding, VideoFinding } from "@/app/signal/data";
import { shouldNotify } from "@/lib/notification-prefs";
import { emitSafe, kickDelivery } from "@/lib/integrations/deliver";
import { buildScorecardPayload } from "@/lib/integrations/messages";
import { track } from "@/lib/analytics";
import { logEvent } from "@/lib/posthog-logs";

// One analysis, from the uploaded file to the saved report. It runs for a request the person made (the analyse route) and
// for an automatic re-run of one that failed for a reason outside the file (the retry job). Both go through here so a
// re-run is exactly the same analysis, charged and recorded the same way.

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- this project doesn't generate a Database type for the Supabase client.
type Db = SupabaseClient<any>;

export type AnalysisJob = {
  assetId: string;
  storagePath: string;
  filename: string;
  format: "video" | "static" | "carousel";
  platforms: Platform[];
  objective: Objective | null;
  revisionOf: string | null;
  user: { id: string; email: string | null };
  orgId: string | null;
  // 1 for the person's own request; 2 and 3 for automatic re-runs.
  attempts: number;
  // Queue work to run once the response is out (Next's `after`).
  schedule: (fn: () => Promise<unknown>) => void;
  // When the model calls must be done (epoch ms). A job run inside a longer batch (the retry cron) passes the batch's own deadline;
  // otherwise it is the request's limit from when this run starts (request-guards.ts analysisDeadline).
  deadline?: number;
  // A video read again from what its earlier run kept (recover-run.ts): its saved frames, transcript and measurements. No original file
  // is needed, nothing is measured or saved twice, and only the model stages run (SIG-029).
  retained?: Omit<RetainedVideo, "frames"> & { frames: { t: number; storagePath: string }[] };
  // Set on a recovery run (recover-run.ts), which is never followed by an automatic recovery of its own.
  recovery?: boolean;
};

export type AnalysisOutcome =
  | { ok: true; body: { assetId: string; score: number; failedChecks: number; counts: { pass: number; partial: number; fail: number }; scored?: boolean } }
  | { ok: false; message: string; assetId: string; willRetry: boolean };

// Deletes the file(s) an analysis was sent: the one upload, or every slide of a carousel. Never throws.
async function removeOriginals(admin: Db, assetId: string, format: AnalysisJob["format"], storagePath: string): Promise<void> {
  try {
    let paths = [storagePath];
    if (format === "carousel") {
      const { data } = await admin.from("signal_asset_slides").select("storage_path").eq("asset_id", assetId);
      paths = [...new Set([storagePath, ...((data ?? []) as { storage_path: string }[]).map((r) => r.storage_path)])];
    }
    await admin.storage.from("signal-assets").remove(paths);
  } catch {
    // Best effort: the daily cleanup sweeps anything left behind.
  }
}

// Marks the run failed and, when another try is due, when. Returns whether a re-run is now queued. The retry columns come
// from migration 0035: until it is applied the plain failure is saved and nothing is queued, as before.
async function markFailed(admin: Db, assetId: string, message: string, errorClass: ErrorClass, retryAt: Date | null): Promise<boolean> {
  const { error } = await admin.from("signal_assets").update({ status: "failed", error: message, error_class: errorClass, retry_after: retryAt ? retryAt.toISOString() : null }).eq("id", assetId);
  if (!error) return retryAt !== null;
  await admin.from("signal_assets").update({ status: "failed", error: message }).eq("id", assetId);
  return false;
}

export async function runAnalysis(admin: Db, job: AnalysisJob): Promise<AnalysisOutcome> {
  const runStartedAt = Date.now();
  const { assetId, storagePath, filename, format, platforms, objective, revisionOf, user } = job;
  const org = job.orgId ? { id: job.orgId } : null;
  const startedAt = Date.now();
  const analytics = { userId: user.id, orgId: org?.id ?? null, email: user.email ?? null };
  track({ ...analytics, event: "analysis_started", properties: { format, placements: platforms.length, is_revision: Boolean(revisionOf) }, dedupe: [assetId] });
  logEvent("info", "signal analysis started", { posthogDistinctId: user.id, asset_id: assetId, format, placements: platforms.length, is_revision: Boolean(revisionOf) });
  const tempPath = path.join(tmpdir(), `signal-${randomUUID()}${path.extname(filename)}`);
  // A carousel is read from its slide files, each written to its own temporary file.
  const slideTemps: string[] = [];

  try {
    // The saved frames of a video being read again; empty for a fresh run.
    let retainedFrames: { t: number; buffer: Buffer }[] = [];
    if (job.retained) {
      if (format !== "video") throw new Error("Only a video can be read again from its saved frames.");
      retainedFrames = await Promise.all(
        job.retained.frames.map(async (f) => {
          const { data, error } = await admin.storage.from("signal-assets").download(f.storagePath);
          if (error || !data) throw new Error("Could not read a saved frame of this video.");
          return { t: f.t, buffer: Buffer.from(await data.arrayBuffer()) };
        })
      );
    } else if (format === "carousel") {
      const { data: slideRows, error: slidesError } = await admin.from("signal_asset_slides").select("position, storage_path").eq("asset_id", assetId).order("position");
      if (slidesError || !slideRows || slideRows.length === 0) throw new Error("Could not read this carousel's slides.");
      for (const row of slideRows as { position: number; storage_path: string }[]) {
        const { data: blob, error: slideDownloadError } = await admin.storage.from("signal-assets").download(row.storage_path);
        if (slideDownloadError || !blob) throw new Error(slideDownloadError?.message ?? `Could not download slide ${row.position}.`);
        const bytes = Buffer.from(await blob.arrayBuffer());
        // Every slide has to be a real still image before anything is spent on the carousel.
        if (sniffFormat(bytes.subarray(0, 32)) !== "static") {
          await removeOriginals(admin, assetId, format, storagePath);
          throw new Error(`Slide ${row.position} isn't a supported image, or it is damaged, so the carousel wasn't analysed and doesn't count towards your analyses. Use JPG, PNG or WebP slides.`);
        }
        const slidePath = path.join(tmpdir(), `signal-${randomUUID()}-slide${row.position}`);
        await writeFile(slidePath, bytes);
        slideTemps.push(slidePath);
      }
    } else {
      const { data: fileBlob, error: downloadError } = await admin.storage.from("signal-assets").download(storagePath);
      if (downloadError || !fileBlob) {
        throw new Error(downloadError?.message ?? "Could not download uploaded file.");
      }
      const fileBytes = Buffer.from(await fileBlob.arrayBuffer());
      // The file's own header has to match what was asked for, before anything is spent on it. A renamed document, a script or a
      // damaged file stops here with a plain message, is not retried, and does not count towards the person's analyses.
      if (sniffFormat(fileBytes.subarray(0, 32)) !== format) {
        await removeOriginals(admin, assetId, format, storagePath);
        throw new Error(UNSUPPORTED_FILE_MESSAGE);
      }
      await writeFile(tempPath, fileBytes);
    }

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
    // Every format is scored for exactly the placements chosen for it (a carousel: Meta's Feed, which the route has checked). A
    // carousel saved before 2.3.0 with no placement of its own is re-run for the combined Meta Feed it was made for.
    const chosen: Platform[] = format === "carousel" && platforms.length === 0 ? ["Facebook & Instagram Feed"] : platforms;
    // Methodology 3.0.0 runs only where the owner has switched it on (v3/rollout.ts); a revision is scored under the same switch.
    const method = await newAnalysisMethodology(admin, org?.id ?? null);
    const result =
      method.version === V3_VERSION
        ? await runV3Pipeline(
            job.retained ? { format: "video", retained: { ...job.retained, frames: retainedFrames } } : format === "carousel" ? { format, slidePaths: slideTemps } : format === "video" ? { format, filePath: tempPath } : { format, filePath: tempPath },
            chosen,
            { objective: objective ?? "general", cache: v3Cache(admin, cacheScope(scopeId, await workspaceOf(admin, assetId))), ai: pipelineOptions.ai, contextCorrection, brand: await brandFor(admin, assetId), deadline: Math.min(job.deadline ?? Infinity, analysisDeadline(runStartedAt)) }
          )
        : job.retained
          ? (() => { throw new Error("A video can be read again from its saved frames only under methodology 3."); })()
        : format === "carousel"
          ? await runCarouselPipeline(slideTemps, chosen, pipelineOptions)
          : format === "video"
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
          // Which version of each stage produced this analysis: the methodology, the judging model and prompt, and on 3.x the evidence
          // and assessment prompts. A report read later can then say what made it. Presentation rules are not recorded: they are
          // applied afresh on every read (live-data.ts), so an old analysis always shows with the current ones.
          analysis_meta: {
            ...result.meta,
            versions: {
              methodology: result.meta.methodologyVersion,
              judge: AI_VERSION,
              ...(method.version === V3_VERSION ? { evidence: EVIDENCE_AI_VERSION, assess: ASSESS_AI_VERSION, transcribe: TRANSCRIBE_CONFIG } : {}),
              // The validation rules in force when it was made (rec-refine.ts). Reports always apply the current ones when read.
              validation: VALIDATION_VERSION,
              recordedAt: new Date().toISOString(),
            },
          },
          methodology_version: result.meta.methodologyVersion,
          assessment: result.assessment || null,
          top_fix_timestamps: result.topFix.timestamps,
          top_fix_benefit: result.topFix.benefit || null,
          top_fix_priority: result.topFix.priority,
        })
        .eq("id", assetId)
    );
    // Migration 0042: the placements chosen and how well the measured file suited each. Also kept in analysis_meta.placements (saved
    // above), so nothing is lost before the migration is run; until then this write is skipped.
    if (result.meta.placements) await softWrite("placement selection", () => admin.from("signal_assets").update({ placement_selection: result.meta.placements }).eq("id", assetId));
    // Migration 0032: the two parts of the score, kept so the library can show and sort them. Skipped until the migration is run.
    // A creative-strategy score that could not be assessed is stored as none, never as 0 (3.x: v3.strategyScore is null).
    const v3Result = (result as unknown as { v3?: { strategyScore: number | null } }).v3;
    const strategicStored = v3Result ? v3Result.strategyScore : result.strategicScore;
    await softWrite("score parts", () => admin.from("signal_assets").update({ strategic_score: strategicStored, technical_score: result.technicalScore }).eq("id", assetId));
    // Carousel: what was judged and measured about each slide, kept with the slide so the report can show one at a time.
    if (format === "carousel" && result.carousel) {
      await Promise.all(
        result.carousel.slides.map((s, i) =>
          softWrite("slide analysis", () =>
            admin
              .from("signal_asset_slides")
              .update({ width: s.width, height: s.height, analysis: { message: s.message, legibility: s.legibility, product: s.product, topClearancePct: s.topClearancePct, bottomClearancePct: s.bottomClearancePct } })
              .eq("asset_id", assetId)
              .eq("position", i + 1)
          )
        )
      );
    }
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
      // A video read again from its saved frames keeps them as they are: they are its only visual record and are already saved.
      if (frames.length > 0 && !job.retained) {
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
          ...(format === "carousel" ? { slide: (f as CarouselFinding).slide } : {}),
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
        title: result.meta.completeness?.scored === false ? `Analysis incomplete — ${filename}` : `Analysis complete — ${filename}`,
        body: result.meta.completeness?.scored === false ? "Not enough of the creative could be assessed for a readiness score. Open the report to retry; it won't count towards your analyses." : `Scored ${result.score} · ${result.failedChecks} check${result.failedChecks === 1 ? "" : "s"} failing.`,
        href: `/signal/report/${assetId}`,
      });
    }

    // Queue the scorecard for Slack / email / Sheets / Notion, then send it
    // as soon as the response is out rather than waiting for the cron.
    if ((await emitSafe(user.id, "scorecard_completed", () => buildScorecardPayload(admin, user.id, assetId))) > 0) {
      kickDelivery(job.schedule);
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
    // How often each output check had to act on this analysis, as counts only (quality-diagnostics.ts). Never fatal.
    try {
      const meta = result.meta as { v3?: unknown; v3Evidence?: unknown; durationSeconds?: number | null };
      const q = qualityCounts(meta, { platforms, objective: objective ?? "general", format, durationSeconds: meta.durationSeconds ?? null });
      if (q) logEvent("info", "signal analysis quality", { posthogDistinctId: user.id, asset_id: assetId, format, ...q });
      // Reliability (SIG-029): how the frame reading went, attempt by attempt, and what the run cost in time and tokens. Counts and codes
      // only, never the creative's content, so first-attempt and eventual completion can be measured from the logs.
      const run = (result.meta as { v3Run?: V3RunStats }).v3Run;
      const problem = (result.meta as { v3Evidence?: { problem?: string } }).v3Evidence?.problem ?? null;
      if (run) {
        const attempts = run.evidence.attempts ?? [];
        logEvent("info", "signal analysis reliability", {
          posthogDistinctId: user.id, asset_id: assetId, format, attempt: job.attempts, recovery: !!job.recovery, source: run.evidence.source ?? "file",
          scored: result.meta.completeness?.scored !== false, evidence_problem: problem, evidence_stage: problem ? (EVIDENCE_FAILURE[problem as EvidenceProblem]?.stage ?? "unknown") : null,
          evidence_attempts: attempts.length, evidence_first_attempt_ok: attempts.length > 0 ? attempts[0].problem === null : null, evidence_attempt_problems: attempts.map((a) => a.problem ?? "ok").join(","), evidence_strict: attempts.map((a) => (a.strict === false ? "fallback" : "strict")).join(","), evidence_shapes: attempts.map((a) => a.shape ?? "").filter(Boolean).join(";"),
          evidence_cached: run.evidence.cached, assessment_cached: run.assessment.cached, evidence_ms: run.evidence.ms, assessment_ms: run.assessment.ms, transcription_ms: run.transcription.ms, total_ms: run.totalMs,
          input_tokens: run.evidence.tokens.input + run.assessment.tokens.input, output_tokens: run.evidence.tokens.output + run.assessment.tokens.output,
          methodology: result.meta.methodologyVersion ?? null, validation: VALIDATION_VERSION,
        });
      }
    } catch {
      // Diagnostics never affect an analysis.
    }
    if (revisionOf) track({ ...analytics, event: "revision_uploaded", properties: { format }, dedupe: [assetId] });
    // Counts use the same words as the report: Strong, Opportunity, Weak. The
    // stored verdicts are pass / partial / fail underneath.
    const pass = result.criteria.filter((c) => c.verdict === "pass").length;
    const partial = result.criteria.filter((c) => c.verdict === "partial").length;
    const fail = result.criteria.filter((c) => c.verdict === "fail").length;
    // A frame reading that came back unusable is read again once, in a request of its own (auto-recover.ts, SIG-029).
    if (shouldAutoRecover({ meta: result.meta as Record<string, unknown>, format, automatic: job.recovery })) {
      job.schedule(async () => {
        const asked = await requestAutoRecovery(assetId);
        logEvent(asked.ok ? "info" : "warn", "signal analysis auto recovery requested", { posthogDistinctId: user.id, asset_id: assetId, format, ok: asked.ok, reason: asked.reason ?? null });
      });
    }
    return { ok: true, body: { assetId, score: result.score, failedChecks: result.failedChecks, counts: { pass, partial, fail }, scored: result.meta.completeness?.scored !== false } };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Analysis failed.";
    // Only a coarse class of failure leaves the server, never the message (it can name a file).
    const errorClass = errorClassOf(message);
    const decision = retryDecision({ attempts: job.attempts, errorClass, now: new Date() });
    const retryAt = decision.retry ? decision.at : null;
    const scheduled = await markFailed(admin, assetId, message, errorClass, retryAt);
    logEvent("error", "signal analysis failed", { posthogDistinctId: user.id, asset_id: assetId, format, error_class: errorClass, attempt: job.attempts, will_retry: scheduled, duration_ms: Date.now() - startedAt });
    track({ ...analytics, event: "analysis_failed", properties: { format, error_class: errorClass, attempt: job.attempts, will_retry: scheduled, duration_ms: Date.now() - startedAt }, dedupe: [assetId, String(job.attempts)] });
    if (!decision.retry && decision.reason === "exhausted") {
      track({ ...analytics, event: "analysis_retry_exhausted", properties: { format, error_class: errorClass, attempt: job.attempts }, dedupe: [assetId] });
    }
    // A run that has failed for good has no use for the file it was sent: the person retries by uploading again, which stores a new
    // copy. Keep it only while another automatic try is queued (that try downloads it again).
    if (!scheduled) await removeOriginals(admin, assetId, format, storagePath);
    // While another try is queued the person is not told it failed: they are told only if the last try fails too.
    if (!scheduled && (await shouldNotify(admin, user.id, "analysis_failed"))) {
      await admin.from("notifications").insert({
        user_id: user.id,
        title: `Analysis failed — ${filename}`,
        body: message,
        href: "/signal",
      });
    }
    return { ok: false, message, assetId, willRetry: scheduled };
  } finally {
    await unlink(tempPath).catch(() => {});
    for (const p of slideTemps) await unlink(p).catch(() => {});
  }
}

// Methodology 3.0.0's two caches in the same table as 2.x's, told apart by their AI version: the asset's evidence, keyed by its content,
// and the contextual assessment, keyed by everything it depends on (v3/pipeline.ts assessmentKey). Scoped to the workspace. Never fatal.
function v3Cache(admin: Db, scopeId: string): V3Cache {
  const get = async (hash: string, version: string) => {
    const { data } = await admin.from("signal_analysis_cache").select("payload").eq("scope_id", scopeId).eq("content_hash", hash).eq("ai_version", version).maybeSingle();
    return (data?.payload as never) ?? null;
  };
  const set = async (hash: string, version: string, payload: unknown) => {
    await admin.from("signal_analysis_cache").upsert({ scope_id: scopeId, content_hash: hash, ai_version: version, payload }, { onConflict: "scope_id,content_hash,ai_version" });
  };
  return {
    getEvidence: (hash) => get(hash, EVIDENCE_AI_VERSION),
    setEvidence: (hash, evidence) => set(hash, EVIDENCE_AI_VERSION, evidence),
    getAssessment: (key) => get(key, ASSESS_AI_VERSION),
    setAssessment: (key, judgements, context) => set(key, ASSESS_AI_VERSION, { ...judgements, context }),
  };
}

// The workspace's approved brand profile, when there is one and it says something an analysis can use: verified context for the
// assessment and the recogniser's spelling hint. Read by the asset's own workspace only, never the organisation's or another
// workspace's. An empty or cleared profile is no profile. Never fatal.
// The client workspace an analysis belongs to, for the cache scope (null when it has none).
async function workspaceOf(admin: Db, assetId: string): Promise<string | null> {
  const { data } = await admin.from("signal_assets").select("client_id").eq("id", assetId).maybeSingle<{ client_id: string | null }>();
  return data?.client_id ?? null;
}

// The analysis cache is kept per client workspace, not per organisation (sprint 17 Dec, section 12): a reading or assessment made in one
// workspace is never reused in another, even for the same file, so nothing one workspace's analysis produced can surface in another's.
// The cost is a fresh analysis the first time the same file is analysed in a second workspace.
export function cacheScope(orgScope: string, workspaceId: string | null): string {
  return `${orgScope}:${workspaceId ?? "none"}`;
}

async function brandFor(admin: Db, assetId: string): Promise<BrandContext> {
  try {
    const { data } = await admin.from("signal_assets").select("client_id").eq("id", assetId).maybeSingle();
    const clientId = (data as { client_id?: string | null } | null)?.client_id;
    if (!clientId) return null;
    const profile = await approvedProfile(admin, clientId);
    const fields = profile ? sanitiseFields(profile.fields) : null;
    return profile && fields && hasBrandContent(fields) ? { version: profile.version, fields } : null;
  } catch {
    return null;
  }
}
