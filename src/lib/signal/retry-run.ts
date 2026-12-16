import type { SupabaseClient } from "@supabase/supabase-js";
import { checkAllowance } from "@/lib/signal/usage";
import { supersededBy, MAX_ATTEMPTS, analysisDeadline } from "@/lib/signal/request-guards";
import { runAnalysis } from "@/lib/signal/run-analysis";
import { isObjective } from "@/app/signal/methodology";
import { isPlatform, type Platform } from "@/app/signal/data";
import { track } from "@/lib/analytics";

// Automatic re-runs. An analysis that failed because the AI service was busy, a network call dropped or the function was
// stopped is queued by the run itself (run-analysis.ts: `retry_after`). This picks up the ones that are due and runs them
// again, up to MAX_ATTEMPTS in all, so the person finds a finished report instead of a failure to retry by hand.
//
// A re-run reuses the failed row, so one upload is still one analysis in the library and costs one credit: the credit is
// taken when the run starts (the row stops being "failed") and given back if it fails again.

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- this project doesn't generate a Database type for the Supabase client.
type Db = SupabaseClient<any>;

type Row = {
  id: string;
  user_id: string;
  org_id: string | null;
  filename: string | null;
  format: string | null;
  platform: string | null;
  platforms: string[] | null;
  storage_path: string | null;
  objective: string | null;
  revision_of: string | null;
  attempts: number | null;
  retry_after: string;
};

export type RetryReport = {
  // Whether the retry columns exist yet (migration 0035). False means nothing could be queued or read.
  ready: boolean;
  due: number;
  ran: number;
  recovered: number;
  failedAgain: number;
  skipped: number;
};

// Runs due re-runs one at a time until the time budget is used. An analysis can take minutes, so one run of the job stays
// well inside the function's limit by not starting another once `budgetMs` has passed.
export async function retryDueAnalyses(admin: Db, opts: { schedule: (fn: () => Promise<unknown>) => void; budgetMs?: number; limit?: number; now?: Date }): Promise<RetryReport> {
  const now = opts.now ?? new Date();
  const budgetMs = opts.budgetMs ?? 120_000;
  const startedAt = Date.now();
  // Every run this job starts shares the job's own limit: a run started late in the batch gets what is left, not a full request's time.
  const deadline = analysisDeadline(startedAt);
  const report: RetryReport = { ready: true, due: 0, ran: 0, recovered: 0, failedAgain: 0, skipped: 0 };

  const { data, error } = await admin
    .from("signal_assets")
    .select("id, user_id, org_id, filename, format, platform, platforms, storage_path, objective, revision_of, attempts, retry_after")
    .eq("status", "failed")
    .not("retry_after", "is", null)
    .lte("retry_after", now.toISOString())
    .order("retry_after", { ascending: true })
    .limit(opts.limit ?? 5)
    .returns<Row[]>();
  if (error) return { ...report, ready: false };
  const rows = data ?? [];
  report.due = rows.length;

  for (const row of rows) {
    if (Date.now() - startedAt > budgetMs) break;
    const attempts = row.attempts ?? 1;
    const dropRetry = () => admin.from("signal_assets").update({ retry_after: null }).eq("id", row.id).eq("status", "failed");

    // The person may have retried by hand, or the upload may be gone: leave it alone, and stop asking.
    if (!row.storage_path || !row.filename || (row.format !== "video" && row.format !== "static" && row.format !== "carousel") || attempts >= MAX_ATTEMPTS) {
      await dropRetry();
      report.skipped++;
      continue;
    }
    const { data: siblings } = await admin.from("signal_assets").select("id, status, created_at").eq("storage_path", row.storage_path).returns<{ id: string; status: string; created_at: string }[]>();
    if (supersededBy(row.id, (siblings ?? []).map((r) => ({ id: r.id, status: r.status, createdAt: r.created_at })), now)) {
      await dropRetry();
      report.skipped++;
      continue;
    }

    // The same limits as a new analysis (monthly count, running at once). If they say wait, the run stays queued for the next pass.
    if (row.org_id) {
      const allowance = await checkAllowance(admin, row.org_id, now);
      if (!allowance.ok) {
        report.skipped++;
        continue;
      }
    }

    // Claim it. The update only matches while the row is still failed, so two passes of the job (or a
    // person retrying at the same moment) cannot run it twice. created_at moves to now so the run is timed from when it
    // actually started: a re-run that kept its old date would look crashed to the stale-run check straight away.
    const { data: claimed } = await admin
      .from("signal_assets")
      .update({ status: "processing", error: null, error_class: null, retry_after: null, attempts: attempts + 1, created_at: now.toISOString() })
      .eq("id", row.id)
      .eq("status", "failed")
      .select("id");
    if (!claimed || claimed.length === 0) {
      report.skipped++;
      continue;
    }

    let email: string | null = null;
    try {
      email = (await admin.auth.admin.getUserById(row.user_id)).data.user?.email ?? null;
    } catch {
      // Only used to leave internal accounts out of analytics.
    }
    const placements = (row.platforms ?? (row.platform ? [row.platform] : [])).filter(isPlatform) as Platform[];
    track({ userId: row.user_id, orgId: row.org_id, email, event: "analysis_retry_started", properties: { format: row.format, attempt: attempts + 1 }, dedupe: [row.id, String(attempts + 1)] });

    report.ran++;
    const outcome = await runAnalysis(admin, {
      assetId: row.id,
      storagePath: row.storage_path,
      filename: row.filename,
      format: row.format,
      platforms: placements.length > 0 ? placements : ["Meta"],
      objective: isObjective(row.objective) ? row.objective : null,
      revisionOf: row.revision_of,
      user: { id: row.user_id, email },
      orgId: row.org_id,
      attempts: attempts + 1,
      schedule: opts.schedule,
      deadline,
    });
    if (outcome.ok) report.recovered++;
    else report.failedAgain++;
  }
  return report;
}
