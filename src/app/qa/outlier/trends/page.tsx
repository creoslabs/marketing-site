import type { Metadata } from "next";
import { TrendsView } from "@/app/outlier/trends/trends-view";
import { WorthRepurposingCard } from "@/app/outlier/trends/worth-repurposing";
import { OutlierFrame } from "../../outlier-frame";
import { FIXTURE_PATTERNS, FIXTURE_POSTS } from "../../outlier-fixture";

export const metadata: Metadata = { title: "Outlier Trends fixture", robots: { index: false, follow: false } };

// Outlier Trends on synthetic data inside the real shell. `?state=empty` shows the page before any hook style is shared by two creators.
// Development only: 404 in production.
export default async function OutlierTrendsFixture({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  const { state } = await searchParams;
  const patterns = state === "empty" ? [] : FIXTURE_PATTERNS;
  const top = patterns[0] ?? null;
  const key = top?.tag.trim().toLowerCase();
  const topPosts = key ? FIXTURE_POSTS.filter((p) => p.hookTags.some((t) => t.trim().toLowerCase() === key)) : [];
  return (
    <OutlierFrame>
      <TrendsView patterns={patterns} worthRepurposing={top ? <WorthRepurposingCard top={top} posts={topPosts} /> : null} />
    </OutlierFrame>
  );
}
