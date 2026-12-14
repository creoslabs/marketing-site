import type { SupabaseClient } from "@supabase/supabase-js";
import { analyzePost, assertGroqKeyWorks } from "./deep-analysis";
import { getApifyToken, fetchTikTokVideoUrl } from "./apify";
import { analysisErrorClass, trackOutlier, type AnalysisSurface } from "./analytics";

type PostForAnalysis = {
  id: string;
  caption: string | null;
  url: string;
  platform: string;
  video_url: string | null;
  duration_seconds: number | null;
};

export async function analyzeOutlierPost({
  admin,
  post,
  userId,
  surface = "manual",
}: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- this project doesn't generate a Database type for the Supabase client.
  admin: SupabaseClient<any>;
  post: PostForAnalysis;
  // The person the analysis is for, so the Claude call is attributed to them in PostHog.
  userId?: string;
  // For analytics only: asked for on the post's page (manual) or picked by a pull (auto).
  surface?: AnalysisSurface;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  await admin.from("outlier_posts").update({ analysis_status: "analyzing", analysis_error: null }).eq("id", post.id);
  const startedAt = Date.now();

  try {
    // Before anything that costs money: a TikTok post needs a paid Apify run
    // just to get its video, and that would be wasted if transcription can't
    // run afterwards.
    await assertGroqKeyWorks();

    let videoUrl = post.video_url;

    // TikTok's pull doesn't fetch a downloadable video for every post (that
    // costs extra per post via Apify's download add-on) — resolve one now,
    // for just this post, since it's actually going to be analyzed.
    if (!videoUrl && post.platform === "TT") {
      const apifyToken = getApifyToken();
      videoUrl = await fetchTikTokVideoUrl(post.url, apifyToken);
      if (videoUrl) {
        await admin.from("outlier_posts").update({ video_url: videoUrl }).eq("id", post.id);
      }
    }

    if (!videoUrl) {
      throw new Error("Couldn't get a downloadable video for this post.");
    }

    const result = await analyzePost({
      videoUrl,
      caption: post.caption ?? "",
      durationSeconds: post.duration_seconds ?? 0,
      ai: { distinctId: userId, sessionId: post.id },
    });

    await admin
      .from("outlier_posts")
      .update({
        analysis_status: "done",
        transcript: result.transcript,
        beats: result.beats,
        hook_tags: result.hookTags,
        analyzed_at: new Date().toISOString(),
      })
      .eq("id", post.id);

    await trackOutlier(admin, userId, "outlier_post_analyzed", { surface, platform: post.platform, duration_ms: Date.now() - startedAt });
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Analysis failed.";
    await admin.from("outlier_posts").update({ analysis_status: "failed", analysis_error: message }).eq("id", post.id);
    await trackOutlier(admin, userId, "outlier_post_analysis_failed", { surface, platform: post.platform, error_class: analysisErrorClass(message), duration_ms: Date.now() - startedAt });
    return { ok: false, error: message };
  }
}
