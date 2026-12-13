import type { Metadata } from "next";
import { Suspense } from "react";
import { getUser, getDisplayName } from "@/lib/supabase/data";
import { getCreators, getTopPosts, getPostSummary, getJobs, getRecentRepurposes, getFavouritePosts, getCollections, getHookStylePatterns } from "./live-data";
import { pullsPaused } from "./pull-errors";
import { PatternRepurposeButton } from "./pattern-repurpose";
import { IntegrationPrompt } from "@/components/integrations/integration-prompt";
import { AnnouncementBar, type Announcement } from "@/components/app/announcement";
import { getLatestChangelogEntry } from "@/lib/changelog";
import { HomeView, PatternActionFallback } from "./home-view";

export const metadata: Metadata = {
  title: "Outlier — Creos Labs",
  robots: { index: false, follow: false },
};

// Picked from real usage, most-relevant-first: never a fabricated "try this" for a feature the data shows they wouldn't need. Only ever
// returns one at a time so the home page doesn't accumulate nags.
function nextStepTip({ hasAnalyzedAny, hasRepurposed, favouritesCount, hasCollections }: { hasAnalyzedAny: boolean; hasRepurposed: boolean; favouritesCount: number; hasCollections: boolean }): Announcement | null {
  if (!hasAnalyzedAny) return null; // still onboarding: the checklist already covers this
  if (!hasRepurposed) {
    return { id: "tip-try-repurpose", label: "Tip", text: "You've analysed a post. Turn its hook into an original script for your own content.", href: "/outlier/feed", cta: "Find a post to repurpose" };
  }
  if (favouritesCount >= 3 && !hasCollections) {
    return { id: "tip-try-collections", label: "Tip", text: `You have ${favouritesCount} favourites saved. Group them into a named collection to find them faster later.`, href: "/outlier/favourites", cta: "Create a collection" };
  }
  return null;
}

export default async function OutlierHomePage() {
  // The pattern's posts (which depend on hookPatterns) stream in separately: see PatternRepurposeButton below.
  const [user, creators, topPosts, { jobs, finished }, recentRepurposes, favouritePosts, collections, hookPatterns, summary] = await Promise.all([
    getUser(),
    getCreators(),
    getTopPosts(5),
    getJobs(),
    getRecentRepurposes(),
    getFavouritePosts(),
    getCollections(),
    getHookStylePatterns(),
    getPostSummary(),
  ]);
  const topPattern = hookPatterns.find((p) => p.creatorCount >= 3) ?? null;
  const latest = getLatestChangelogEntry();
  const tip = nextStepTip({ hasAnalyzedAny: summary.anyAnalyzed, hasRepurposed: recentRepurposes.length > 0, favouritesCount: favouritePosts.length, hasCollections: collections.length > 0 });
  const announcements: Announcement[] = [{ id: latest.id, label: "New", text: latest.summary, href: latest.href, cta: latest.cta }, ...(tip ? [tip] : [])];

  return (
    <HomeView
      data={{
        firstName: getDisplayName(user).split(" ")[0] || null,
        creators,
        topPosts,
        summary,
        jobs,
        paused: pullsPaused(jobs, finished[0]?.finishedAtIso ?? null),
        recentRepurposes,
        topPattern,
      }}
      notices={
        <>
          <AnnouncementBar items={announcements} />
          <IntegrationPrompt product="outlier" />
        </>
      }
      patternAction={
        topPattern ? (
          <Suspense fallback={<PatternActionFallback />}>
            <PatternRepurposeButton tag={topPattern.tag} />
          </Suspense>
        ) : null
      }
    />
  );
}
