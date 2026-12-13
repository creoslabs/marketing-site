import type { Metadata } from "next";
import { FeedGrid } from "@/app/outlier/feed/feed-grid";
import { OutlierFrame } from "../../outlier-frame";
import { FIXTURE_CREATORS, FIXTURE_POSTS } from "../../outlier-fixture";

export const metadata: Metadata = { title: "Outlier Feed fixture", robots: { index: false, follow: false } };

// The Feed on synthetic data inside the real shell. `?state=empty` shows the no-creators page, `?state=unpulled` a watchlist with no posts,
// `?state=under` a feed where nothing has crossed 2× yet. Development only: 404 in production.
export default async function OutlierFeedFixture({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  const { state } = await searchParams;
  const creators = state === "empty" ? [] : FIXTURE_CREATORS;
  const posts = state === "empty" || state === "unpulled" ? [] : state === "under" ? FIXTURE_POSTS.filter((p) => p.score < 2) : FIXTURE_POSTS;
  const tags = new Map<string, string>();
  for (const p of posts) for (const t of p.hookTags) tags.set(t.trim().toLowerCase(), t.trim());
  return (
    <OutlierFrame>
      <FeedGrid
        creators={creators}
        initialPosts={posts}
        outlierCount={posts.filter((p) => p.score >= 2).length}
        platforms={[...new Set(posts.map((p) => p.platform))]}
        hookOptions={[...tags.entries()].sort((a, b) => a[1].localeCompare(b[1]))}
        initialLoadedAll
      />
    </OutlierFrame>
  );
}
