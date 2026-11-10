import { NextResponse, after } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { kickDelivery } from "@/lib/integrations/deliver";
import { pullHandle, type HandleToPull } from "@/lib/outlier/pull-handle";
import { isCadence, isHandleDue, type Cadence } from "@/lib/outlier/handle-health";
import { getApifyHealth, overSpendGuard, SPEND_GUARD_PCT, type ApifyUsage } from "@/lib/outlier/key-health";
import { shouldNotify } from "@/lib/notification-prefs";

// Runs on Vercel Cron once a day (see vercel.json). Each handle is then pulled
// only if it is *due*: its own cadence decides how often (daily for creators
// who post a lot, weekly for quiet ones, or whatever was set on the handle),
// paused handles are skipped, and a user whose Apify usage is near the monthly
// limit is skipped entirely. The manual "Pull now" button
// (src/app/api/outlier/pull/route.ts) is the on-demand side and shares the
// same pullHandle() pipeline.
export const runtime = "nodejs";
export const maxDuration = 300;

// Account-wide floor on how often any handle is re-scraped. Apify bills per
// result, so spend is handles × posts × pulls: the default is daily, and
// OUTLIER_PULL_INTERVAL_HOURS (e.g. 72 or 168) in the environment slows
// everything down with no code change. Per-handle cadence can only be slower
// than this, never faster.
const BASE_INTERVAL_HOURS = Math.max(24, Number(process.env.OUTLIER_PULL_INTERVAL_HOURS) || 24);

// A handle's first pull backfills its history; every later scheduled pull only
// needs the newest posts (and refreshed counts on recent ones), so it asks for
// fewer — roughly halving the standing daily cost.
const FIRST_PULL_LIMIT = 50;
const REFRESH_PULL_LIMIT = 25;

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

type CronHandle = HandleToPull & { last_pulled_at: string | null; cadence?: string | null };

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) {
    return NextResponse.json({ error: "CRON_SECRET not configured." }, { status: 503 });
  }
  if (request.headers.get("authorization") !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let admin;
  try {
    admin = createAdminClient();
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Not configured." }, { status: 503 });
  }

  // Paused handles are left alone until someone pulls them manually. The
  // cadence column comes from migration 0023; if it isn't there yet the first
  // query errors and the legacy columns are used, so pulls never stop working
  // just because a migration is pending.
  let candidates: CronHandle[] | null = null;
  {
    const withCadence = await admin
      .from("outlier_handles")
      .select("id, user_id, creator_id, platform, handle, last_pulled_at, cadence")
      .neq("status", "paused")
      .returns<CronHandle[]>();
    if (!withCadence.error) {
      candidates = withCadence.data;
    } else {
      const legacy = await admin
        .from("outlier_handles")
        .select("id, user_id, creator_id, platform, handle, last_pulled_at")
        .neq("status", "paused")
        .returns<CronHandle[]>();
      if (legacy.error) {
        return NextResponse.json({ error: legacy.error.message }, { status: 500 });
      }
      candidates = legacy.data;
    }
  }
  if (!candidates || candidates.length === 0) {
    return NextResponse.json({ pulled: 0, results: [] });
  }

  // How much each handle has posted this week decides "auto" cadence.
  const now = Date.now();
  const { data: recentPosts } = await admin
    .from("outlier_posts")
    .select("handle_id")
    .in("handle_id", candidates.map((h) => h.id))
    .gte("posted_at", new Date(now - WEEK_MS).toISOString());
  const postsLast7Days = new Map<string, number>();
  for (const row of recentPosts ?? []) {
    postsLast7Days.set(row.handle_id as string, (postsLast7Days.get(row.handle_id as string) ?? 0) + 1);
  }

  const dueHandles = candidates.filter((h) =>
    isHandleDue(
      { cadence: (isCadence(h.cadence) ? h.cadence : "auto") as Cadence, lastPulledAt: h.last_pulled_at, postsLast7Days: postsLast7Days.get(h.id) ?? 0 },
      now,
      BASE_INTERVAL_HOURS
    )
  );
  if (dueHandles.length === 0) {
    return NextResponse.json({ pulled: 0, results: [] });
  }

  // One handle at a time, same as the multi-handle "Pull all" flow — this
  // is a scheduled background job, not a page a user is staring at, so
  // there's no reason to parallelize against Apify's rate limits.
  const userKeyCache = new Map<string, { apifyKey: string | null; groqKey: string | null; anthropicKey: string | null }>();
  // One usage lookup per distinct Apify token, not per handle.
  const usageByToken = new Map<string, ApifyUsage | null>();
  const budgetNotified = new Set<string>();
  const results: { handleId: string; handle: string; ok: boolean; newCount?: number; error?: string; skipped?: "budget" }[] = [];

  for (const handle of dueHandles) {
    let apiKeys = userKeyCache.get(handle.user_id);
    if (!apiKeys) {
      const { data: userData } = await admin.auth.admin.getUserById(handle.user_id);
      const metadata = userData?.user?.user_metadata;
      apiKeys = {
        apifyKey: typeof metadata?.outlier_apify_api_key === "string" ? metadata.outlier_apify_api_key : null,
        groqKey: typeof metadata?.outlier_groq_api_key === "string" ? metadata.outlier_groq_api_key : null,
        anthropicKey: typeof metadata?.signal_anthropic_api_key === "string" ? metadata.signal_anthropic_api_key : null,
      };
      userKeyCache.set(handle.user_id, apiKeys);
    }

    // Spend guard: once a token's monthly Apify usage is near its limit,
    // scheduled pulls stop for everyone using it. Manual pulls still work —
    // those are deliberate, and the user is told the usage when they start one.
    const token = apiKeys.apifyKey || process.env.APIFY_API_TOKEN || null;
    if (token) {
      if (!usageByToken.has(token)) usageByToken.set(token, (await getApifyHealth(token)).usage);
      const usage = usageByToken.get(token) ?? null;
      if (overSpendGuard(usage)) {
        results.push({ handleId: handle.id, handle: handle.handle, ok: false, skipped: "budget", error: `Apify usage is at ${usage!.pct}% of the monthly limit.` });
        if (!budgetNotified.has(handle.user_id)) {
          budgetNotified.add(handle.user_id);
          await notifyBudgetPause(admin, handle.user_id, usage!);
        }
        continue;
      }
    }

    const result = await pullHandle(admin, handle, apiKeys, handle.last_pulled_at ? REFRESH_PULL_LIMIT : FIRST_PULL_LIMIT);
    results.push(
      result.ok
        ? { handleId: handle.id, handle: handle.handle, ok: true, newCount: result.newCount }
        : { handleId: handle.id, handle: handle.handle, ok: false, error: result.error }
    );
  }

  // Outlier alerts queued by these pulls go out now; the daily integrations
  // cron is only the retry/digest safety net.
  kickDelivery(after);
  return NextResponse.json({ pulled: results.filter((r) => !r.skipped).length, skippedForBudget: results.filter((r) => r.skipped === "budget").length, results });
}

// Tell the user once a week at most — the cron runs daily, and the same
// "paused" message every morning would just be noise.
async function notifyBudgetPause(admin: ReturnType<typeof createAdminClient>, userId: string, usage: ApifyUsage) {
  const title = "Scheduled pulls paused";
  const since = new Date(Date.now() - WEEK_MS).toISOString();
  const { data: recent } = await admin.from("notifications").select("id").eq("user_id", userId).eq("title", title).gte("created_at", since).limit(1);
  if ((recent ?? []).length > 0) return;
  if (!(await shouldNotify(admin, userId, "pull_failed"))) return;
  await admin.from("notifications").insert({
    user_id: userId,
    title,
    body: `Your Apify usage is $${usage.usedUsd.toFixed(2)} of $${usage.limitUsd.toFixed(2)} this month (${usage.pct}%), so scheduled pulls stop at ${SPEND_GUARD_PCT}% until it resets. You can still pull manually.`,
    href: "/workspace/account",
  });
}
