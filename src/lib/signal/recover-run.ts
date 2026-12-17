import type { SupabaseClient } from "@supabase/supabase-js";
import { checkAllowance } from "@/lib/signal/usage";
import { runAnalysis } from "@/lib/signal/run-analysis";
import { ELIGIBILITY_META_COLUMNS, RECOVERY_LIMIT, eligibilityFactsFromMeta, eligibilityFactsFromRow, resolveEligibility, type EligibilityRow } from "@/lib/signal/completeness";
import { isObjective } from "@/app/signal/methodology";
import { isPlatform, type Platform } from "@/app/signal/data";
import { logEvent } from "@/lib/posthog-logs";
import type { AnalysisJob } from "@/lib/signal/run-analysis";
import { MAX_AUTO_RECOVERIES } from "@/lib/signal/auto-recover";

// "Retry analysis" on an analysis that finished but could not be scored (lib/signal/completeness.ts).
//
// - The same row is analysed again, so one upload stays one analysis in the library: never a duplicate.
// - The row is claimed atomically (done -> processing only while it is still done), so two clicks, two tabs or a click and the job
//   cannot run it twice.
// - It costs nothing unless it succeeds: the incomplete run was never charged (analysis_meta.creditRefunded), and the new run is
//   charged once only if it can be scored; if it is incomplete again it is refunded again, and a run that fails outright is free.
// - Bounded: at most MAX_RECOVERIES manual retries per analysis.
// - A static or carousel is read again from its original file. A video's original is deleted after analysis, but its sampled frames,
//   transcript and measurements are kept with it, so a video analysed under methodology 3 is read again from those (SIG-029): only the
//   model stages run. Where what is needed was not kept, the person is told to upload the file again. Nothing is claimed recoverable
//   that was not kept.
// - The reused evidence and judgements caches no longer hold empty readings (v3/pipeline.ts), so the retry reads the creative afresh.

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- this project doesn't generate a Database type for the Supabase client.
type Db = SupabaseClient<any>;

export const MAX_RECOVERIES = RECOVERY_LIMIT;

export type RecoverOutcome =
  | { ok: true; scored: boolean }
  | { ok: false; status: number; code: "not_found" | "already_scored" | "busy" | "reupload" | "limit" | "allowance" | "failed"; message: string };

type Row = {
  id: string;
  org_id: string | null;
  user_id: string;
  status: string;
  format: string;
  filename: string | null;
  storage_path: string | null;
  platforms: string[] | null;
  platform: string | null;
  objective: string | null;
  revision_of: string | null;
  attempts: number | null;
  methodology_version: string | null;
  content_hash: string | null;
  completeness: unknown;
  v3Coverage: unknown;
  v3StrategyScore: unknown;
  v3Offering: unknown;
  recoveries: unknown;
  autoRecoveries: unknown;
};

export async function recoverIncomplete(admin: Db, args: { assetId: string; orgId: string | null; user: { id: string; email: string | null }; schedule: (fn: () => Promise<unknown>) => void; automatic?: boolean }): Promise<RecoverOutcome> {
  const { data: row } = await admin
    .from("signal_assets")
    .select(`id, org_id, user_id, status, format, filename, storage_path, platforms, platform, objective, revision_of, attempts, methodology_version, content_hash, ${ELIGIBILITY_META_COLUMNS}, autoRecoveries:analysis_meta->>autoRecoveries`)
    .eq("id", args.assetId)
    .maybeSingle<Row>();
  // Another workspace's analysis is simply not found.
  if (!row || (args.orgId ? row.org_id !== args.orgId : row.user_id !== args.user.id)) return { ok: false, status: 404, code: "not_found", message: "That analysis isn't available." };
  if (row.status === "processing") return { ok: false, status: 409, code: "busy", message: "This analysis is already running." };
  // An analysis a failed recovery left marked "failed" (before failures were rolled back, 17 Dec) still holds its finished, unscored
  // record, so it is recovered like any incomplete one.
  const stranded = row.status === "failed" && (row.completeness as { scored?: unknown } | null)?.scored === false;
  const c = resolveEligibility(eligibilityFactsFromRow(row as EligibilityRow));
  if (!stranded && (row.status !== "done" || c.scored)) return { ok: false, status: 409, code: "already_scored", message: "This analysis already has a readiness score." };
  const recoveries = Number(row.recoveries ?? 0) || 0;
  const autoRecoveries = Number(row.autoRecoveries ?? 0) || 0;
  if (args.automatic && autoRecoveries >= MAX_AUTO_RECOVERIES) return { ok: false, status: 429, code: "limit", message: "This analysis has already been recovered automatically." };
  if (!args.automatic && recoveries >= MAX_RECOVERIES) return { ok: false, status: 429, code: "limit", message: "This analysis has been retried twice. Upload the file again as a revision, or contact us if it keeps happening." };
  let retained: AnalysisJob["retained"] | undefined;
  if (row.format === "video") {
    const [{ data: stored }, { data: frames }] = await Promise.all([
      admin.from("signal_assets").select("analysis_meta").eq("id", row.id).maybeSingle<{ analysis_meta: Record<string, unknown> | null }>(),
      admin.from("signal_frames").select("t, storage_path").eq("asset_id", row.id).order("t"),
    ]);
    retained = retainedFromStored({ methodologyVersion: row.methodology_version, contentHash: row.content_hash, meta: stored?.analysis_meta ?? null, frames: (frames ?? []) as { t: number; storage_path: string }[] }) ?? undefined;
    if (!retained) return { ok: false, status: 409, code: "reupload", message: "What this video's analysis needs to be read again was not kept. Upload the file again as a revision to analyse it." };
  } else {
    if (!row.storage_path || !row.filename) return { ok: false, status: 409, code: "reupload", message: "The original file is no longer stored. Upload it again as a revision to analyse it." };
    const { error: missing } = await admin.storage.from("signal-assets").createSignedUrl(row.storage_path, 60);
    if (missing) return { ok: false, status: 409, code: "reupload", message: "The original file is no longer stored. Upload it again as a revision to analyse it." };
  }
  if (row.org_id) {
    const allowance = await checkAllowance(admin, row.org_id);
    if (!allowance.ok) return { ok: false, status: 429, code: "allowance", message: allowance.reason };
  }

  // Claim it: only while it is still a finished analysis. A second click finds it processing and stops above.
  const { data: claimed } = await admin
    .from("signal_assets")
    .update({ status: "processing", error: null, attempts: (row.attempts ?? 1) + 1 })
    .eq("id", row.id)
    .eq("status", stranded ? "failed" : "done")
    .select("id");
  if (!claimed || claimed.length === 0) return { ok: false, status: 409, code: "busy", message: "This analysis is already running." };

  // The incomplete run's rows are replaced by the new run's, so nothing is listed twice. They are kept first: a recovery that fails puts
  // the analysis back exactly as it was (production, 17 Dec: a failed retry left the analysis "failed", out of the library).
  const ROW_TABLES = ["signal_criteria", "signal_platform_scores", "signal_findings", "signal_beats"] as const;
  const kept = await Promise.all(ROW_TABLES.map(async (t) => ({ t, rows: ((await admin.from(t).select("*").eq("asset_id", row.id)).data ?? []) as Record<string, unknown>[] })));
  await Promise.all(ROW_TABLES.map((t) => admin.from(t).delete().eq("asset_id", row.id)));
  logEvent("info", "signal analysis recovery started", { posthogDistinctId: args.user.id, asset_id: row.id, format: row.format, recovery: recoveries + 1, automatic: !!args.automatic, source: retained ? "retained_frames" : "original_file" });

  const placements = (row.platforms ?? (row.platform ? [row.platform] : [])).filter(isPlatform) as Platform[];
  const outcome = await runAnalysis(admin, {
    assetId: row.id,
    storagePath: row.storage_path ?? "",
    filename: row.filename ?? "video.mp4",
    format: row.format as "video" | "static" | "carousel",
    ...(retained ? { retained } : {}),
    platforms: placements.length > 0 ? placements : ["Meta"],
    objective: isObjective(row.objective) ? row.objective : null,
    revisionOf: row.revision_of,
    user: args.user,
    orgId: row.org_id,
    attempts: (row.attempts ?? 1) + 1,
    schedule: args.schedule,
    // A recovery is never followed by another automatic one (auto-recover.ts).
    recovery: true,
  });
  // How many manual recoveries this analysis has had, kept with it (the new run's analysis_meta replaced the old one).
  const { data: after } = await admin.from("signal_assets").select("status, methodology_version, analysis_meta").eq("id", row.id).maybeSingle<{ status: string | null; methodology_version: string | null; analysis_meta: Record<string, unknown> | null }>();
  // Both counts are carried over, so neither limit can be reset by a run replacing analysis_meta.
  if (after?.analysis_meta) await admin.from("signal_assets").update({ analysis_meta: { ...after.analysis_meta, recoveries: recoveries + (args.automatic ? 0 : 1), autoRecoveries: autoRecoveries + (args.automatic ? 1 : 0) } }).eq("id", row.id);
  if (!outcome.ok) {
    await restoreAfterFailedRecovery(admin, row.id, kept);
    logEvent("warn", "signal analysis recovery rolled back", { posthogDistinctId: args.user.id, asset_id: row.id, format: row.format, automatic: !!args.automatic });
    return { ok: false, status: 502, code: "failed", message: outcome.message };
  }
  // The same decision every screen makes (lib/signal/completeness.ts), on what the new run stored.
  return { ok: true, scored: after ? resolveEligibility(eligibilityFactsFromMeta(after)).scored : false };
}

// What a video's earlier run kept, as the input for reading it again (SIG-029): its saved frames, transcript, file measurements and
// content hash, from an analysis made under methodology 3 (which keeps them). Null when any of it is missing: then nothing is claimed
// recoverable and the person is asked for the file. Pure, so it is tested without a database.
export function retainedFromStored(args: { methodologyVersion: string | null; contentHash: string | null; meta: Record<string, unknown> | null; frames: { t: number; storage_path: string }[] }): NonNullable<AnalysisJob["retained"]> | null {
  if (!args.methodologyVersion?.startsWith("3") || !args.contentHash || !args.meta) return null;
  const ev = args.meta.v3Evidence as Record<string, unknown> | undefined;
  const file = ev?.file as NonNullable<AnalysisJob["retained"]>["file"] | undefined;
  const speech = ev?.speech as NonNullable<AnalysisJob["retained"]>["speech"] | undefined;
  if (!ev || !file || typeof file.width !== "number" || !speech || typeof speech.status !== "string") return null;
  const frames = args.frames.filter((f) => typeof f.t === "number" && typeof f.storage_path === "string" && f.storage_path.length > 0);
  if (frames.length === 0) return null;
  const a = args.meta.audio as { status?: string; onsetSeconds?: number; peakDb?: number } | undefined;
  const audio = a && typeof a.status === "string" ? (a.status === "detected" && typeof a.onsetSeconds === "number" ? { status: "detected" as const, onsetSeconds: a.onsetSeconds, ...(typeof a.peakDb === "number" ? { peakDb: a.peakDb } : {}) } : ({ status: a.status, ...(typeof a.peakDb === "number" ? { peakDb: a.peakDb } : {}) } as NonNullable<AnalysisJob["retained"]>["audio"])) : null;
  const cuts = ev.cuts && typeof ev.cuts === "object" && Array.isArray((ev.cuts as { times?: unknown }).times) ? (ev.cuts as NonNullable<AnalysisJob["retained"]>["cuts"]) : null;
  return {
    contentHash: args.contentHash,
    file,
    audio,
    cuts,
    motionOnsetSeconds: typeof ev.motionOnsetSeconds === "number" ? ev.motionOnsetSeconds : null,
    speech,
    frames: frames.map((f) => ({ t: f.t, storagePath: f.storage_path })),
  };
}

// A recovery that fails leaves no trace on the analysis: its rows are put back and it is a finished, unscored analysis again (not
// "failed", which would take it out of the library and its report off the page). The run's own failure stays in the logs.
export async function restoreAfterFailedRecovery(admin: Db, assetId: string, kept: { t: string; rows: Record<string, unknown>[] }[]): Promise<void> {
  // Anything the failed run wrote is cleared before the kept rows go back, so nothing is listed twice.
  await Promise.all(kept.map(({ t }) => admin.from(t).delete().eq("asset_id", assetId)));
  for (const { t, rows } of kept) if (rows.length) await admin.from(t).insert(rows);
  await admin.from("signal_assets").update({ status: "done", error: null, error_class: null, retry_after: null }).eq("id", assetId);
}
