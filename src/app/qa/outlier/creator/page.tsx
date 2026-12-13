import type { Metadata } from "next";
import { CreatorView } from "@/app/outlier/creators/[id]/creator-view";
import { OutlierFrame } from "../../outlier-frame";
import { fixtureCreatorDetail } from "../../outlier-fixture";

export const metadata: Metadata = { title: "Outlier Creator fixture", robots: { index: false, follow: false } };

// One Outlier creator on synthetic data inside the real shell. `?id=cr1..cr4` picks the creator (cr1 has two platforms, cr4 thin history),
// `?platform=TT|IG|YT` the platform tab, `?state=empty` a creator with nothing pulled or analysed yet, `?state=paused` a paused handle.
// Development only: 404 in production.
export default async function OutlierCreatorFixture({ searchParams }: { searchParams: Promise<{ id?: string; platform?: string; state?: string }> }) {
  const { id, platform, state } = await searchParams;
  const detail = fixtureCreatorDetail(id);
  const data =
    state === "empty"
      ? {
          ...detail,
          creator: { ...detail.creator, notes: null, medianTrend: null, handles: detail.creator.handles.map((h) => ({ ...h, postCount: 0, thin: true })) },
          posts: [],
          patterns: { analyzedCount: 0, hookTags: [], beatNames: [] },
        }
      : state === "paused"
        ? { ...detail, creator: { ...detail.creator, handles: detail.creator.handles.map((h, i) => (i === 0 ? { ...h, paused: true } : h)) } }
        : detail;
  return (
    <OutlierFrame>
      <CreatorView data={data} platform={platform} basePath={id ? `/qa/outlier/creator?id=${id}` : "/qa/outlier/creator"} />
    </OutlierFrame>
  );
}
