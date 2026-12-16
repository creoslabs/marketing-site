import { assess, buildExecSummary, overallReadinessOf, METHODOLOGY_VERSION } from "@/app/signal/methodology";
import type { Asset, Beat, Criterion, MomentumPoint, Platform, VideoFinding, FixPlan } from "@/app/signal/data";
import { placementRecord } from "@/app/signal/placements";
import { withRecommendations, type AssetDetail } from "@/app/signal/live-data";
import { FULL_ACCESS, gateAssetDetail } from "@/lib/signal/entitlements";
import { assessCarousel, carouselMeasuredCriteria } from "@/lib/signal/carousel-assess";
import { carouselSafeZone, slideCriteria } from "@/lib/signal/carousel-pipeline";
import type { CarouselSlideView, StaticFinding } from "@/app/signal/data";
import { assembleV3 } from "@/lib/signal/v3/assemble";
import { fixtureEvidence, fixtureJudgements } from "@/lib/signal/v3/fixtures";
import { v3Assessments, v3Exec } from "@/lib/signal/v3/view";

// Synthetic data for looking at the report screens without a session or a database. Nothing here is a real analysis, a real customer or a real score:
// it is a made-up 60-second video run through the REAL assessment, summary and recommendation code, so the screens show how that code lays out.
// Development only (the routes that use it return 404 in production).

const frameSvg = (t: number, label = "Fixture") => {
  const hue = (t * 23) % 360;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue},38%,34%)"/><stop offset="1" stop-color="hsl(${(hue + 40) % 360},32%,16%)"/></linearGradient></defs><rect width="640" height="360" fill="url(#g)"/><circle cx="${180 + t * 4}" cy="170" r="62" fill="rgba(255,255,255,0.18)"/><rect x="330" y="${120 + (t % 3) * 10}" width="210" height="14" rx="7" fill="rgba(255,255,255,0.5)"/><rect x="330" y="${150 + (t % 3) * 10}" width="150" height="14" rx="7" fill="rgba(255,255,255,0.3)"/><text x="24" y="340" font-family="Helvetica" font-size="18" fill="rgba(255,255,255,0.7)">${label} frame ${t}s</text></svg>`;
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

const DURATION = 60;
const times = [0, 6, 12, 18, 24, 30, 36, 42, 48, 54];
export const fixtureFrames = times.map((t) => ({ t, url: frameSvg(t) }));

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

// `example` makes the same synthetic report read as a public example (names and picture captions say "Example", not "Fixture"). The
// public page /examples/signal uses it: synthetic data run through the real assessment, never a real customer or a real score.
// The public example is a creative with real work left to do (a score under 85, so it is never headlined "Ready for review"): the page shows what
// Signal says to fix, which is the point of it.
const exampleCriteria: Criterion[] = fixtureCriteria.map((c) =>
  c.name === "Hook window face detected" ? { ...c, verdict: "partial", evidence: "A face appears, but only after the first second." }
  : c.name === "Safe-zone overlap across full runtime" ? { ...c, verdict: "partial", evidence: "The closing text sits close to the lower edge the placement's controls cover." }
  : c.name === "Sound-off redundancy" ? { ...c, verdict: "partial", evidence: "Most of the message reads with the sound off; the offer is only spoken." }
  : c,
);

// `placements` overrides the placements the made-up 16:9 testimonial was chosen for (the default is the two it suits: In-Stream and
// In-Feed). `?placements=shorts` on /qa/report adds Shorts, which a 16:9 creative may need adapting for, to show the difference.
export function videoFixture(opts: { example?: boolean; placements?: Platform[] } = {}): AssetDetail {
  const criteria = opts.example ? exampleCriteria : fixtureCriteria;
  const platforms: Platform[] = opts.placements ?? ["YouTube In-Stream", "YouTube In-Feed"];
  const assessments = platforms.map((platform) =>
    assess({ platform, format: "video", objective: "general", criteria, width: 1920, height: 1080, durationSeconds: DURATION, audio: "detected", methodologyVersion: METHODOLOGY_VERSION })
  );
  const primary = assessments[0];
  // The headline as the pipeline stores it from 2.3.0: the average of the chosen placements.
  const overall = overallReadinessOf(assessments.map((a) => ({ readiness: a.readiness, strategicScore: a.strategicScore, technicalScore: a.technicalPassRate })), METHODOLOGY_VERSION);
  const label = opts.example ? "Example" : "Fixture";
  const frames = opts.example ? times.map((t) => ({ t, url: frameSvg(t, label) })) : fixtureFrames;
  const asset: Asset = {
    id: opts.example ? "example-video" : "fixture-video",
    filename: opts.example ? "Example testimonial 16x9.mp4" : "Fixture testimonial 16x9.mp4",
    format: "video",
    platforms: [...platforms],
    score: overall.readiness,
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
    strategicScore: overall.strategicScore,
    technicalScore: overall.technicalScore,
  };
  const exec = buildExecSummary({ assessment: primary, score: overall.readiness, topFixTitle: "Hold the closing offer on screen" });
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
    safeZoneFrames: times.map((t) => ({ t, topClearancePct: 14, bottomClearancePct: 28, leftClearancePct: 8, rightClearancePct: 9 })),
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
    placementInfo: { record: placementRecord(platforms, { format: "video", width: 1920, height: 1080, durationSeconds: DURATION }), overallBasis: overall.basis },
  };
  return gateAssetDetail(withRecommendations(raw as unknown as Parameters<typeof withRecommendations>[0]), FULL_ACCESS);
}

// A made-up creative at a given size, for checking that a preview shows all of it (SIG-021): a hairline at each edge, "TOP" and "BOTTOM"
// inside the edges and a circle in the middle, so a crop loses the edge words and a stretch turns the circle into an oval. Fixture art only.
export function creativeSvg(width: number, height: number, label = "Fixture creative"): string {
  const m = Math.round(Math.min(width, height) * 0.05);
  const r = Math.round(Math.min(width, height) * 0.22);
  const f = Math.round(Math.min(width, height) * 0.07);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(205,40%,38%)"/><stop offset="1" stop-color="hsl(250,32%,18%)"/></linearGradient></defs><rect width="${width}" height="${height}" fill="url(#g)"/><rect x="6" y="6" width="${width - 12}" height="${height - 12}" fill="none" stroke="#f2dd55" stroke-width="12"/><text x="50%" y="${m + f}" text-anchor="middle" font-family="Helvetica" font-size="${f}" font-weight="700" fill="#fff">TOP</text><text x="50%" y="${height - m}" text-anchor="middle" font-family="Helvetica" font-size="${f}" font-weight="700" fill="#fff">BOTTOM</text><circle cx="${width / 2}" cy="${height / 2}" r="${r}" fill="none" stroke="#fff" stroke-width="${Math.max(6, Math.round(r / 12))}"/><text x="50%" y="${height / 2 + f / 3}" text-anchor="middle" font-family="Helvetica" font-size="${Math.round(f * 0.6)}" fill="rgba(255,255,255,0.8)">${label} ${width}×${height}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

// ----- A made-up three-slide carousel, run through the real carousel assessment (dev only, like the video above). -----
const slideSvg = (n: number, line: string) => {
  const hue = 28 + n * 22;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1080" viewBox="0 0 1080 1080"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue},34%,42%)"/><stop offset="1" stop-color="hsl(${hue + 24},30%,18%)"/></linearGradient></defs><rect width="1080" height="1080" fill="url(#g)"/><rect x="420" y="520" width="240" height="380" rx="40" fill="rgba(255,255,255,0.22)"/><text x="80" y="220" font-family="Helvetica" font-size="96" font-weight="700" fill="#fff">${line}</text><text x="80" y="1020" font-family="Helvetica" font-size="32" fill="rgba(255,255,255,0.7)">Fixture slide ${n}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
};

export function carouselFixture(): AssetDetail {
  const platform = "Facebook & Instagram Feed" as const;
  const sizes = [1, 2, 3].map(() => ({ width: 1080, height: 1080 }));
  const judged = [
    { slide: 1, message: { verdict: "pass" as const, evidence: "The opening line states one clear benefit." }, legibility: { verdict: "pass" as const, evidence: "Large, high-contrast headline." }, product: { verdict: "partial" as const, evidence: "The product is small and low in the frame." }, topClearancePct: 14, bottomClearancePct: 40 },
    { slide: 2, message: { verdict: "partial" as const, evidence: "Two benefits compete; the second is not the reason to continue." }, legibility: { verdict: "fail" as const, evidence: "The label on the bottle is too small to read at feed size." }, product: { verdict: "pass" as const, evidence: "The bottle is centred and fills the frame." }, topClearancePct: 9, bottomClearancePct: 4 },
    { slide: 3, message: { verdict: "pass" as const, evidence: "The final slide names a single action." }, legibility: { verdict: "partial" as const, evidence: "The call to action has weak contrast against the image." }, product: { verdict: "pass" as const, evidence: "The product is clear and uncluttered." }, topClearancePct: 18, bottomClearancePct: 22 },
  ];
  const sequence: Criterion[] = [
    { name: "Opening slide", tier: 2, verdict: "pass", evidence: "The first slide works on its own: one benefit, one product." },
    { name: "Sequence flow", tier: 2, verdict: "partial", evidence: "Slide 2 repeats the opening before the sequence moves on." },
    { name: "Closing action", tier: 2, verdict: "partial", evidence: "The last slide asks for one action, but it is hard to see." },
    { name: "Visual consistency", tier: 2, verdict: "pass", evidence: "Type, colour and framing carry across all three slides." },
  ];
  const criteria: Criterion[] = [...sequence, ...slideCriteria(judged), carouselSafeZone(judged, platform), ...carouselMeasuredCriteria(platform, sizes)];
  const a = assessCarousel({ platform, objective: "general", criteria, slides: sizes, methodologyVersion: METHODOLOGY_VERSION });
  const slides: CarouselSlideView[] = judged.map((j, i) => ({
    position: i + 1,
    filename: `fixture-slide-${i + 1}.png`,
    url: slideSvg(i + 1, ["One drop.", "Daily glow.", "Start today."][i]),
    width: 1080,
    height: 1080,
    checks: [
      { name: "Message", verdict: j.message.verdict, evidence: j.message.evidence },
      { name: "Text legibility", verdict: j.legibility.verdict, evidence: j.legibility.evidence },
      { name: "Product framing", verdict: j.product.verdict, evidence: j.product.evidence },
    ],
    topClearancePct: j.topClearancePct,
    bottomClearancePct: j.bottomClearancePct,
  }));
  const findings: StaticFinding[] = [
    { id: "c1", marker: "B", criterion: "On-screen text legibility", tier: 1, body: "The label on the bottle is too small to read at feed size.", region: { top: 52, left: 38, width: 24, height: 30 }, slide: 2 },
    { id: "c2", marker: "A", criterion: "Closing action", tier: 2, body: "The call to action has weak contrast against the image.", region: { top: 70, left: 10, width: 60, height: 14 }, slide: 3 },
    { id: "c3", marker: "A", criterion: "Sequence flow", tier: 2, body: "Slide 2 repeats the opening before the sequence moves on.", region: { top: 8, left: 8, width: 70, height: 20 }, slide: 2 },
  ];
  const asset: Asset = {
    id: "fixture-carousel",
    filename: "Fixture carousel 3 slides",
    format: "carousel",
    slideCount: 3,
    platforms: [platform],
    score: a.readiness,
    failedChecks: criteria.filter((c) => c.verdict === "fail").length,
    postedAt: "Dec 13",
    createdAtIso: "2026-12-13T00:00:00.000Z",
    clientId: null,
    campaign: null,
    width: 1080,
    height: 1080,
    objective: "general",
    methodologyVersion: METHODOLOGY_VERSION,
    criteria,
    strategicScore: a.strategicScore,
    technicalScore: a.technicalPassRate,
  };
  const exec = buildExecSummary({ assessment: a, topFixTitle: "Make the bottle label readable" });
  const raw = {
    asset,
    criteria,
    platformScores: [],
    findings,
    topFix: { title: "Make the bottle label readable", clears: 1, criteria: ["On-screen text legibility"], body: "Give the label room and enlarge it on slide 2.", priority: "high" as const },
    assessments: [a],
    exec,
    methodologyVersion: METHODOLOGY_VERSION,
    recStatus: {},
    safeZoneFrames: [],
    assetUrl: slides[0].url,
    slides,
    previousVersion: null,
    nextVersion: null,
    versionTrail: [],
    beats: [],
    momentum: [],
    fixPlan: { changes: [], hookLines: [], ctaLines: [] },
    creativeContext: null,
    contextCorrection: null,
    silentFile: false,
    durationSeconds: undefined,
  };
  return gateAssetDetail(withRecommendations(raw as unknown as Parameters<typeof withRecommendations>[0]), FULL_ACCESS);
}

// ----- Methodology 3.0.0 on synthetic evidence (dev only). No model produced it; it exercises the real 3.0.0 scorer, findings and the
// projection every surface reads (v3/view.ts). `placements` defaults to Meta Reels and TikTok; a Feed placement shows a technical gate. -----
// `adjust` changes the stored detail before the brief is built, so a test can reproduce a stored defect (a quotation recorded cut short)
// through the same path a live report takes.
export function v3VideoFixture(opts: { placements?: Platform[]; visualsRead?: boolean; adjust?: (raw: Record<string, unknown>) => void } = {}): AssetDetail {
  const placements: Platform[] = opts.placements ?? ["Facebook & Instagram Reels", "TikTok"];
  const evidence = fixtureEvidence();
  const judgements = fixtureJudgements(placements);
  const v3 = assembleV3({ evidence, judgements, placements, objective: "sales", brand: null, keys: { evidence: "fixture", assessment: "fixture" } });
  const frames = evidence.frames.map((f) => ({ t: f.t, url: frameSvg(f.t) }));
  const asset: Asset = {
    id: "fixture-video-v3",
    filename: "Fixture protector demo 9x16.mp4",
    format: "video",
    platforms: [...placements],
    score: v3.readiness,
    failedChecks: v3.findings.filter((f) => f.class === "mandatory").length,
    postedAt: "Dec 14",
    createdAtIso: "2026-12-14T00:00:00.000Z",
    clientId: null,
    campaign: null,
    duration: "0:24",
    width: evidence.file.width,
    height: evidence.file.height,
    durationSeconds: evidence.file.durationSeconds,
    objective: "sales",
    methodologyVersion: v3.methodologyVersion,
    criteria: [],
    strategicScore: v3.strategyScore,
    technicalScore: null,
  };
  const raw = {
    asset,
    criteria: [],
    platformScores: [],
    findings: [],
    topFix: { title: "", clears: 0, criteria: [], body: "" },
    assessments: v3Assessments(v3, placements),
    exec: v3Exec(v3, v3.readiness),
    methodologyVersion: v3.methodologyVersion,
    recStatus: {},
    safeZoneFrames: [],
    assetUrl: null,
    frames,
    durationSeconds: evidence.file.durationSeconds ?? undefined,
    previousVersion: null,
    nextVersion: null,
    versionTrail: [],
    beats: evidence.beats,
    momentum: evidence.momentum,
    fixPlan: null,
    creativeContext: evidence.context,
    contextCorrection: null,
    silentFile: false,
    placementInfo: { record: placementRecord(placements, { format: "video", width: evidence.file.width, height: evidence.file.height, durationSeconds: evidence.file.durationSeconds }), overallBasis: placements.length > 1 ? ("average" as const) : ("primary" as const) },
    v3: { assessment: v3, transcript: evidence.speech.status === "transcribed" ? evidence.speech.segments : [], speechNote: null, derivedReadiness: null },
    // false: the sampled frames could not be read (the brief then claims nothing visual).
    visualsRead: opts.visualsRead ?? true,
  };
  opts.adjust?.(raw as unknown as Record<string, unknown>);
  return gateAssetDetail(withRecommendations(raw as unknown as Parameters<typeof withRecommendations>[0]), FULL_ACCESS);
}
