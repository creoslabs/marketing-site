import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { probeVideo, extractFrames, probeImage, imageToDataUrl } from "./media";
import {
  durationCriterion,
  audioOnsetCriterion,
  cutPaceCriterion,
  hookMomentCriterion,
  detectAudioEvidence,
  detectCutTimes,
  avgSecondsPerShot,
  safeZoneCriterion,
} from "./criteria";
import { judgeVideoCriteria, judgeStaticCriteria, aggregateSafeZone, AI_VERSION, type JudgedStatic, type JudgedVideo, type TopFixResult } from "./claude";
import { assess, fitCriteria, METHODOLOGY_VERSION, type Assessment, type Objective } from "@/app/signal/methodology";
import type { Beat, Criterion, FixPlan, MomentumPoint, Platform, StaticFinding, VideoFinding } from "@/app/signal/data";

export type PlatformResult = {
  platform: Platform;
  score: number;
  // Critical issues: technical requirements that fail plus strategic areas rated Weak.
  failedChecks: number;
  criteria: Criterion[];
};

// Facts about how an analysis was produced, kept with it so a result can be
// explained later and two runs compared like for like.
export type AnalysisMeta = {
  methodologyVersion: string;
  aiVersion: string;
  // True when the AI judgement was reused from an earlier run of the same file.
  cached: boolean;
  sampledFrames?: number;
  // How edit pace was obtained: counted from the file, or unavailable.
  safeZoneFrames?: { t: number; topClearancePct: number; bottomClearancePct: number }[];
  // What was measured about the sound, so the result can be explained later.
  // Model tokens this run used. Zero when the judgement was reused from the cache.
  tokens?: { input: number; output: number };
  audio?: { status: "detected" | "silent" | "no_track" | "unavailable"; onsetSeconds?: number };
  cutDetection?: "scene" | "unavailable";
  cutsCounted?: number;
  objective: Objective;
};

export type PipelineResult = {
  // The primary platform's (platforms[0]) score/criteria — kept at the top
  // level since most of the app (library list, benchmarks, notifications)
  // only ever cares about one number per asset. Every targeted platform's
  // full result, primary included, is also in platformResults.
  score: number;
  failedChecks: number;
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
};

// The model's contribution can be reused for the same file: a repeat analysis
// then costs nothing and returns identical results. The route supplies this
// (scoped to the workspace, so one client's work never serves another's).
export type JudgementCache = {
  get: (contentHash: string) => Promise<JudgedVideo | JudgedStatic | null>;
  set: (contentHash: string, judged: JudgedVideo | JudgedStatic) => Promise<void>;
};

export type PipelineOptions = { objective?: Objective; cache?: JudgementCache };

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

function toPlatformResult(
  platform: Platform,
  criteria: Criterion[],
  format: "video" | "static",
  objective: Objective,
  m: { width: number; height: number; durationSeconds?: number }
): PlatformResult {
  const a: Assessment = assess({ platform, format, objective, criteria, width: m.width, height: m.height, durationSeconds: m.durationSeconds });
  const critical = a.technical.filter((t) => t.status === "fail").length + a.strategic.filter((s) => s.status === "weak").length;
  return { platform, score: a.readiness, failedChecks: critical, criteria };
}

function shapeTopFix(t: TopFixResult): PipelineResult["topFix"] {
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
  const [audio, cutTimes, contentHash] = await Promise.all([detectAudioEvidence(filePath), detectCutTimes(filePath), hashFile(filePath)]);

  // Sample evenly across the clip, capped at 12 frames to bound cost/latency.
  // The last sample is clamped a little short of the real duration — a fast
  // seek requested right at (or past) the final decodable frame can overshoot
  // end-of-stream and come back empty, depending on the container/keyframes.
  const roundedDuration = Math.max(1, Math.floor(metadata.durationSeconds));
  const safeMax = Math.max(0, Math.min(roundedDuration, metadata.durationSeconds - 0.5));
  const sampleCount = Math.min(12, Math.max(4, roundedDuration + 1));
  const timestamps = [...new Set(Array.from({ length: sampleCount }, (_, i) => Math.round((i / (sampleCount - 1)) * safeMax)))];
  const frames = await extractFrames(filePath, timestamps);

  const cached = (await options.cache?.get(contentHash).catch(() => null)) as JudgedVideo | null;
  const judged: JudgedVideo =
    cached && Array.isArray(cached.criteria) && "safeZoneFrames" in cached
      ? cached
      : await judgeVideoCriteria({ frames, durationSeconds: metadata.durationSeconds, audio });
  const fromCache = judged === cached;
  if (!fromCache) await options.cache?.set(contentHash, judged).catch(() => {});

  const safeZone = aggregateSafeZone(judged.safeZoneFrames);
  const measured = { width: metadata.width, height: metadata.height, durationSeconds: metadata.durationSeconds, audio: audio.status };

  // Edit pace is counted from the file. If scene detection could not run, the
  // criterion is left out rather than filled with a guess.
  const avgShot = cutTimes ? avgSecondsPerShot(metadata.durationSeconds, cutTimes) : null;

  const platformResults = platforms.map((platform) => {
    const platformVarying: Criterion[] = [
      durationCriterion(metadata.durationSeconds, platform),
      ...(audioOnsetCriterion(audio, platform) ? [audioOnsetCriterion(audio, platform) as Criterion] : []),
      safeZoneCriterion(safeZone.measurement.topClearancePct, safeZone.measurement.bottomClearancePct, platform, "video", { topT: safeZone.topT, bottomT: safeZone.bottomT }),
      ...(avgShot !== null && cutTimes ? [cutPaceCriterion(avgShot, platform, cutTimes.length)] : []),
      hookMomentCriterion("Hook window motion detected", 1, judged.hookMeasurements.motionTimestampSeconds, platform, "No motion detected"),
      hookMomentCriterion("Hook window face detected", 1, judged.hookMeasurements.faceTimestampSeconds, platform, "No face detected"),
      hookMomentCriterion("Hook window text on screen", 1, judged.hookMeasurements.textOnScreenTimestampSeconds, platform, "No on-screen text detected"),
      hookMomentCriterion("Message clarity in hook window", 2, judged.hookMeasurements.messageClarityTimestampSeconds, platform, "Message never becomes clear"),
    ];
    const criteria = [...fitCriteria(platform, "video", measured), ...platformVarying, ...judged.criteria];
    return toPlatformResult(platform, criteria, "video", objective, measured);
  });
  const primary = platformResults[0];

  // Findings must agree with the criteria they cite: a narrated "failure" for
  // something the authoritative result rates Strong is shown as an observation.
  const primaryAssessment = assess({ platform: primary.platform, format: "video", objective, criteria: primary.criteria, ...measured });
  const findings = judged.findings.map((f) => ({
    ...f,
    failure: f.failure && !primaryAssessment.strategic.some((s) => s.name === f.criterion && s.status === "strong"),
  }));

  return {
    score: primary.score,
    failedChecks: primary.failedChecks,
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
      methodologyVersion: METHODOLOGY_VERSION,
      aiVersion: AI_VERSION,
      cached: fromCache,
      tokens: fromCache ? { input: 0, output: 0 } : judged.tokens,
      sampledFrames: frames.length,
      safeZoneFrames: judged.safeZoneFrames,
      audio: audio.status === "detected" ? { status: "detected", onsetSeconds: audio.onsetSeconds } : { status: audio.status },
      cutDetection: cutTimes ? "scene" : "unavailable",
      cutsCounted: cutTimes?.length,
      objective,
    },
  };
}

export async function runStaticPipeline(filePath: string, platforms: Platform[], options: PipelineOptions = {}): Promise<PipelineResult> {
  const objective = options.objective ?? "general";
  const [metadata, imageDataUrl, contentHash] = await Promise.all([probeImage(filePath), imageToDataUrl(filePath), hashFile(filePath)]);

  const cached = (await options.cache?.get(contentHash).catch(() => null)) as JudgedStatic | null;
  const judged: JudgedStatic = cached && Array.isArray(cached.criteria) && "safeZoneMeasurement" in cached ? cached : await judgeStaticCriteria({ imageDataUrl });
  const fromCache = judged === cached;
  if (!fromCache) await options.cache?.set(contentHash, judged).catch(() => {});

  const measured = { width: metadata.width, height: metadata.height };
  const platformResults = platforms.map((platform) => {
    const criteria = [
      ...fitCriteria(platform, "static", measured),
      safeZoneCriterion(judged.safeZoneMeasurement.topClearancePct, judged.safeZoneMeasurement.bottomClearancePct, platform, "static"),
      ...judged.criteria,
    ];
    return toPlatformResult(platform, criteria, "static", objective, measured);
  });
  const primary = platformResults[0];

  return {
    score: primary.score,
    failedChecks: primary.failedChecks,
    width: metadata.width,
    height: metadata.height,
    criteria: primary.criteria,
    platformResults,
    findings: judged.findings,
    topFix: shapeTopFix(judged.topFix),
    assessment: judged.assessment,
    fixPlan: judged.fixPlan,
    contentHash,
    meta: { methodologyVersion: METHODOLOGY_VERSION, aiVersion: AI_VERSION, cached: fromCache, tokens: fromCache ? { input: 0, output: 0 } : judged.tokens, objective },
  };
}
