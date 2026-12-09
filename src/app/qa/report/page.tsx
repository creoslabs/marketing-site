import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Suspense } from "react";
import { VideoReport } from "@/app/signal/report/[id]/video-report";
import type { VideoFinding } from "@/app/signal/data";
import { WsUIProvider } from "@/components/ws-ui-provider";
import { videoFixture } from "./fixture";

export const metadata: Metadata = { title: "Report fixture", robots: { index: false, follow: false } };

// The video report on synthetic data, with no session or database. Development only: 404 in production.
// `versions` (2 or 3) gives the creative earlier versions, so the revision line and history can be looked at. Dev only, like the rest of this page.
export function fixtureVersions(raw: string | string[] | undefined) {
  const n = Number(Array.isArray(raw) ? raw[0] : raw);
  return n === 2 || n === 3 ? n : 1;
}

export function ReportFixtureBody({ versions = 1 }: { versions?: number }) {
  const live = videoFixture();
  const current = live.versionTrail[0];
  const earlier = [
    { id: "fixture-v1", filename: "Fixture testimonial v1.mp4", score: 71, postedAt: "Dec 1", current: false },
    { id: "fixture-v2", filename: "Fixture testimonial v2.mp4", score: 78, postedAt: "Dec 4", current: false },
  ].slice(0, versions - 1);
  live.versionTrail = [...earlier, current];
  return (
      <Suspense>
        <VideoReport
          asset={live.asset}
          criteria={live.criteria}
          platformScores={live.platformScores}
          findings={live.findings as VideoFinding[]}
          topFix={live.topFix}
          median={null}
          percentile={null}
          frames={live.frames}
          durationSeconds={live.durationSeconds}
          previousVersion={live.previousVersion}
          nextVersion={live.nextVersion}
          versionTrail={live.versionTrail}
          clientName="Fixture workspace"
          canShare={true}
          share={null}
          beats={live.beats}
          momentum={live.momentum}
          fixPlan={live.fixPlan}
          creativeContext={live.creativeContext}
          silentFile={live.silentFile}
          contextCorrection={live.contextCorrection}
          testIdeas={live.testIdeas}
          assessments={live.assessments}
          exec={live.exec}
          safeZoneFrames={live.safeZoneFrames}
          pdf={{ allowed: ["signal"], defaultMode: "signal", plan: "Fixture", technical: true, upgradeTo: null }}
          access={live.access}
          recStatus={live.recStatus}
          recommendations={live.recommendations}
          canEdit={false}
          review={null}
          brand={null}
          canReview={false}
          canApprove={false}
        />
      </Suspense>
  );
}

export default async function ReportFixture({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { versions } = await searchParams;
  return (
    <div className="ws ws-signal" style={{ minHeight: "100vh" }}>
      <WsUIProvider>
        <ReportFixtureBody versions={fixtureVersions(versions)} />
      </WsUIProvider>
    </div>
  );
}
