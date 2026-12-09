import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Suspense } from "react";
import { VideoReport } from "@/app/signal/report/[id]/video-report";
import type { VideoFinding } from "@/app/signal/data";
import { WsUIProvider } from "@/components/ws-ui-provider";
import { videoFixture } from "./fixture";

export const metadata: Metadata = { title: "Report fixture", robots: { index: false, follow: false } };

// The video report on synthetic data, with no session or database. Development only: 404 in production.
export function ReportFixtureBody() {
  const live = videoFixture();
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
          canShare={false}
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

export default function ReportFixture() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <div className="ws" style={{ minHeight: "100vh" }}>
      <WsUIProvider>
        <ReportFixtureBody />
      </WsUIProvider>
    </div>
  );
}
