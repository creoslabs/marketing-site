import type { SupabaseClient } from "@supabase/supabase-js";
import { checkAllowance } from "@/lib/signal/usage";
import { runAnalysis } from "@/lib/signal/run-analysis";
import { completenessOfRow } from "@/lib/signal/completeness";
import { isObjective } from "@/app/signal/methodology";
import { isPlatform, type Platform } from "@/app/signal/data";
import { logEvent } from "@/lib/posthog-logs";

// "Retry analysis" on an analysis that finished but could not be scored (lib/signal/completeness.ts).
//
// - The same row is analysed again, so one upload stays one analysis in the library: never a duplicate.
// - The row is claimed atomically (done -> processing only while it is still done), so two clicks, two tabs or a click and the job
//   cannot run it twice.
// - It costs nothing unless it succeeds: the incomplete run was never charged (analysis_meta.creditRefunded), and the new run is
//   charged once only if it can be scored; if it is incomplete again it is refunded again, and a run that fails outright is free.
// - Bounded: at most MAX_RECOVERIES manual retries per analysis.
// - Only where the original is still held. A video's original is deleted after analysis (only sampled frames are kept), so a video
//   cannot be re-read from here: the person is told to upload the file again. Nothing is claimed to be recoverable that was not kept.
// - The reused evidence and judgements caches no longer hold empty readings (v3/pipeline.ts), so the retry reads the creative afresh.

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- this project doesn't generate a Database type for the Supabase client.
type Db = SupabaseClient<any>;

export const MAX_RECOVERIES = 2;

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
  completeness: unknown;
  v3Coverage: unknown;
  v3StrategyScore: unknown;
  v3Offering: unknown;
  recoveries: unknown;
};

export async function recoverIncomplete(admin: Db, args: { assetId: string; orgId: string | null; user: { id: string; email: string | null }; schedule: (fn: () => Promise<unknown>) => void }): Promise<RecoverOutcome> {
  const { data: row } = await admin
    .from("signal_assets")
    .select("id, org_id, user_id, status, format, filename, storage_path, platforms, platform, objective, revision_of, attempts, methodology_version, completeness:analysis_meta->completeness, v3Coverage:analysis_meta->v3->coverage, v3StrategyScore:analysis_meta->v3->strategyScore, v3Offering:analysis_meta->v3->understanding->>offeringLabel, recoveries:analysis_meta->>recoveries")
    .eq("id", args.assetId)
    .maybeSingle<Row>();
  // Another workspace's analysis is simply not found.
  if (!row || (args.orgId ? row.org_id !== args.orgId : row.user_id !== args.user.id)) return { ok: false, status: 404, code: "not_found", message: "That analysis isn't available." };
  if (row.status === "processing") return { ok: false, status: 409, code: "busy", message: "This analysis is already running." };
  const c = completenessOfRow({ methodologyVersion: row.methodology_version, stored: row.completeness, v3Coverage: row.v3Coverage, v3StrategyScore: row.v3StrategyScore, v3Offering: row.v3Offering, v3Present: row.v3StrategyScore !== undefined });
  if (row.status !== "done" || c.scored) return { ok: false, status: 409, code: "already_scored", message: "This analysis already has a readiness score." };
  const recoveries = Number(row.recoveries ?? 0) || 0;
  if (recoveries >= MAX_RECOVERIES) return { ok: false, status: 429, code: "limit", message: "This analysis has been retried twice. Upload the file again as a revision, or contact us if it keeps happening." };
  if (row.format !== "static" && row.format !== "carousel") {
    return { ok: false, status: 409, code: "reupload", message: "The original video isn't kept after analysis, so it can't be read again from here. Upload the file again as a revision to analyse it." };
  }
  if (!row.storage_path || !row.filename) return { ok: false, status: 409, code: "reupload", message: "The original file is no longer stored. Upload it again as a revision to analyse it." };
  const { error: missing } = await admin.storage.from("signal-assets").createSignedUrl(row.storage_path, 60);
  if (missing) return { ok: false, status: 409, code: "reupload", message: "The original file is no longer stored. Upload it again as a revision to analyse it." };
  if (row.org_id) {
    const allowance = await checkAllowance(admin, row.org_id);
    if (!allowance.ok) return { ok: false, status: 429, code: "allowance", message: allowance.reason };
  }

  // Claim it: only while it is still a finished analysis. A second click finds it processing and stops above.
  const { data: claimed } = await admin
    .from("signal_assets")
    .update({ status: "processing", error: null, attempts: (row.attempts ?? 1) + 1 })
    .eq("id", row.id)
    .eq("status", "done")
    .select("id");
  if (!claimed || claimed.length === 0) return { ok: false, status: 409, code: "busy", message: "This analysis is already running." };

  // The incomplete run's rows are replaced by the new run's, so nothing is listed twice.
  await Promise.all(["signal_criteria", "signal_platform_scores", "signal_findings", "signal_beats"].map((t) => admin.from(t).delete().eq("asset_id", row.id)));
  logEvent("info", "signal analysis recovery started", { posthogDistinctId: args.user.id, asset_id: row.id, format: row.format, recovery: recoveries + 1 });

  const placements = (row.platforms ?? (row.platform ? [row.platform] : [])).filter(isPlatform) as Platform[];
  const outcome = await runAnalysis(admin, {
    assetId: row.id,
    storagePath: row.storage_path,
    filename: row.filename,
    format: row.format as "static" | "carousel",
    platforms: placements.length > 0 ? placements : ["Meta"],
    objective: isObjective(row.objective) ? row.objective : null,
    revisionOf: row.revision_of,
    user: args.user,
    orgId: row.org_id,
    attempts: (row.attempts ?? 1) + 1,
    schedule: args.schedule,
  });
  // How many manual recoveries this analysis has had, kept with it (the new run's analysis_meta replaced the old one).
  const { data: after } = await admin.from("signal_assets").select("analysis_meta").eq("id", row.id).maybeSingle<{ analysis_meta: Record<string, unknown> | null }>();
  if (after?.analysis_meta) await admin.from("signal_assets").update({ analysis_meta: { ...after.analysis_meta, recoveries: recoveries + 1 } }).eq("id", row.id);
  if (!outcome.ok) return { ok: false, status: 502, code: "failed", message: outcome.message };
  const stored = after?.analysis_meta?.completeness as { scored?: boolean } | undefined;
  return { ok: true, scored: stored?.scored !== false };
}
