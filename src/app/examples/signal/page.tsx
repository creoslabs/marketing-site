import type { Metadata } from "next";
import { cookies } from "next/headers";
import { FigmaReport } from "@/app/signal/report/[id]/figma-report";
import { videoFixture } from "@/app/qa/report/fixture";
import { WsUIProvider } from "@/components/ws-ui-provider";
import { THEME_COOKIE, savedTheme } from "@/components/app/theme-pref";
import { FollowSystemTheme } from "@/components/app/follow-system-theme";
import { pageMeta } from "@/lib/site-meta";
import strip from "./example-strip.module.css";

// A public example of a Signal report, for anyone to open without an account. The creative, the name and the numbers are made up: the
// report is built by the same assessment, summary and recommendation code the product uses, from a synthetic 60-second testimonial,
// and says so at the top. It is read-only (the client-facing report view), so there is nothing to sign in to and nothing to change.
// No customer, no real score, no real analysis is shown here.
export const metadata: Metadata = pageMeta({
  title: "Example Signal report — Creos Labs",
  description: "Open a sample Signal report: a readiness score, what to fix first, the checks behind it and the placement requirements. Illustrative data, no sign-in.",
  path: "/examples/signal",
});

export default async function ExampleSignalReport() {
  const live = videoFixture({ example: true });
  // The visitor's saved theme, or (if they never chose one) their system's, as on the shared client report.
  const theme = savedTheme((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <>
      <div className={`ws ws-signal ${strip.strip}`} data-theme={theme} suppressHydrationWarning>
        {!theme && <FollowSystemTheme />}
        <div className={strip.what}>
          <span className={strip.tag}>Example report</span>
          <p className={strip.note}>Illustrative data: a made-up creative scored by Signal&rsquo;s own checks. Not a real customer or a real result.</p>
        </div>
        <div className={strip.actions}>
          <a className={strip.link} href="/products/signal">About Signal</a>
          <a className={`${strip.link} ${strip.primary}`} href="/products/signal#access">Request early access</a>
        </div>
      </div>
      <WsUIProvider>
        <FigmaReport
          asset={{ ...live.asset, displayName: "Example testimonial", clientId: null, campaign: null }}
          assessments={live.assessments}
          exec={live.exec}
          recommendations={live.recommendations}
          recStatus={{}}
          frames={live.frames}
          durationSeconds={live.durationSeconds}
          momentum={live.momentum}
          findings={live.findings as import("@/app/signal/data").VideoFinding[]}
          percentile={null}
          testIdeas={live.testIdeas}
          clientName="Example brand"
          shared={{
            agencyName: "Creos Labs",
            logoUrl: null,
            preparedBy: "Signal, from Creos Labs",
            footer: "An example on illustrative data. Beat-by-beat analysis and detailed revision briefs, shown here, are part of the Agency plans.",
            contact: "hello@creos-labs.com",
            accent: null,
            initialTab: "overview",
            theme,
          }}
        />
      </WsUIProvider>
    </>
  );
}
