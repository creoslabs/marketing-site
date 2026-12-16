import { NextResponse, after } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { retryDueAnalyses } from "@/lib/signal/retry-run";
import { checkAnalysisHealth } from "@/lib/signal/health";

// Re-runs analyses that failed for a reason outside the file (a busy AI service, a dropped connection, a stopped function),
// then checks whether failures are piling up. See lib/signal/retry-run.ts and lib/signal/health.ts.
//
// vercel.json runs it once a day, because Hobby plans allow daily crons only. On Pro, change the schedule to every 5 minutes
// (`*/5 * * * *`) and a failed analysis is picked up shortly after its backoff (5, 15, then 60 minutes) instead of the next day.
export const runtime = "nodejs";
// Equal to ANALYSIS_MAX_SECONDS (lib/signal/request-guards.ts): a literal, because Next reads it at build time.
export const maxDuration = 800;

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
