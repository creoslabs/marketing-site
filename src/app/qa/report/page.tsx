import { cookies } from "next/headers";
import { THEME_COOKIE, parseTheme } from "@/components/app/theme-pref";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Suspense } from "react";
import { FigmaReport } from "@/app/signal/report/[id]/figma-report";
import type { StaticFinding, VideoFinding } from "@/app/signal/data";
import { WsUIProvider } from "@/components/ws-ui-provider";
import { carouselFixture, v3VideoFixture, videoFixture } from "./fixture";
import type { CreativeLabels } from "@/lib/signal/label-edits";

// `?labels=none` shows the card for a creative not classified yet; `?labels=off` leaves the card out (as on the shared page). Otherwise the
// creative carries four inferred labels, one the team changed and one the team marked not known. Synthetic values from the taxonomy,
// for looking at the card and its edit dialog only (saving needs a session, so it fails here).
const FIXTURE_LABELS: CreativeLabels = {
  resolved: {
    visualFormat: { value: "testimonial", source: "inferred", confidence: "high", evidence: "A customer speaks to camera" },
    messagingAngle: { value: "social_proof", source: "user", inferredValue: "product_benefits" },
    hookTactic: { value: "question", source: "inferred", confidence: "medium" },
    toneOfVoice: { value: "friendly", source: "inferred", confidence: "medium" },
    ctaType: { value: "shop", source: "inferred", confidence: "high" },
  },
  inferred: { visualFormat: "testimonial", messagingAngle: "product_benefits", hookTactic: "question", toneOfVoice: "friendly", ctaType: "shop", seasonality: "evergreen" },
  overrides: { messagingAngle: "social_proof", seasonality: null },
};
function fixtureLabels(raw: string | undefined): CreativeLabels | null {
  return raw === "off" ? null : raw === "none" ? { resolved: {}, inferred: {}, overrides: {} } : FIXTURE_LABELS;
}

export const metadata: Metadata = { title: "Report fixture", robots: { index: false, follow: false } };

// The video report on synthetic data, with no session or database. Development only: 404 in production.
// `versions` (2 or 3) gives the creative earlier versions, so the revision line and history can be looked at. Dev only, like the rest of this page.
export function fixtureVersions(raw: string | string[] | undefined) {
  const n = Number(Array.isArray(raw) ? raw[0] : raw);
  return n === 2 || n === 3 ? n : 1;
}

// `?ratio=1x1|4x5|9x16` re-shapes the fixture asset so the hero preview can be seen at each ratio (the file draws one frame per format).
const RATIOS: Record<string, [number, number]> = { "1x1": [1080, 1080], "4x5": [1080, 1350], "9x16": [1080, 1920] };

// `?placements=shorts` assesses the 16:9 testimonial for Shorts as well (a placement it may need adapting for); `?placements=reels`
// assesses it for Meta Reels and Meta Stories, whose side margins (2.4.0) the placement preview shades.
// `?method=3` shows a methodology 3.0.0 analysis (synthetic evidence through the real 3.0.0 scorer); with `&placements=feed` it adds Meta Feed,
// which the 9:16 fixture fails technically, so the technical gate can be seen.
export function ReportFixtureBody({ versions = 1, ratio, complete = false, carousel = false, placements, method, labels }: { versions?: number; ratio?: string; complete?: boolean; carousel?: boolean; placements?: string; method?: string; labels?: string }) {
  void versions;
  const live = method === "3" ? v3VideoFixture(placements === "feed" ? { placements: ["Facebook & Instagram Reels", "TikTok", "Facebook & Instagram Feed"] } : {}) : carousel ? carouselFixture() : videoFixture(placements === "shorts" ? { placements: ["YouTube In-Stream", "YouTube In-Feed", "YouTube Shorts"] } : placements === "reels" ? { placements: ["Facebook & Instagram Reels", "Facebook & Instagram Stories"] } : {});
  const size = ratio ? RATIOS[ratio] : undefined;
  const asset = size ? { ...live.asset, width: size[0], height: size[1] } : live.asset;
  return (
    <Suspense>
      <FigmaReport
        v3={live.v3 ?? null}
        asset={asset}
        assessments={live.assessments}
        exec={live.exec}
        recommendations={live.recommendations}
        recStatus={live.recStatus}
        frames={carousel ? undefined : live.frames}
        durationSeconds={carousel ? null : live.durationSeconds}
        momentum={carousel ? undefined : live.momentum}
        findings={carousel ? undefined : (live.findings as VideoFinding[])}
        slides={carousel ? live.slides : undefined}
        slideFindings={carousel ? (live.findings as StaticFinding[]) : undefined}
        percentile={82}
        testIdeas={live.testIdeas}
        pdf={{ allowed: ["signal"], defaultMode: "signal", plan: "Fixture", technical: true, upgradeTo: null }}
        canShare
        share={null}
        canEdit
        analysisStatus={complete ? "analysis_complete" : "in_progress"}
        clientName="Northline Studio"
        placementInfo={live.placementInfo}
        labels={fixtureLabels(labels)}
      />
    </Suspense>
  );
}

export default async function ReportFixture({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { versions, ratio, status, format, placements, method, labels } = await searchParams;
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <div className="ws ws-signal" data-theme={theme} style={{ minHeight: "100vh" }}>
      <WsUIProvider>
        <ReportFixtureBody versions={fixtureVersions(versions)} ratio={typeof ratio === "string" ? ratio : undefined} complete={status === "complete"} carousel={format === "carousel"} placements={typeof placements === "string" ? placements : undefined} method={typeof method === "string" ? method : undefined} labels={typeof labels === "string" ? labels : undefined} />
      </WsUIProvider>
    </div>
  );
}
