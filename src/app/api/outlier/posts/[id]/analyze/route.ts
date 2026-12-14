import { revalidateOutlier } from "@/lib/outlier/cache";
import { NextResponse, after } from "next/server";
import { getVerifiedUser } from "@/lib/supabase/data";
import { createAdminClient } from "@/lib/supabase/admin";
import { analyzeOutlierPost } from "@/lib/outlier/analyze-post";
import { shouldNotify } from "@/lib/notification-prefs";
import { getOutlierPause, pausedMessage } from "@/lib/outlier/pause";

// Download + ffmpeg + Groq transcription + a Claude text call for one short
// video — the same order of magnitude as Signal's per-asset video pipeline.
export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(_request: Request, ctx: RouteContext<"/api/outlier/posts/[id]/analyze">) {
  const user = await getVerifiedUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }
  // Clear the cached Outlier lists once this request has finished writing.
  after(() => revalidateOutlier(user.id));

  let admin;
  try {
    admin = createAdminClient();
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Not configured." }, { status: 503 });
  }

  const { id } = await ctx.params;

  const { data: post } = await admin
    .from("outlier_posts")
    .select("id, caption, url, platform, video_url, duration_seconds, handle_id, outlier_handles!inner(user_id)")
    .eq("id", id)
    .single();

  if (!post || (post.outlier_handles as unknown as { user_id: string }).user_id !== user.id) {
    return NextResponse.json({ error: "Post not found." }, { status: 404 });
  }

  // A TikTok post with no video file yet needs a paid Apify fetch to get one. That waits while fetching is paused; a post that already has its
  // video (every Instagram post, and TikTok posts fetched before) is analysed as normal.
  if (!post.video_url && post.platform === "TT") {
    const pause = await getOutlierPause(admin);
    if (pause.paused) return NextResponse.json({ error: pausedMessage(pause, "video"), paused: true }, { status: 503 });
  }

  const result = await analyzeOutlierPost({ admin, post, userId: user.id, surface: "manual" });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 500 });
  }

  if (await shouldNotify(admin, user.id, "analysis")) {
    await admin.from("notifications").insert({
      user_id: user.id,
      title: "Post analyzed",
      body: "Transcript and structure are ready.",
      href: `/outlier/video/${id}`,
    });
  }

  return NextResponse.json({ ok: true });
}
