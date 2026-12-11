import { cookies } from "next/headers";
import { THEME_COOKIE, parseTheme } from "@/components/app/theme-pref";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Suspense } from "react";
import { FigmaReport } from "@/app/signal/report/[id]/figma-report";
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
  void versions;
  const live = videoFixture();
  return (
    <Suspense>
      <FigmaReport
        asset={live.asset}
        assessments={live.assessments}
        exec={live.exec}
        recommendations={live.recommendations}
        recStatus={live.recStatus}
        frames={live.frames}
        durationSeconds={live.durationSeconds}
        momentum={live.momentum}
        findings={live.findings as VideoFinding[]}
        percentile={82}
        testIdeas={live.testIdeas}
        pdf={{ allowed: ["signal"], defaultMode: "signal", plan: "Fixture", technical: true, upgradeTo: null }}
        canShare
        share={null}
        canEdit
        clientName="Northline Studio"
      />
    </Suspense>
  );
}

export default async function ReportFixture({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { versions } = await searchParams;
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <div className="ws ws-signal" data-theme={theme} style={{ minHeight: "100vh" }}>
      <WsUIProvider>
        <ReportFixtureBody versions={fixtureVersions(versions)} />
      </WsUIProvider>
    </div>
  );
}
