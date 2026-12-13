import type { Metadata } from "next";
import type { Job } from "@/app/outlier/data";
import { ProgressView } from "@/app/outlier/progress/progress-view";
import { OutlierFrame } from "../../outlier-frame";
import { FIXTURE_CREATORS, FIXTURE_FINISHED, FIXTURE_JOBS } from "../../outlier-fixture";

export const metadata: Metadata = { title: "Outlier Progress fixture", robots: { index: false, follow: false } };

// The fixture data's "now" (outlier-fixture.ts), so relative cutoffs line up with its timestamps.
const NOW = Date.UTC(2026, 11, 13, 9, 0, 0);
const DAY = 86_400_000;
const iso = (daysAgo: number) => new Date(NOW - daysAgo * DAY).toISOString();

// Pulls paused: the monthly fetch limit hit after the last successful pull, nothing running, one pull still queued.
const LIMIT = "Monthly usage hard limit exceeded. Upgrade your plan or wait for the limit to reset on the 1st.";
const PAUSED_JOBS: Job[] = [
  { id: "pj1", handleId: "h1", creatorId: "cr1", handle: "mayacooks", platform: "TT", scope: "New posts", stage: "Failed", pct: 0, eta: "", state: "failed", error: LIMIT, atIso: iso(0.03) },
  { id: "pj2", handleId: "h2", creatorId: "cr1", handle: "maya.okafor", platform: "IG", scope: "New posts", stage: "Failed", pct: 0, eta: "", state: "failed", error: LIMIT, atIso: iso(0.03) },
  { id: "pj3", handleId: "h4", creatorId: "cr3", handle: "priyaexplains", platform: "TT", scope: "Last 30 posts", stage: "Failed", pct: 0, eta: "", state: "failed", error: LIMIT, atIso: iso(0.02) },
  { id: "pj4", handleId: "h3", creatorId: "cr2", handle: "theobuilds", platform: "YT", scope: "New posts", stage: "Pull metadata", pct: 0, eta: "", state: "queued", waitReason: "Waiting for the limit to reset", atIso: iso(0.01) },
];

// Outlier Progress on synthetic data inside the real shell. Default: one running, one queued and one failed pull. `?state=paused` shows a
// limit failure group with pulls paused, `?state=clear` no failures and nothing running, `?state=empty` nothing pulled yet.
// Development only: 404 in production.
export default async function OutlierProgressFixture({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  const { state } = await searchParams;
  const jobs = state === "empty" || state === "clear" ? [] : state === "paused" ? PAUSED_JOBS : FIXTURE_JOBS;
  const finished = state === "empty" ? [] : FIXTURE_FINISHED;
  return (
    <OutlierFrame>
      <ProgressView jobs={jobs} finished={finished} creators={FIXTURE_CREATORS} since={NOW - DAY} />
    </OutlierFrame>
  );
}
