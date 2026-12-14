import type { SupabaseClient } from "@supabase/supabase-js";
import { getApifyToken, pullTikTok, pullInstagram, pullYouTube } from "./apify";
import { analyzeOutlierPost } from "./analyze-post";
import { AUTO_ANALYZE_MIN_MULTIPLE, canTranscribe } from "./auto-analysis";
import { afterFailure } from "./handle-health";
import { classifyPullFailure } from "@/app/outlier/pull-errors";
import { shouldNotify } from "@/lib/notification-prefs";
import { revalidateOutlier } from "@/lib/outlier/cache";
import { emitSafe } from "@/lib/integrations/deliver";
import { buildOutlierPayload } from "@/lib/integrations/messages";
import { trackOutlier, type PullSurface } from "./analytics";

function medianOf(nums: number[]) {
  if (nums.length === 0) return 0;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? Math.round((sorted[mid - 1] + sorted[mid]) / 2) : sorted[mid];
}

export type HandleToPull = { id: string; user_id: string; creator_id: string; platform: "TT" | "IG" | "YT"; handle: string };
export type PullOutcome = { ok: true; newCount: number; totalPulled: number; autoAnalyzed: string | null } | { ok: false; error: string };

// A creator's median is computed across ALL of their handles combined
// (matching how the UI's buildCreator() already does it), not per-handle —
// so this re-derives it fresh from every post under the creator rather
// than just the handle that was just pulled. Needs at least 6 posts before
// trusting a comparison, same threshold as the UI's own trend displays
// (Outlier's computeMedianTrend, Signal's computeScoreTrend) — and only
// fires a notification past a 25% shift, since real short-form view counts
// are naturally noisy and a smaller move isn't "meaningful" on its own.
const TREND_ALERT_THRESHOLD_PCT = 25;
// An outlier alert needs to be at least this many times the handle's median
// (the Outlier feed's own default bar) and is capped per pull.
const OUTLIER_ALERT_MULTIPLE = 2;
const MAX_ALERTS_PER_PULL = 3;
const nowMs = () => Date.now();

async function checkMedianTrend(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  admin: SupabaseClient<any>,
  creatorId: string,
  userId: string
) {
  const { data: handleRows } = await admin.from("outlier_handles").select("id").eq("creator_id", creatorId);
  const handleIds = (handleRows ?? []).map((h) => h.id as string);
  if (handleIds.length === 0) return;

  const { data: postRows } = await admin.from("outlier_posts").select("views").in("handle_id", handleIds);
  const views = (postRows ?? []).map((r) => r.views as number);
  if (views.length < 6) return;

  const newMedian = medianOf(views);
  const { data: creatorRow } = await admin
    .from("outlier_creators")
    .select("last_median, display_name")
    .eq("id", creatorId)
    .single();

  const oldMedian = creatorRow?.last_median as number | null;
  if (oldMedian !== null && oldMedian !== undefined && oldMedian > 0) {
    const pctChange = ((newMedian - oldMedian) / oldMedian) * 100;
    if (Math.abs(pctChange) >= TREND_ALERT_THRESHOLD_PCT && (await shouldNotify(admin, userId, "trend"))) {
      const direction = pctChange >= 0 ? "jumped" : "dropped";
      await admin.from("notifications").insert({
        user_id: userId,
        title: `${creatorRow?.display_name ?? "A creator"}'s median ${direction} ${Math.abs(Math.round(pctChange))}%`,
        body: `New median ${newMedian.toLocaleString()} views, was ${oldMedian.toLocaleString()}.`,
        href: `/outlier/creators/${creatorId}`,
      });
    }
  }

  await admin.from("outlier_creators").update({ last_median: newMedian }).eq("id", creatorId);
}

// The full pull pipeline for one handle — fetch via Apify, upsert posts,
// auto-analyze the best new outlier, and record a job + notification.
// Shared by the interactive "Pull now" route and the scheduled cron route
// so both behave identically and stay in sync.
export async function pullHandle(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- this project doesn't generate a Database type for the Supabase client.
  admin: SupabaseClient<any>,
  handle: HandleToPull,
  // 30 meant a prolific creator's older posts could age out of the scrape
  // window and stop having their views refreshed at all, even if they were
  // still genuinely picking up steam. 50 doesn't eliminate that (nothing
  // short of unbounded history would), but it buys meaningfully more runway
  // for a fairly cheap increase in what each pull fetches.
  postLimit = 50,
  // Who started it, for analytics only: "Pull now" (manual) or the daily cron (scheduled).
  surface: PullSurface = "manual"
): Promise<PullOutcome> {
  const startedAt = nowMs();
  const { data: jobRow } = await admin
    .from("outlier_jobs")
    .insert({ user_id: handle.user_id, handle_id: handle.id, state: "running", stage: "Pulling posts…" })
    .select("id")
    .single();
  const jobId = jobRow?.id as string | undefined;
  // Cached lists (incl. the running-pulls count) update as the pull starts and ends.
  revalidateOutlier(handle.user_id);

  await admin.from("outlier_handles").update({ status: "pulling", error: null }).eq("id", handle.id);

  try {
    const token = getApifyToken();

    const { posts: rawPosts, avatarUrl } =
      handle.platform === "TT"
        ? await pullTikTok(handle.handle, token, postLimit)
        : handle.platform === "IG"
          ? await pullInstagram(handle.handle, token, postLimit)
          : await pullYouTube(handle.handle, token, postLimit);

    const { data: existing } = await admin.from("outlier_posts").select("external_id").eq("handle_id", handle.id);
    const existingIds = new Set((existing ?? []).map((r) => r.external_id));
    const newCount = rawPosts.filter((p) => !existingIds.has(p.externalId)).length;

    if (avatarUrl) {
      await admin.from("outlier_handles").update({ avatar_url: avatarUrl }).eq("id", handle.id);
    }

    if (rawPosts.length > 0) {
      const { error: upsertError } = await admin.from("outlier_posts").upsert(
        rawPosts.map((p) => ({
          handle_id: handle.id,
          external_id: p.externalId,
          platform: handle.platform,
          caption: p.caption,
          url: p.url,
          video_url: p.videoUrl,
          thumbnail_url: p.thumbnailUrl,
          views: p.views,
          likes: p.likes,
          comments: p.comments,
          shares: p.shares,
          saves: p.saves,
          followers: p.followers,
          duration_seconds: p.durationSeconds,
          posted_at: p.postedAt,
        })),
        { onConflict: "handle_id,external_id" }
      );
      if (upsertError) throw new Error(upsertError.message);
    }

    await admin
      .from("outlier_handles")
      .update({ status: "active", last_pulled_at: new Date().toISOString(), error: null })
      .eq("id", handle.id);
    // Separate from the update above on purpose: consecutive_failures comes
    // from migration 0023, and a missing column must never fail a good pull.
    await admin.from("outlier_handles").update({ consecutive_failures: 0 }).eq("id", handle.id);

    if (jobId) {
      await admin
        .from("outlier_jobs")
        .update({ state: "done", new_posts_count: newCount, finished_at: new Date().toISOString() })
        .eq("id", jobId);
    }

    await checkMedianTrend(admin, handle.creator_id, handle.user_id);

    // Auto-analyze the single best never-analyzed outlier (the rule is in ./auto-analysis) — analyzing every
    // pulled post (or even every new one) would multiply download+
    // transcribe+Claude cost across a whole pull for posts nobody will ever
    // look at, and could easily blow well past this request's time budget.
    // The rest stay one click away via the manual "Transcribe & analyse"
    // button. Eligibility is "never analyzed" rather than "new this pull" —
    // a post that flopped on day one and later crosses the outlier bar
    // (its views/likes get refreshed on every pull, same as any other post)
    // is still a real find and shouldn't be permanently skipped just
    // because it already existed before this specific pull.
    let autoAnalyzed: string | null = null;
    const { data: allPostRows } = await admin
      .from("outlier_posts")
      .select("id, external_id, caption, url, video_url, duration_seconds, views, analyzed_at, analysis_status")
      .eq("handle_id", handle.id);
    const median = medianOf((allPostRows ?? []).map((r) => r.views));
    const bestNew = (allPostRows ?? [])
      // A post whose analysis already failed (or is mid-run) is left for the
      // manual "Retry analysis" button. Retrying it on every pull re-ran a paid
      // TikTok video fetch each time, for an analysis that kept failing the
      // same way until its cause (an expired key, say) was fixed.
      .filter(
        (r) =>
          r.analyzed_at === null &&
          r.analysis_status !== "failed" &&
          r.analysis_status !== "analyzing" &&
          canTranscribe(handle.platform) &&
          median > 0 &&
          r.views / median >= AUTO_ANALYZE_MIN_MULTIPLE
      )
      .sort((a, b) => b.views - a.views)[0];

    if (bestNew) {
      const result = await analyzeOutlierPost({
        admin,
        post: { ...bestNew, platform: handle.platform },
        userId: handle.user_id,
        surface: "auto",
      });
      if (result.ok) autoAnalyzed = bestNew.id;
    }

    // Outlier alerts for integrations: posts that only just appeared, were
    // published in the last week, and are well above this handle's median.
    // First pulls of a handle are skipped — its whole back catalogue is
    // "new" then, and none of it is breaking out right now. Capped so one
    // pull can't flood a channel; the cron sends them within the minute.
    const wasFirstPull = existingIds.size === 0;
    const weekAgo = nowMs() - 7 * 24 * 60 * 60 * 1000;
    if (!wasFirstPull && median > 0) {
      const breakouts = (allPostRows ?? [])
        .filter((r) => !existingIds.has(r.external_id) && r.views / median >= OUTLIER_ALERT_MULTIPLE)
        .map((r) => ({ id: r.id as string, multiple: r.views / median }))
        .sort((a, b) => b.multiple - a.multiple)
        .slice(0, MAX_ALERTS_PER_PULL);
      const recentIds = new Set(rawPosts.filter((p) => new Date(p.postedAt).getTime() >= weekAgo).map((p) => p.externalId));
      for (const b of breakouts) {
        const row = (allPostRows ?? []).find((r) => r.id === b.id);
        if (!row || !recentIds.has(row.external_id)) continue;
        await emitSafe(handle.user_id, "outlier_detected", () => buildOutlierPayload(admin, handle.user_id, b.id));
      }
    }

    if (await shouldNotify(admin, handle.user_id, "pull")) {
      await admin.from("notifications").insert({
        user_id: handle.user_id,
        title: `Pulled @${handle.handle}`,
        body: autoAnalyzed
          ? `${newCount} new post${newCount === 1 ? "" : "s"} · ${rawPosts.length} total · top outlier analyzed automatically.`
          : `${newCount} new post${newCount === 1 ? "" : "s"} · ${rawPosts.length} total this pull.`,
        href: autoAnalyzed ? `/outlier/video/${autoAnalyzed}` : "/outlier/feed",
      });
    }

    await trackOutlier(
      admin,
      handle.user_id,
      "outlier_pull_completed",
      { surface, platform: handle.platform, new_posts: newCount, posts_pulled: rawPosts.length, auto_analyzed: autoAnalyzed !== null, duration_ms: nowMs() - startedAt },
      jobId ? [jobId] : undefined
    );
    revalidateOutlier(handle.user_id);
    return { ok: true, newCount, totalPulled: rawPosts.length, autoAnalyzed };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Pull failed.";

    // A handle that keeps failing (private, renamed, deleted) is paused after a
    // few pulls in a row instead of being re-scraped every day. Key and Apify-
    // limit failures don't count: every handle fails those the same way, and
    // none of them is the handle's fault. consecutive_failures comes from
    // migration 0023 — until it has run, the read below returns nothing and
    // handles simply never pause.
    const { kind } = classifyPullFailure(message);
    const { data: failureRow } = await admin.from("outlier_handles").select("consecutive_failures").eq("id", handle.id).maybeSingle();
    const outcome = failureRow ? afterFailure((failureRow.consecutive_failures as number | null) ?? 0, kind) : { failures: 0, pause: false };

    // 'paused' is only a valid status once the same migration has run; if the
    // write is refused, fall back to a plain error so the failure is recorded.
    if (outcome.pause) {
      const { error: pauseError } = await admin.from("outlier_handles").update({ status: "paused", error: message }).eq("id", handle.id);
      if (pauseError) await admin.from("outlier_handles").update({ status: "error", error: message }).eq("id", handle.id);
    } else {
      await admin.from("outlier_handles").update({ status: "error", error: message }).eq("id", handle.id);
    }
    if (failureRow) await admin.from("outlier_handles").update({ consecutive_failures: outcome.failures }).eq("id", handle.id);

    if (jobId) {
      await admin.from("outlier_jobs").update({ state: "failed", error: message, finished_at: new Date().toISOString() }).eq("id", jobId);
    }
    if (await shouldNotify(admin, handle.user_id, "pull_failed")) {
      await admin.from("notifications").insert({
        user_id: handle.user_id,
        title: outcome.pause ? `Paused @${handle.handle}` : `Pull failed — @${handle.handle}`,
        body: outcome.pause
          ? `${outcome.failures} failed pulls in a row, so scheduled pulls are paused for this handle. Last error: ${message} Pull it manually to resume.`
          : message,
        href: "/outlier/progress",
      });
    }
    await trackOutlier(admin, handle.user_id, "outlier_pull_failed", { surface, platform: handle.platform, error_class: kind, status: outcome.pause ? "handle_paused" : "error", duration_ms: nowMs() - startedAt }, jobId ? [jobId] : undefined);
    revalidateOutlier(handle.user_id);
    return { ok: false, error: message };
  }
}
