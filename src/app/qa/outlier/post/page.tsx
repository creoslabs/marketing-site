import type { Metadata } from "next";
import { PostView, type PostViewRow } from "@/app/outlier/video/post-view";
import { OutlierFrame } from "../../outlier-frame";
import { FIXTURE_COLLECTIONS, fixturePostDetail } from "../../outlier-fixture";

export const metadata: Metadata = { title: "Outlier Post fixture", robots: { index: false, follow: false } };

// The Outlier post page on synthetic data inside the real shell. `?id=p2` shows a long-form YouTube post (16:9 stage); `?state=none` a post not
// analysed yet, `?state=analysing` one being analysed, `?state=failed` a failed analysis with its error, `?state=novideo` a post with no
// downloadable video. Development only: 404 in production.
export default async function OutlierPostFixture({ searchParams }: { searchParams: Promise<{ id?: string; state?: string }> }) {
  const { id, state } = await searchParams;
  const detail = fixturePostDetail(id);
  const notDone = { transcript: [], beats: [], hook_tags: [] };
  const row: PostViewRow =
    state === "none"
      ? { ...detail.row, ...notDone, analysis_status: "none" }
      : state === "analysing"
        ? { ...detail.row, ...notDone, analysis_status: "analyzing" }
        : state === "failed"
          ? { ...detail.row, ...notDone, analysis_status: "failed", analysis_error: "Transcription failed: the audio could not be downloaded. Try again in a few minutes." }
          : state === "novideo"
            ? { ...detail.row, ...notDone, analysis_status: "none", video_url: null, platform: "IG" }
            : detail.row;
  return (
    <OutlierFrame>
      <PostView post={state === "novideo" ? { ...detail.post, platform: "IG" } : detail.post} creator={detail.creator} rank={detail.rank} outOf={detail.outOf} row={row} collections={FIXTURE_COLLECTIONS} />
    </OutlierFrame>
  );
}
