import type { Completeness } from "@/lib/signal/completeness";
import { benchmarkOf } from "@/lib/signal/report-facts";
import { cookies } from "next/headers";
import { THEME_COOKIE, parseTheme } from "@/components/app/theme-pref";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Suspense } from "react";
import { FigmaReport } from "@/app/signal/report/[id]/figma-report";
import type { StaticFinding, VideoFinding } from "@/app/signal/data";
import { WsUIProvider } from "@/components/ws-ui-provider";
import { SignalFrame } from "../signal-frame";
import { carouselFixture, creativeSvg, v3VideoFixture, videoFixture } from "./fixture";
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

// `?ratio=1x1|4x5|9x16|16x9` re-shapes the fixture asset so the hero preview can be seen at each ratio (the file draws one frame per format).
// With `?format=static`, `?frames=none` (a video with no stored frames: the preview image) or `?frames=ratio` (sampled frames), the picture
// itself is drawn at that size with its edges marked (creativeSvg), so a crop or a stretch shows (SIG-021).
const RATIOS: Record<string, [number, number]> = { "1x1": [1080, 1080], "4x5": [1080, 1350], "9x16": [1080, 1920], "16x9": [1920, 1080] };

// `?placements=shorts` assesses the 16:9 testimonial for Shorts as well (a placement it may need adapting for); `?placements=reels`
// assesses it for Meta Reels and Meta Stories, whose side margins (2.4.0) the placement preview shades.
// `?method=3` shows a methodology 3.0.0 analysis (synthetic evidence through the real 3.0.0 scorer); with `&placements=feed` it adds Meta Feed,
// which the 9:16 fixture fails technically, so the technical gate can be seen.
// `?completeness=incomplete|limited` shows the same analysis as one that could not be scored, or one scored with limitations
// (lib/signal/completeness.ts), so those states can be seen without a database.
const INCOMPLETE: Completeness = { state: "incomplete", scored: false, coverage: 0.14, strategyCoverage: 0, platformCoverage: 0.6, strategy: { assessed: 0, applicable: 7 }, reasons: [{ code: "no_strategy", text: "None of the creative-strategy categories could be assessed." }, { code: "low_coverage", text: "Only 14% of the readiness weight that applies could be assessed." }], missing: ["Hook effectiveness", "Message clarity", "Value proposition", "Product and brand presence"], recoverable: true, version: "1" };
const LIMITED: Completeness = { state: "limited", scored: true, coverage: 0.7, strategyCoverage: 0.6, platformCoverage: 0.8, strategy: { assessed: 5, applicable: 7 }, reasons: [{ code: "limited_coverage", text: "70% of the readiness weight that applies could be assessed." }], missing: ["Audience relevance"], recoverable: false, version: "1" };
export function ReportFixtureBody({ versions = 1, ratio, complete = false, carousel = false, still = false, frames: frameMode, sizeUnknown = false, placements, method, labels, completeness }: { versions?: number; ratio?: string; complete?: boolean; carousel?: boolean; still?: boolean; frames?: string; sizeUnknown?: boolean; placements?: string; method?: string; labels?: string; completeness?: string }) {
  void versions;
  const live = method === "3" ? v3VideoFixture(placements === "feed" ? { placements: ["Facebook & Instagram Reels", "TikTok", "Facebook & Instagram Feed"] } : {}) : carousel ? carouselFixture() : videoFixture(placements === "shorts" ? { placements: ["YouTube In-Stream", "YouTube In-Feed", "YouTube Shorts"] } : placements === "reels" || placements === "shared" ? { placements: ["Facebook & Instagram Reels", "Facebook & Instagram Stories"] } : {});
  // `?placements=shared`: the audited state (SIG-007) of placements that need review, where every edit is shared by both placements and
  // none is specific to one: the Platform tab's list is empty and must say where the edits are.
  const recommendations = placements === "shared" ? live.recommendations.filter((r) => r.kind !== "technical").map((r) => ({ ...r, tier: r.tier === 3 ? 2 : r.tier, placements: [] })) : live.recommendations;
  const size = ratio ? RATIOS[ratio] : undefined;
  const drawn = still || frameMode === "none" || frameMode === "ratio";
  const [w, h] = size ?? [live.asset.width ?? 1920, live.asset.height ?? 1080];
  const picture = drawn ? creativeSvg(w, h) : null;
  // A still: no timeline, its picture is the asset itself, and the first change carries a recorded region near the foot, where a crop would cut it.
  const shaped = still ? { ...live.asset, format: "static" as const, duration: undefined, durationSeconds: null, width: w, height: h } : size ? { ...live.asset, width: size[0], height: size[1] } : live.asset;
  // `?size=unknown`: an older analysis with no stored size, so the preview has to take the picture's own shape once it loads.
  const asset = sizeUnknown ? { ...shaped, width: null, height: null } : shaped;
  const stillRecs = still ? recommendations.map((r, i) => (i === 0 ? { ...r, timestamps: [], primaryTimestamps: [], region: { top: 74, left: 8, width: 84, height: 18, label: "Closing offer" } } : { ...r, timestamps: [], primaryTimestamps: [] })) : recommendations;
  const fixtureFrames = carousel || still || frameMode === "none" ? undefined : frameMode === "ratio" ? (live.frames ?? []).map((f) => ({ t: f.t, url: creativeSvg(w, h, `Frame ${f.t}s`) })) : live.frames;
  return (
    <Suspense>
      <FigmaReport
        v3={live.v3 ?? null}
        completeness={completeness === "incomplete" ? INCOMPLETE : completeness === "limited" ? LIMITED : null}
        asset={asset}
        assessments={live.assessments}
        exec={live.exec}
        recommendations={stillRecs}
        recStatus={live.recStatus}
        frames={fixtureFrames}
        assetUrl={picture}
        durationSeconds={carousel || still ? null : live.durationSeconds}
        momentum={carousel || still ? undefined : live.momentum}
        findings={carousel || still ? undefined : (live.findings as VideoFinding[])}
        slides={carousel ? live.slides : undefined}
        slideFindings={carousel ? (live.findings as StaticFinding[]) : undefined}
        benchmark={benchmarkOf(82, [91, 88, 82, 77, 70, 64], "video")}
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
  const { versions, ratio, status, format, frames, size, placements, method, labels, completeness, shell } = await searchParams;
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  const body = <ReportFixtureBody versions={fixtureVersions(versions)} ratio={typeof ratio === "string" ? ratio : undefined} complete={status === "complete"} carousel={format === "carousel"} still={format === "static"} frames={typeof frames === "string" ? frames : undefined} sizeUnknown={size === "unknown"} placements={typeof placements === "string" ? placements : undefined} method={typeof method === "string" ? method : undefined} labels={typeof labels === "string" ? labels : undefined} completeness={typeof completeness === "string" ? completeness : undefined} />;
  // `?shell=1`: inside the real sidebar and header, so the report has the width it has in the app (the overview card is 273px wide at a
  // 912px window, not the 500px it has without the sidebar).
  if (shell === "1") return <SignalFrame>{body}</SignalFrame>;
  return (
    <div className="ws ws-signal" data-theme={theme} style={{ minHeight: "100vh" }}>
      <WsUIProvider>
        <ReportFixtureBody versions={fixtureVersions(versions)} ratio={typeof ratio === "string" ? ratio : undefined} complete={status === "complete"} carousel={format === "carousel"} still={format === "static"} frames={typeof frames === "string" ? frames : undefined} sizeUnknown={size === "unknown"} placements={typeof placements === "string" ? placements : undefined} method={typeof method === "string" ? method : undefined} labels={typeof labels === "string" ? labels : undefined} completeness={typeof completeness === "string" ? completeness : undefined} />
      </WsUIProvider>
    </div>
  );
}
