import { completenessOfV2, type Completeness } from "./completeness";
import { applyCorrection, type Correction } from "./context-correction";
import { planFrameTimes } from "./hook-evidence";
import { analyseShots, CUT_DETECTOR_VALIDATED } from "./shots";
import type { CreativeContext } from "./applicability";
import type { Classification } from "./taxonomy";
import { contextAllowsSpeaker, describesVisibleSpeaker, reconcileAudio, type SpeechEvidence } from "./audio-evidence";
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { probeVideo, extractFrames, probeImage, imageToDataUrl } from "./media";
import {
  durationCriterion,
  audioOnsetCriterion,
  hookMomentFromSample,
  messageClarityCheck,
  type HookCheck,
  detectAudioEvidence,
  cutPaceCheck,
  hookMotionCriterion,
  safeZoneCriterion,
} from "./criteria";
import type { AiContext } from "@/lib/posthog-server";
import { judgeVideoCriteria, judgeStaticCriteria, aggregateSafeZone, AI_VERSION, PROMPT_VERSION, type JudgedCarousel, type JudgedStatic, type JudgedVideo, type TopFixResult } from "./claude";
import { assess, fitCriteria, overallReadinessOf, METHODOLOGY_VERSION, type Assessment, type Objective, type UnverifiedCheck } from "@/app/signal/methodology";
import { fitInPlacement, placementRecord, type PlacementRecord } from "@/app/signal/placements";
import { HOOK_WINDOW_SECONDS } from "@/app/signal/data";
import type { Beat, Criterion, FixPlan, MomentumPoint, Platform, StaticFinding, VideoFinding } from "@/app/signal/data";

export type PlatformResult = {
  platform: Platform;
  score: number;
  // Critical issues: technical requirements that fail plus strategic areas rated Weak.
  failedChecks: number;
  // Their names, so the issues shared by several placements are counted once overall.
  failedNames?: string[];
  criteria: Criterion[];
  // The two parts of the readiness score. Technical is null when no requirement could be verified.
  strategicScore: number;
  technicalScore: number | null;
  // Whether this placement's assessment was supported well enough to be scored (lib/signal/completeness.ts).
  completeness?: Completeness;
};

// Facts about how an analysis was produced, kept with it so a result can be
// explained later and two runs compared like for like.
export type AnalysisMeta = {
  // Whether the analysis could be scored, and why not (lib/signal/completeness.ts). Read by every surface; absent on older analyses,
  // which are judged from their stored assessment instead.
  completeness?: Completeness;
  // True when the analysis is not charged: it could not be scored, which is never the customer's cost (lib/signal/usage.ts).
  creditRefunded?: boolean;
  methodologyVersion: string;
  aiVersion: string;
  // Which version of each stage produced the analysis, recorded when it is saved (run-analysis.ts). Absent before 2026-12-16.
  versions?: { methodology: string; judge: string; evidence?: string; assess?: string; recordedAt: string };
  // True when the AI judgement was reused from an earlier run of the same file.
  cached: boolean;
  sampledFrames?: number;
  // How edit pace was obtained: counted from the file, or unavailable.
  safeZoneFrames?: { t: number; topClearancePct: number; bottomClearancePct: number; leftClearancePct?: number; rightClearancePct?: number }[];
  // What was measured about the sound, so the result can be explained later.
  // Model tokens this run used. Zero when the judgement was reused from the cache.
  tokens?: { input: number; output: number };
  audio?: {
    status: "detected" | "silent" | "too_quiet" | "no_track" | "failed" | "unavailable";
    onsetSeconds?: number;
    peakDb?: number;
    // Why a result was withheld, and any qualification from checking it against other evidence.
    reason?: string;
    notes?: string[];
  };
  // Speech onset is a separate measurement from audio onset. Signal does not transcribe, so it is not measured.
  speech?: { status: "detected" | "not_measured"; onsetSeconds?: number; reason?: string };
  // Opening elements the sampled frames could not place either side of a platform's hook window, by platform.
  unverifiedChecks?: Partial<Record<Platform, UnverifiedCheck[]>>;
  // What the creative was read as (what it promotes, how it is made), so applicability can be re-derived on every read.
  creativeContext?: CreativeContext | null;
  // The creative described with the controlled taxonomy (taxonomy.ts), as inferred. People's corrections are stored separately.
  classification?: Classification | null;
  // The seconds the frames were taken at, so a time the model reports can be read against what it saw.
  frameTimes?: number[];
  cutDetection?: "frames" | "unavailable";
  cutsCounted?: number;
  // Always true until the detector is validated: a count is a minimum, never an exact number.
  cutsAreMinimum?: boolean;
  // When sustained movement first appears (measured between consecutive frames); null when none was found.
  motionOnsetSeconds?: number | null;
  objective: Objective;
  // The placements this analysis was assessed for, with how well the measured file suited each when it was analysed (2.3.0 onward).
  placements?: PlacementRecord;
  // How the overall readiness was made from the placements' (2.3.0 onward): their average, or the one placement's own.
  overall?: { basis: "average" | "primary"; placements: number };
};

export type PipelineResult = {
  // The primary platform's (platforms[0]) score/criteria — kept at the top
  // level since most of the app (library list, benchmarks, notifications)
  // only ever cares about one number per asset. Every targeted platform's
  // full result, primary included, is also in platformResults.
  score: number;
  failedChecks: number;
  strategicScore: number;
  technicalScore: number | null;
  width: number;
  height: number;
  durationSeconds?: number;
  criteria: Criterion[];
  platformResults: PlatformResult[];
  findings: VideoFinding[] | StaticFinding[];
  topFix: { title: string; clears: number; criteria: string[]; body: string; timestamps: number[]; benefit: string; priority: "high" | "medium" | "low" };
  // One or two sentences for the executive summary.
  assessment: string;
  fixPlan: FixPlan;
  // Video only: the ad's consecutive beats and a per-frame hold estimate.
  beats?: Beat[];
  momentum?: MomentumPoint[];
  frames?: { t: number; buffer: Buffer }[];
  contentHash: string;
  meta: AnalysisMeta;
  // Carousel only: each slide's size and what was judged about it, in order, kept so the report can show a slide at a time.
  carousel?: { slides: { width: number; height: number; message: { verdict: Criterion["verdict"] | null; evidence: string }; legibility: { verdict: Criterion["verdict"] | null; evidence: string }; product: { verdict: Criterion["verdict"] | null; evidence: string }; topClearancePct: number; bottomClearancePct: number }[] };
};

// The model's contribution can be reused for the same file: a repeat analysis
// then costs nothing and returns identical results. The route supplies this
// (scoped to the workspace, so one client's work never serves another's).
export type JudgementCache = {
  get: (contentHash: string) => Promise<JudgedVideo | JudgedStatic | JudgedCarousel | null>;
  set: (contentHash: string, judged: JudgedVideo | JudgedStatic | JudgedCarousel) => Promise<void>;
};

// A saved judgement is reused only if it carries everything a current analysis records. One saved before the creative
// context and classification existed would otherwise be "re-used" and the new analysis would come out with neither,
// silently, for any file seen before. A judgement that tried and found nothing stores null, which still counts.
export function isUsableJudgement(c: unknown): c is { criteria: unknown[] } {
  return !!c && typeof c === "object" && Array.isArray((c as { criteria?: unknown }).criteria) && "creativeContext" in c && "classification" in c && (c as { promptVersion?: string }).promptVersion === PROMPT_VERSION;
}

export type PipelineOptions = { objective?: Objective; cache?: JudgementCache; // Who the analysis is for and which asset it belongs to, so the Claude call is attributed in PostHog AI Observability.
  ai?: AiContext; // A team's correction of how the creative was read, laid over the model's reading before anything is scored.
  contextCorrection?: Correction | null };

export async function hashFile(filePath: string): Promise<string> {
  const hash = createHash("sha256");
  await new Promise<void>((resolve, reject) => {
    createReadStream(filePath)
      .on("data", (chunk) => hash.update(chunk))
      .on("end", resolve)
      .on("error", reject);
  });
  return hash.digest("hex");
}

// The completeness fields an analysis is saved with: what it is, and whether the credit is given back (never charged when unscored).
export function completenessMeta(c: Completeness | undefined): Pick<AnalysisMeta, "completeness" | "creditRefunded"> {
  return c ? { completeness: c, ...(c.scored ? {} : { creditRefunded: true }) } : {};
}

function toPlatformResult(
  platform: Platform,
  criteria: Criterion[],
  format: "video" | "static",
  objective: Objective,
  m: { width: number; height: number; durationSeconds?: number },
  unverified?: UnverifiedCheck[],
  context?: CreativeContext | null
): PlatformResult {
  const a: Assessment = assess({ platform, format, objective, criteria, width: m.width, height: m.height, durationSeconds: m.durationSeconds, unverified, context });
  const failedNames = [...a.technical.filter((t) => t.status === "fail").map((t) => t.name), ...a.strategic.filter((s) => s.status === "weak").map((s) => s.name)];
  return { platform, score: a.readiness, failedChecks: failedNames.length, failedNames, criteria, strategicScore: a.strategicScore, technicalScore: a.technicalPassRate, completeness: completenessOfV2(a) };
}

// The headline numbers of an analysis from its placements' results (methodology 2.3.0): the overall readiness and its parts (see
// overallReadinessOf), and the critical issues counted once however many placements share them.
export function overallOf(results: PlatformResult[], version: string = METHODOLOGY_VERSION): { score: number; strategicScore: number; technicalScore: number | null; failedChecks: number; basis: "average" | "primary" } {
  const o = overallReadinessOf(results.map((r) => ({ readiness: r.score, strategicScore: r.strategicScore, technicalScore: r.technicalScore })), version);
  const failedChecks = o.basis === "primary" ? (results[0]?.failedChecks ?? 0) : new Set(results.flatMap((r) => r.failedNames ?? [])).size;
  return { score: o.readiness, strategicScore: o.strategicScore, technicalScore: o.technicalScore, failedChecks, basis: o.basis };
}

export function shapeTopFix(t: TopFixResult): PipelineResult["topFix"] {
  return {
    title: t.title,
    clears: t.addressesCriteria.length,
    criteria: t.addressesCriteria,
    body: t.body,
    timestamps: t.timestamps ?? [],
    benefit: t.benefit ?? "",
    priority: t.priority ?? "medium",
  };
}

export async function runVideoPipeline(filePath: string, platforms: Platform[], options: PipelineOptions = {}): Promise<PipelineResult> {
  const objective = options.objective ?? "general";
  const metadata = await probeVideo(filePath);
  const [measuredAudio, shots, contentHash] = await Promise.all([detectAudioEvidence(filePath, metadata.durationSeconds), analyseShots(filePath), hashFile(filePath)]);
  // Speech is a different measurement from sound, and Signal has no transcription step, so it is not measured.
  const speech: SpeechEvidence = { status: "not_measured", reason: "Signal does not transcribe audio." };

  // Frames are placed densely through the longest hook window being assessed and evenly after it, capped at 12
  // to bound cost and latency (see hook-evidence.ts). The last sample sits a little short of the end, because a
  // fast seek right at the final frame can come back empty.
  const hookWindow = Math.max(...platforms.map((p) => HOOK_WINDOW_SECONDS[p]));
  const timestamps = planFrameTimes(metadata.durationSeconds, hookWindow);
  const frames = await extractFrames(filePath, timestamps);
  const frameTimes = frames.map((f) => f.t);

  const cached = (await options.cache?.get(contentHash).catch(() => null)) as JudgedVideo | null;
  const judged: JudgedVideo =
    isUsableJudgement(cached) && "safeZoneFrames" in cached
      ? cached
      : await judgeVideoCriteria({ frames, durationSeconds: metadata.durationSeconds, audio: measuredAudio, dimensions: { width: metadata.width, height: metadata.height }, ai: options.ai });
  const fromCache = judged === cached;
  // The reading the assessment uses: the model's, with the team's corrections laid over it. The saved judgement itself is untouched.
  const context = applyCorrection(judged.creativeContext, options.contextCorrection);
  if (!fromCache) await options.cache?.set(contentHash, { ...judged, promptVersion: PROMPT_VERSION } as typeof judged).catch(() => {});

  // Check the measurement against everything else known about the sound before it is used.
  // A visible speaker in the model's description is never proof of audible speech, so it
  // only adds a note; a contradiction with measured speech sets the result aside.
  const aiTexts = [judged.assessment, judged.topFix.title, judged.topFix.body, ...judged.findings.map((f) => f.body)].join(" ");
  // A speaker is only mentioned when the analysis explicitly describes one AND the creative could have one (not an animation or a screen recording).
  const aiDescribesSpeech = describesVisibleSpeaker(aiTexts) && contextAllowsSpeaker(context);
  let reconciled = reconcileAudio({ audio: measuredAudio, speech, aiDescribesSpeech });
  if (reconciled.contradiction) {
    // Measure once more with a different silence floor. If that agrees with the other evidence it
    // is used; if not, the contradiction stands and the result stays "unable to verify". Never loops.
    const second = reconcileAudio({ audio: await detectAudioEvidence(filePath, metadata.durationSeconds, -40), speech, aiDescribesSpeech });
    if (!second.contradiction) reconciled = second;
  }
  const audio = reconciled.audio;
  const audioNote = reconciled.notes.join(" ") || undefined;

  const safeZone = aggregateSafeZone(judged.safeZoneFrames);
  const measured = { width: metadata.width, height: metadata.height, durationSeconds: metadata.durationSeconds, audio: audio.status, audioReason: audio.status === "unavailable" ? audio.reason : null, audioPeakDb: "peakDb" in audio ? (audio.peakDb ?? null) : null };

  const unverifiedChecks: Partial<Record<Platform, UnverifiedCheck[]>> = {};
  const platformResults = platforms.map((platform) => {
    // Opening elements are timed from sampled frames, so each is read against the frames that were taken.
    const hookChecks = [
      // Movement is measured between consecutive frames, so it is exact and needs no sampling caveat.
      shots
        ? ({ criterion: hookMotionCriterion(shots.motionOnsetSeconds, platform) } as HookCheck)
        : ({ unverified: { name: "Hook window motion detected", evidence: "Movement could not be measured because the file's frames could not be read." } } as HookCheck),
      hookMomentFromSample("Hook window face detected", 1, judged.hookMeasurements.faceTimestampSeconds, frameTimes, platform, "No face detected"),
      hookMomentFromSample("Hook window text on screen", 1, judged.hookMeasurements.textOnScreenTimestampSeconds, frameTimes, platform, "No on-screen text detected"),
      messageClarityCheck(judged.hookMeasurements, frameTimes, platform, audio.status),
      // Edit pace is counted from the file; the count is a minimum, so only a fast pace can be confirmed (see criteria.ts).
      shots ? cutPaceCheck(metadata.durationSeconds, shots.cuts, platform, CUT_DETECTOR_VALIDATED) : ({ unverified: { name: "Cut frequency vs platform pacing", evidence: "Edit pace could not be measured because the file's frames could not be read." } } as HookCheck),
    ];
    const unverifiedHere = hookChecks.flatMap((h) => ("unverified" in h ? [h.unverified] : []));
    if (unverifiedHere.length) unverifiedChecks[platform] = unverifiedHere;
    const platformVarying: Criterion[] = [
      durationCriterion(metadata.durationSeconds, platform),
      ...(audioOnsetCriterion(audio, platform, audioNote) ? [audioOnsetCriterion(audio, platform, audioNote) as Criterion] : []),
      safeZoneCriterion(safeZone.measurement.topClearancePct, safeZone.measurement.bottomClearancePct, platform, "video", { topT: safeZone.topT, bottomT: safeZone.bottomT, leftT: safeZone.leftT, rightT: safeZone.rightT }, fitInPlacement(platform, metadata.width, metadata.height), safeZone.measurement),
      ...hookChecks.flatMap((h) => ("criterion" in h ? [h.criterion] : [])),
    ];
    const criteria = [...fitCriteria(platform, "video", measured), ...platformVarying, ...judged.criteria];
    return toPlatformResult(platform, criteria, "video", objective, measured, unverifiedHere, context);
  });
  const primary = platformResults[0];

  // Findings must agree with the criteria they cite: a narrated "failure" for
  // something the authoritative result rates Strong is shown as an observation.
  const primaryAssessment = assess({ platform: primary.platform, format: "video", objective, criteria: primary.criteria, ...measured, unverified: unverifiedChecks[primary.platform], context });
  const findings = judged.findings.map((f) => ({
    ...f,
    failure: f.failure && !primaryAssessment.strategic.some((s) => s.name === f.criterion && s.status === "strong"),
  }));

  const overall = overallOf(platformResults);
  return {
    score: overall.score,
    failedChecks: overall.failedChecks,
    strategicScore: overall.strategicScore,
    technicalScore: overall.technicalScore,
    width: metadata.width,
    height: metadata.height,
    durationSeconds: metadata.durationSeconds,
    criteria: primary.criteria,
    platformResults,
    findings,
    topFix: shapeTopFix(judged.topFix),
    assessment: judged.assessment,
    fixPlan: judged.fixPlan,
    beats: judged.beats,
    momentum: judged.momentum,
    frames,
    contentHash,
    meta: {
      ...completenessMeta(platformResults[0]?.completeness),
      methodologyVersion: METHODOLOGY_VERSION,
      aiVersion: AI_VERSION,
      cached: fromCache,
      tokens: fromCache ? { input: 0, output: 0 } : judged.tokens,
      sampledFrames: frames.length,
      frameTimes,
      unverifiedChecks: Object.keys(unverifiedChecks).length ? unverifiedChecks : undefined,
      safeZoneFrames: judged.safeZoneFrames,
      audio: {
        status: audio.status,
        ...(audio.status === "detected" ? { onsetSeconds: audio.onsetSeconds } : {}),
        ...("peakDb" in audio && audio.peakDb !== undefined && Number.isFinite(audio.peakDb) ? { peakDb: audio.peakDb } : {}),
        ...(audio.status === "unavailable" ? { reason: audio.reason } : {}),
        ...(reconciled.notes.length ? { notes: reconciled.notes } : {}),
      },
      speech: { status: speech.status, ...(speech.status === "not_measured" ? { reason: speech.reason } : {}) },
      cutDetection: shots ? "frames" : "unavailable",
      cutsCounted: shots?.cuts.length,
      cutsAreMinimum: !CUT_DETECTOR_VALIDATED,
      motionOnsetSeconds: shots ? shots.motionOnsetSeconds : undefined,
      creativeContext: context,
      classification: judged.classification,
      objective,
      placements: placementRecord(platforms, { format: "video", width: metadata.width, height: metadata.height, durationSeconds: metadata.durationSeconds }),
      overall: { basis: overall.basis, placements: platformResults.length },
    },
  };
}

export async function runStaticPipeline(filePath: string, platforms: Platform[], options: PipelineOptions = {}): Promise<PipelineResult> {
  const objective = options.objective ?? "general";
  const [metadata, imageDataUrl, contentHash] = await Promise.all([probeImage(filePath), imageToDataUrl(filePath), hashFile(filePath)]);

  const cached = (await options.cache?.get(contentHash).catch(() => null)) as JudgedStatic | null;
  const judged: JudgedStatic = isUsableJudgement(cached) && "safeZoneMeasurement" in cached ? cached : await judgeStaticCriteria({ imageDataUrl, dimensions: { width: metadata.width, height: metadata.height }, ai: options.ai });
  const fromCache = judged === cached;
  // The reading the assessment uses: the model's, with the team's corrections laid over it. The saved judgement itself is untouched.
  const context = applyCorrection(judged.creativeContext, options.contextCorrection);
  if (!fromCache) await options.cache?.set(contentHash, { ...judged, promptVersion: PROMPT_VERSION } as typeof judged).catch(() => {});

  const measured = { width: metadata.width, height: metadata.height };
  const platformResults = platforms.map((platform) => {
    const criteria = [
      ...fitCriteria(platform, "static", measured),
      safeZoneCriterion(judged.safeZoneMeasurement.topClearancePct, judged.safeZoneMeasurement.bottomClearancePct, platform, "static", undefined, fitInPlacement(platform, metadata.width, metadata.height), judged.safeZoneMeasurement),
      ...judged.criteria,
    ];
    return toPlatformResult(platform, criteria, "static", objective, measured, undefined, context);
  });
  const primary = platformResults[0];
  const overall = overallOf(platformResults);

  return {
    score: overall.score,
    failedChecks: overall.failedChecks,
    strategicScore: overall.strategicScore,
    technicalScore: overall.technicalScore,
    width: metadata.width,
    height: metadata.height,
    criteria: primary.criteria,
    platformResults,
    findings: judged.findings,
    topFix: shapeTopFix(judged.topFix),
    assessment: judged.assessment,
    fixPlan: judged.fixPlan,
    contentHash,
    meta: {
      ...completenessMeta(platformResults[0]?.completeness),
      methodologyVersion: METHODOLOGY_VERSION,
      aiVersion: AI_VERSION,
      cached: fromCache,
      tokens: fromCache ? { input: 0, output: 0 } : judged.tokens,
      creativeContext: context,
      classification: judged.classification,
      objective,
      placements: placementRecord(platforms, { format: "static", width: metadata.width, height: metadata.height }),
      overall: { basis: overall.basis, placements: platformResults.length },
    },
  };
}
