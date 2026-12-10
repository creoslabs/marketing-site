import { assess, buildExecSummary, METHODOLOGY_VERSION } from "@/app/signal/methodology";
import type { Asset, Beat, Criterion, MomentumPoint, VideoFinding, FixPlan } from "@/app/signal/data";
import { withRecommendations, type AssetDetail } from "@/app/signal/live-data";
import { FULL_ACCESS, gateAssetDetail } from "@/lib/signal/entitlements";

// Synthetic data for looking at the report screens without a session or a database. Nothing here is a real analysis, a real customer or a real score:
// it is a made-up 60-second video run through the REAL assessment, summary and recommendation code, so the screens show how that code lays out.
// Development only (the routes that use it return 404 in production).

const frameSvg = (t: number) => {
  const hue = (t * 23) % 360;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue},38%,34%)"/><stop offset="1" stop-color="hsl(${(hue + 40) % 360},32%,16%)"/></linearGradient></defs><rect width="640" height="360" fill="url(#g)"/><circle cx="${180 + t * 4}" cy="170" r="62" fill="rgba(255,255,255,0.18)"/><rect x="330" y="${120 + (t % 3) * 10}" width="210" height="14" rx="7" fill="rgba(255,255,255,0.5)"/><rect x="330" y="${150 + (t % 3) * 10}" width="150" height="14" rx="7" fill="rgba(255,255,255,0.3)"/><text x="24" y="340" font-family="Helvetica" font-size="18" fill="rgba(255,255,255,0.7)">Fixture frame ${t}s</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
};

export const fixtureCriteria: Criterion[] = [
  { name: "On-screen text coverage", tier: 1, verdict: "pass", evidence: "Captions carry the spoken message through most of the runtime." },
  { name: "Product first appearance", tier: 2, verdict: "partial", evidence: "The service is first shown on screen at 0:14." },
  { name: "Product visible duration", tier: 2, verdict: "pass", evidence: "The service is on screen for most of the runtime." },
  { name: "Native feel vs polished ad", tier: 2, verdict: "pass", evidence: "Reads as a natural testimonial rather than a produced ad." },
  { name: "Text legibility & hold time", tier: 2, verdict: "fail", evidence: "The closing offer holds for under a second at small size." },
  { name: "Sound-off redundancy", tier: 2, verdict: "pass", evidence: "The message still reads with the sound off." },
  { name: "Cut frequency vs platform pacing", tier: 1, verdict: "partial", evidence: "Cuts are slower than the placement's guidance in the middle section." },
  { name: "Hook window motion detected", tier: 1, verdict: "pass", evidence: "Movement is visible in the first seconds." },
  { name: "Hook window face detected", tier: 1, verdict: "pass", evidence: "A face is visible in the opening." },
  { name: "Hook window text on screen", tier: 1, verdict: "fail", evidence: "No text appears in the opening seconds." },
  { name: "Message clarity in hook window", tier: 1, verdict: "partial", evidence: "The opening line is clear but does not state the offer." },
  { name: "Safe-zone overlap across full runtime", tier: 1, verdict: "pass", evidence: "Key content stays clear of the placement's interface areas." },
];

const criteria = fixtureCriteria;
const DURATION = 60;
const times = [0, 6, 12, 18, 24, 30, 36, 42, 48, 54];
export const fixtureFrames = times.map((t) => ({ t, url: frameSvg(t) }));
const frames = fixtureFrames;

const findings: VideoFinding[] = [
  { id: "f1", t: 0, criterion: "Hook window text on screen", tier: 1, failure: true, body: "No text appears in the first seconds, so the message depends on the audio." },
  { id: "f2", t: 12, criterion: "Product first appearance", tier: 2, failure: true, body: "The service first appears here, later than the hook window." },
  { id: "f3", t: 24, criterion: "Native feel vs polished ad", tier: 2, failure: false, body: "Natural, unpolished delivery that suits the placement." },
  { id: "f4", t: 54, criterion: "Text legibility & hold time", tier: 2, failure: true, body: "The closing offer is on screen for under a second." },
];

const beats: Beat[] = [
  { name: "Hook", start: 0, end: 8, score: 58, summary: "A speaker opens to camera, but nothing on screen states the offer." },
  { name: "Problem", start: 8, end: 22, score: 74, summary: "The problem is described clearly and in a believable voice." },
  { name: "Proof", start: 22, end: 44, score: 81, summary: "A real-sounding account carries the proof." },
  { name: "Offer", start: 44, end: 54, score: 62, summary: "The offer is spoken but only briefly shown." },
  { name: "Call to action", start: 54, end: 60, score: 44, summary: "The closing frame is on screen too briefly to read." },
];

const momentum: MomentumPoint[] = times.map((t, i) => ({ t, momentum: [52, 60, 66, 70, 74, 72, 68, 60, 50, 42][i] }));

const fixPlan: FixPlan = {
  changes: [{ target: "Closing frame", instruction: "Hold the closing offer and call to action on screen for at least three seconds." }],
  hookLines: ["Nursing shifts that fit your life.", "Looking for work that fits around you?"],
  ctaLines: ["Apply today", "See open roles"],
};

export function videoFixture(): AssetDetail {
  const platforms = ["YouTube In-Stream", "YouTube Demand Gen"] as const;
  const assessments = platforms.map((platform) =>
    assess({ platform, format: "video", objective: "general", criteria, width: 1920, height: 1080, durationSeconds: DURATION, audio: "detected", methodologyVersion: METHODOLOGY_VERSION })
  );
  const primary = assessments[0];
  const asset: Asset = {
    id: "fixture-video",
    filename: "Fixture testimonial 16x9.mp4",
    format: "video",
    platforms: [...platforms],
    score: primary.readiness,
    failedChecks: criteria.filter((c) => c.verdict === "fail").length,
    postedAt: "Dec 6",
    createdAtIso: "2026-12-06T00:00:00.000Z",
    clientId: null,
    campaign: null,
    duration: "1:00",
    width: 1920,
    height: 1080,
    durationSeconds: DURATION,
    objective: "general",
    methodologyVersion: METHODOLOGY_VERSION,
    criteria,
    strategicScore: primary.strategicScore,
    technicalScore: primary.technicalPassRate,
  };
  const exec = buildExecSummary({ assessment: primary, topFixTitle: "Hold the closing offer on screen" });
  const raw = {
    asset,
    criteria,
    platformScores: [],
    findings,
    topFix: { title: "Hold the closing offer on screen", clears: 1, criteria: ["Text legibility & hold time"], body: "Keep the closing offer and call to action on screen for at least three seconds.", timestamps: [54], priority: "high" as const },
    assessments,
    exec,
    methodologyVersion: METHODOLOGY_VERSION,
    recStatus: {},
    safeZoneFrames: times.map((t) => ({ t, topClearancePct: 14, bottomClearancePct: 28 })),
    assetUrl: null,
    frames,
    durationSeconds: DURATION,
    previousVersion: null,
    nextVersion: null,
    versionTrail: [{ id: "fixture-video", filename: asset.filename, score: asset.score, postedAt: "Dec 6", current: true }],
    beats,
    momentum,
    fixPlan,
    creativeContext: null,
    contextCorrection: null,
    silentFile: false,
  };
  return gateAssetDetail(withRecommendations(raw as unknown as Parameters<typeof withRecommendations>[0]), FULL_ACCESS);
}
