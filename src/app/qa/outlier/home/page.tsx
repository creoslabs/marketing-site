import type { Metadata } from "next";
import { HomeView } from "@/app/outlier/home-view";
import { BatchRepurposeButton } from "@/app/outlier/creator-actions";
import { OutlierFrame } from "../../outlier-frame";
import { FIXTURE_CREATORS, FIXTURE_JOBS, FIXTURE_PATTERNS, FIXTURE_POSTS, FIXTURE_REPURPOSES } from "../../outlier-fixture";

export const metadata: Metadata = { title: "Outlier Home fixture", robots: { index: false, follow: false } };

// Outlier Home on synthetic data inside the real shell. `?state=empty` shows the first-run page, `?state=new` the checklist part-way,
// `?state=paused` the paused-pulls callout. Development only: 404 in production.
export default async function OutlierHomeFixture({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  const { state } = await searchParams;
  const ranked = [...FIXTURE_POSTS].sort((a, b) => b.score - a.score);
  const empty = state === "empty";
  const fresh = state === "new";
  const topPattern = FIXTURE_PATTERNS.find((p) => p.creatorCount >= 3) ?? null;
  return (
    <OutlierFrame>
      <HomeView
        data={{
          firstName: "Alex",
          creators: empty ? [] : FIXTURE_CREATORS,
          topPosts: fresh ? ranked.slice(0, 5).map((p) => ({ ...p, analysisStatus: "none" as const, hookTags: [] })) : ranked.slice(0, 5),
          summary: { total: FIXTURE_POSTS.length, outlierCount: FIXTURE_POSTS.filter((p) => p.score >= 2).length, anyAnalyzed: !fresh, bestScore: ranked[0].score, bestPostId: ranked[0].id },
          jobs: FIXTURE_JOBS,
          paused: state === "paused" ? { key: "limit", kind: "limit", title: "Monthly limit reached", raw: "Monthly usage hard limit exceeded", creatorIds: ["cr4"], jobs: FIXTURE_JOBS.filter((j) => j.state === "failed") } : null,
          recentRepurposes: fresh ? [] : FIXTURE_REPURPOSES,
          topPattern: fresh ? null : topPattern,
        }}
        patternAction={topPattern ? <BatchRepurposeButton posts={FIXTURE_POSTS.filter((p) => p.hookTags.includes(topPattern.tag))} variant="ghost" /> : null}
      />
    </OutlierFrame>
  );
}
