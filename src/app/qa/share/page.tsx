import { cookies } from "next/headers";
import { THEME_COOKIE, savedTheme } from "@/components/app/theme-pref";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Suspense } from "react";
import {
  FigmaReport,
  type ReportTab,
} from "@/app/signal/report/[id]/figma-report";
import type { VideoFinding } from "@/app/signal/data";
import { ToastProvider } from "@/components/ws-toast";
import { ConfirmProvider } from "@/components/ws-confirm";
import { v3VideoFixture, videoFixture } from "../report/fixture";

export const metadata: Metadata = {
  title: "Shared report fixture",
  robots: { index: false, follow: false },
};

const TABS: ReportTab[] = ["overview", "creative", "technical", "platform"];

// The client-facing report on synthetic data: /qa/share?mode=signal|co_branded|white_label&tab=overview|creative|technical|platform,
// with &method=3 for a methodology 3.0.0 analysis.
// No session or database. Development only: 404 in production.
export default async function SharedFixture({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string; tab?: string; method?: string }>;
}) {
  if (process.env.NODE_ENV === "production") notFound();
  const { mode = "signal", tab = "overview", method } = await searchParams;
  const theme = savedTheme((await cookies()).get(THEME_COOKIE)?.value);
  const live = method === "3" ? v3VideoFixture() : videoFixture();
  const brand =
    mode === "white_label"
      ? {
          agencyName: "Brightside Agency",
          logoUrl: null,
          preparedBy: "Brightside Agency",
          footer: "Brightside Agency · Confidential",
          contact: "hello@brightside.agency",
          accent: "#4f8cff",
        }
      : mode === "co_branded"
        ? {
            agencyName: "Northline Studio",
            logoUrl: null,
            preparedBy: "Northline Studio",
            footer: "Powered by Signal",
            contact: "hello@northline.co",
            accent: null,
          }
        : {
            agencyName: "Northline Studio",
            logoUrl: null,
            preparedBy: "Northline Studio",
            footer: "Scored with Signal by Creos Labs",
            contact: null,
            accent: null,
          };
  return (
    // Exactly the providers the public page has (share/signal/[token]/page.tsx), so a component that needs another one fails here too.
    <ToastProvider>
      <ConfirmProvider>
        <Suspense>
          <FigmaReport
            v3={live.v3 ?? null}
            asset={live.asset}
            assessments={live.assessments}
            exec={live.exec}
            recommendations={live.recommendations}
            recStatus={{}}
            frames={live.frames}
            durationSeconds={live.durationSeconds}
            momentum={live.momentum}
            findings={live.findings as VideoFinding[]}
            percentile={null}
            testIdeas={live.testIdeas}
            placementInfo={live.placementInfo}
            clientName="Solace Skincare"
            shared={{
              ...brand,
              theme,
              initialTab: TABS.includes(tab as ReportTab)
                ? (tab as ReportTab)
                : "overview",
            }}
          />
        </Suspense>
      </ConfirmProvider>
    </ToastProvider>
  );
}
