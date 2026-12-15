// Methodology 3.0.0: one analysis, from the file(s) to the canonical assessment, in the shape the rest of the app already stores.
//
//   1. Measure (code): file facts, sound, cuts and movement, speech with timestamps.            always, cheap and deterministic
//   2. Evidence (model call 1, vision): observations from sampled frames.                       cached per workspace by file content
//   3. Assessment (model call 2, mostly text): rubric levels for this objective and placements. cached by evidence + context key
//   4. Score (code): categories, components, placements, readiness, technical gate, findings.   always, deterministic
//
// Changing the objective, the placements or the approved brand profile repeats only step 3 (and 4). Changing nothing repeats neither.
import { createHash } from "node:crypto";
import { HOOK_WINDOW_SECONDS, type Criterion, type FixPlan, type Platform, type StaticFinding, type VideoFinding } from "@/app/signal/data";
import { placementRecord } from "@/app/signal/placements";
import { formatClock } from "@/app/signal/format";
import type { Objective } from "@/app/signal/methodology";
import type { AiContext } from "@/lib/posthog-server";
import { applyCorrection, type Correction } from "../context-correction";
import { detectAudioEvidence } from "../criteria";
import { extractFrames, imageToDataUrl } from "../media";
import { hashFile, type AnalysisMeta, type PipelineResult } from "../pipeline";
import { analyseShots, CUT_DETECTOR_VALIDATED } from "../shots";
import { ASSESS_AI_VERSION, assessWithModel, keyFrameTimes, strategyAssessed, type BrandContext } from "./assess-prompt";
import { completenessOfV3 } from "../completeness";
import { completenessMeta } from "../pipeline";
import { CATEGORIES, EVIDENCE_VERSION, LEVEL_LABEL, V3_VERSION, categoryDef } from "./config";
import { coverageOf, emptyMoments, planFrameTimesV3, type AssetEvidence, type SpeechEvidenceV3 } from "./evidence";
import { EVIDENCE_AI_VERSION, extractEvidence } from "./evidence-prompt";
import type { Judgements } from "./judgements";
import { probeImageFile, probeVideoFile } from "./probe";
import { assembleV3 } from "./assemble";
import { transcribeSpeech } from "./transcribe";
import type { CategoryResult, FindingV3, V3Assessment } from "./types";

// The two caches, scoped to the workspace by the caller (one client's work never serves another's). Never fatal.
export type V3Cache = {
  getEvidence: (contentHash: string) => Promise<AssetEvidence | null>;
  setEvidence: (contentHash: string, evidence: AssetEvidence) => Promise<void>;
  getAssessment: (key: string) => Promise<Judgements | null>;
  setAssessment: (key: string, judgements: Judgements, context: Record<string, unknown>) => Promise<void>;
};

export type V3Options = { objective: Objective; cache?: V3Cache; ai?: AiContext; brand?: BrandContext; contextCorrection?: Correction | null; now?: () => number };

// What a run cost and took, recorded with the analysis so cost is a measurement, not an estimate.
export type V3RunStats = {
  totalMs: number;
  measureMs: number;
  transcription: { status: SpeechEvidenceV3["status"]; ms: number };
  evidence: { cached: boolean; ms: number; tokens: { input: number; output: number } };
  assessment: { cached: boolean; ms: number; tokens: { input: number; output: number } };
  frames: number;
};

// The key a contextual assessment is cached under: everything it depends on.
export function assessmentKey(args: { contentHash: string; placements: Platform[]; objective: Objective; brandVersion: number | null }): { key: string; context: Record<string, unknown> } {
  const context = { contentHash: args.contentHash, evidence: EVIDENCE_AI_VERSION, assess: ASSESS_AI_VERSION, methodology: V3_VERSION, placements: [...args.placements].sort(), objective: args.objective, brandProfileVersion: args.brandVersion };
  return { key: createHash("sha256").update(JSON.stringify(context)).digest("hex"), context };
}

// Cached evidence or judgements are reused only when they can support an assessment. An empty reading (no frame described, no idea
// what is advertised, no creative-strategy judgement) was once cached like any other and so served to every re-run of the same file;
// it is now treated as absent, so a re-run reads the creative again.
const isUsableEvidence = (e: unknown): e is AssetEvidence =>
  !!e && typeof e === "object" && (e as AssetEvidence).evidenceVersion === EVIDENCE_VERSION && (e as AssetEvidence).aiVersion === EVIDENCE_AI_VERSION && Array.isArray((e as AssetEvidence).frames) && (e as AssetEvidence).frames.length > 0 && !!(e as AssetEvidence).understanding && !(e as AssetEvidence).problem;
const isUsableJudgements = (j: unknown): j is Judgements => !!j && typeof j === "object" && Array.isArray((j as Judgements).items) && strategyAssessed(j as Judgements) > 0;

type Input =
  | { format: "video"; filePath: string }
  | { format: "static"; filePath: string }
  | { format: "carousel"; slidePaths: string[] };

export async function runV3Pipeline(input: Input, placements: Platform[], options: V3Options): Promise<PipelineResult & { v3: V3Assessment; evidence: AssetEvidence; judgements: Judgements; stats: V3RunStats }> {
  const now = options.now ?? Date.now;
  const t0 = now();
  const objective = options.objective;

  // ---- 1. Measure ----------------------------------------------------------------------------------------------------------------
  let file: AssetEvidence["file"];
  let contentHash: string;
  let cards: { width: number; height: number }[] | undefined;
  let images: { t: number; buffer: Buffer }[] = [];
  let audio: AssetEvidence["audio"] = null;
  let cuts: AssetEvidence["cuts"] = null;
  let motionOnsetSeconds: number | null = null;
  let speech: SpeechEvidenceV3 = { status: "not_measured", reason: "Not a video." };
  let transcriptionMs = 0;
  let frameTimes: number[] = [];
  if (input.format === "video") {
    const [facts, shots, hash] = await Promise.all([probeVideoFile(input.filePath), analyseShots(input.filePath), hashFile(input.filePath)]);
    file = facts;
    contentHash = hash;
    audio = await detectAudioEvidence(input.filePath, facts.durationSeconds);
    cuts = shots ? { times: shots.cuts, minimum: !CUT_DETECTOR_VALIDATED } : null;
    motionOnsetSeconds = shots?.motionOnsetSeconds ?? null;
  } else if (input.format === "static") {
    const [facts, hash] = await Promise.all([probeImageFile(input.filePath), hashFile(input.filePath)]);
    file = facts;
    contentHash = hash;
  } else {
    const prepared = await Promise.all(input.slidePaths.map(async (p) => ({ facts: await probeImageFile(p), hash: await hashFile(p) })));
    cards = prepared.map((p) => ({ width: p.facts.width, height: p.facts.height }));
    file = { ...prepared[0].facts, sizeBytes: prepared.reduce((a, p) => a + (p.facts.sizeBytes ?? 0), 0) || null };
    contentHash = createHash("sha256").update(`carousel-v3:${prepared.length}:${prepared.map((p) => p.hash).join(",")}`).digest("hex");
  }
  const measureMs = now() - t0;

  // ---- 2. Evidence -----------------------------------------------------------------------------------------------------------------
  const tE = now();
  const cachedEvidence = await options.cache?.getEvidence(contentHash).catch(() => null);
  let evidence: AssetEvidence;
  const hookWindow = Math.max(...placements.map((p) => HOOK_WINDOW_SECONDS[p]), 3);
  if (isUsableEvidence(cachedEvidence)) {
    evidence = { ...cachedEvidence, audio: audio ?? cachedEvidence.audio, cuts: cuts ?? cachedEvidence.cuts, motionOnsetSeconds: input.format === "video" ? motionOnsetSeconds : cachedEvidence.motionOnsetSeconds, file };
    frameTimes = evidence.frames.map((f) => f.t);
    if (input.format === "video") images = await extractFrames(input.filePath, frameTimes);
    else if (input.format === "static") images = [{ t: 0, buffer: Buffer.from((await imageToDataUrl(input.filePath)).split(",")[1], "base64") }];
    else images = await Promise.all(input.slidePaths.map(async (p, i) => ({ t: i + 1, buffer: Buffer.from((await imageToDataUrl(p)).split(",")[1], "base64") })));
  } else {
    let facts = "";
    if (input.format === "video") {
      const tS = now();
      // The approved brand profile's own names, as a spelling hint for the recogniser (verified workspace context only).
      const vocabulary = options.brand ? [...options.brand.fields.productsServices, ...options.brand.fields.categories].slice(0, 12) : [];
      speech = await transcribeSpeech(input.filePath, audio?.status === "detected" || audio?.status === "too_quiet", vocabulary);
      transcriptionMs = now() - tS;
      // Frames planned over the longest window Signal assesses (not only the chosen placements'), so cached evidence serves any placement.
      frameTimes = planFrameTimesV3(file.durationSeconds ?? 0, Math.max(hookWindow, 5), cuts?.times ?? []);
      images = await extractFrames(input.filePath, frameTimes);
      frameTimes = images.map((i) => i.t);
      facts = `A video ad. ${file.width}×${file.height}, ${(file.durationSeconds ?? 0).toFixed(1)}s. Audio (measured): ${audio?.status ?? "unknown"}${audio?.status === "detected" ? `, sound from ${audio.onsetSeconds.toFixed(1)}s` : ""}. Cuts detected (a minimum): ${cuts ? cuts.times.length : "not measured"}.`;
    } else if (input.format === "static") {
      images = [{ t: 0, buffer: Buffer.from((await imageToDataUrl(input.filePath)).split(",")[1], "base64") }];
      frameTimes = [0];
      facts = `A static image ad, ${file.width}×${file.height}.`;
    } else {
      images = await Promise.all(input.slidePaths.map(async (p, i) => ({ t: i + 1, buffer: Buffer.from((await imageToDataUrl(p)).split(",")[1], "base64") })));
      frameTimes = images.map((i) => i.t);
      facts = `A carousel ad of ${images.length} cards, seen in order.`;
    }
    const labelOf = (t: number) => (input.format === "video" ? `Frame at ${formatClock(t)} (t=${t}):` : input.format === "carousel" ? `Card ${t} of ${images.length}${cards ? ` (${cards[t - 1].width}×${cards[t - 1].height})` : ""}:` : "Image (t=0):");
    const extracted = await extractEvidence({ format: input.format, images: images.map((i) => ({ ...i, label: labelOf(i.t) })), facts, speech, durationSeconds: file.durationSeconds, ai: options.ai });
    evidence = {
      evidenceVersion: EVIDENCE_VERSION,
      aiVersion: EVIDENCE_AI_VERSION,
      format: input.format,
      file,
      ...(cards ? { cards } : {}),
      audio,
      speech,
      cuts,
      motionOnsetSeconds,
      coverage: input.format === "video" ? coverageOf(frameTimes, file.durationSeconds, hookWindow) : { frames: images.length, openingMaxGap: null, bodyMaxGap: null, endingMaxGap: null },
      frames: extracted.frames,
      understanding: extracted.understanding,
      moments: extracted.moments ?? emptyMoments(),
      beats: extracted.beats,
      momentum: extracted.momentum,
      context: extracted.context,
      classification: extracted.classification,
      tokens: extracted.tokens,
      ...(extracted.problem ? { problem: extracted.problem } : {}),
    };
    // Only a reading that can support an assessment is kept for the next run of the same file.
    if (isUsableEvidence(evidence)) await options.cache?.setEvidence(contentHash, evidence).catch(() => {});
  }
  const evidenceCached = isUsableEvidence(cachedEvidence);
  const evidenceMs = now() - tE;
  // A team's correction of how the creative was read is laid over the inferred reading (the saved evidence is untouched).
  const evidenceForScoring: AssetEvidence = { ...evidence, context: applyCorrection(evidence.context, options.contextCorrection) };

  // ---- 3. Contextual assessment ------------------------------------------------------------------------------------------------------
  const tA = now();
  const brand = options.brand ?? null;
  const { key, context } = assessmentKey({ contentHash, placements, objective, brandVersion: brand?.version ?? null });
  const cachedJudgements = await options.cache?.getAssessment(key).catch(() => null);
  const judgements: Judgements = isUsableJudgements(cachedJudgements)
    ? cachedJudgements
    : await assessWithModel({ evidence: evidenceForScoring, keyFrames: images.filter((i) => keyFrameTimes(evidenceForScoring).includes(i.t)), objective, placements, brand, ai: options.ai });
  const assessmentCached = isUsableJudgements(cachedJudgements);
  if (!assessmentCached && isUsableJudgements(judgements)) await options.cache?.setAssessment(key, judgements, context).catch(() => {});
  const assessmentMs = now() - tA;

  // ---- 4. Score --------------------------------------------------------------------------------------------------------------------
  const v3 = assembleV3({ evidence: evidenceForScoring, judgements, placements, objective, brand, keys: { evidence: contentHash, assessment: key } });

  const stats: V3RunStats = {
    totalMs: now() - t0,
    measureMs,
    transcription: { status: evidence.speech.status, ms: transcriptionMs },
    evidence: { cached: evidenceCached, ms: evidenceMs, tokens: evidenceCached ? { input: 0, output: 0 } : evidence.tokens },
    assessment: { cached: assessmentCached, ms: assessmentMs, tokens: assessmentCached ? { input: 0, output: 0 } : judgements.tokens },
    frames: images.length,
  };
  const result = toPipelineResult(v3, evidenceForScoring, images, contentHash, objective, placements, stats);
  // The validated judgements are kept with the analysis so its score can be re-derived and checked on every read (view.ts).
  (result.meta as Record<string, unknown>).v3Judgements = judgements;
  // Whether it could be scored at all (lib/signal/completeness.ts). An unscored analysis is recorded, shown honestly, and not charged.
  Object.assign(result.meta, completenessMeta(completenessOfV3(v3, { evidenceProblem: evidence.problem ?? null, framesRead: evidence.frames.length })));
  (result.meta as Record<string, unknown>).v3Brand = brand ? { version: brand.version, audiences: brand.fields.audiences } : null;
  return { ...result, v3, evidence, judgements, stats };
}

// ---------------------------------------------------------------------
// The stored shape (signal_assets, signal_criteria, signal_platform_scores, signal_findings), so existing writers and readers work.
// ---------------------------------------------------------------------

const verdictOf = (k: CategoryResult): Criterion["verdict"] | null => (k.status !== "assessed" || k.level === null ? null : k.level >= 3 ? "pass" : k.level === 2 ? "partial" : "fail");

// One stored criterion per assessed category, named by its label. Read back through view.ts for v3 analyses; the plain rows keep the
// surfaces that count verdicts (failure themes, the integrations scorecard) working.
export function criteriaRows(cats: CategoryResult[]): Criterion[] {
  return cats.flatMap((k) => {
    const v = verdictOf(k);
    if (!v) return [];
    return [{ name: k.label, tier: (k.component === "platform" ? 1 : 2) as 1 | 2, verdict: v, evidence: `${LEVEL_LABEL[k.level!]}. ${[k.observation, k.rationale].filter(Boolean).join(" ")}`.slice(0, 900) }];
  });
}

function regionFor(f: FindingV3, e: AssetEvidence): StaticFinding["region"] {
  for (const id of f.evidenceIds) {
    const t = id.match(/^T@(\d+)#(\d+)$/);
    if (t) {
      const b = e.frames.find((x) => x.t === Number(t[1]))?.text[Number(t[2]) - 1]?.box;
      if (b) return { top: b.y, left: b.x, width: b.w, height: b.h };
    }
  }
  return { top: 0, left: 0, width: 100, height: 100 };
}

function cardOf(f: FindingV3): number {
  for (const id of f.evidenceIds) {
    const m = id.match(/^[FT]@(\d+)/);
    if (m) return Number(m[1]);
  }
  return 1;
}

export function toPipelineResult(v3: V3Assessment, e: AssetEvidence, images: { t: number; buffer: Buffer }[], contentHash: string, objective: Objective, placements: Platform[], stats: V3RunStats): PipelineResult {
  const actionable = v3.findings.filter((f) => f.class !== "alternative");
  const top = actionable[0];
  const failingCategories = new Set([...v3.strategy, ...v3.placements.flatMap((p) => p.platform)].filter((k) => k.status === "assessed" && (k.level ?? 4) <= 1).map((k) => k.id));
  const mandatory = v3.findings.filter((f) => f.class === "mandatory").length;
  const frameTimes = images.map((i) => i.t);
  const nearestFrame = (t: number) => frameTimes.reduce((best, x) => (Math.abs(x - t) < Math.abs(best - t) ? x : best), frameTimes[0] ?? 0);
  const findings: VideoFinding[] | StaticFinding[] =
    e.format === "video"
      ? actionable.filter((f) => f.timestamps.length > 0).slice(0, 8).map((f, i) => ({ id: `f-${i}`, t: nearestFrame(f.timestamps[0]), criterion: f.category ? categoryDef(f.category).label : (f.requirement ?? "Technical requirement"), tier: f.category && categoryDef(f.category).component === "platform" ? 1 : 2, failure: true, body: `${f.problem} ${f.edit}`.trim() }))
      : actionable.slice(0, 6).map((f, i) => ({ id: `f-${i}`, marker: i === 0 ? "A" : "B", criterion: f.category ? categoryDef(f.category).label : (f.requirement ?? "Technical requirement"), tier: 2, body: `${f.problem} ${f.edit}`.trim(), region: regionFor(f, e), ...(e.format === "carousel" ? { slide: cardOf(f) } : {}) })) as StaticFinding[];
  const fixPlan: FixPlan = {
    changes: actionable.slice(0, 4).map((f) => ({ target: f.category ? categoryDef(f.category).label : "Whole ad", instruction: f.edit })),
    hookLines: [],
    ctaLines: [],
    testIdeas: v3.findings.filter((f) => f.class === "alternative").map((f) => f.edit),
  };
  const meta: AnalysisMeta & Record<string, unknown> = {
    methodologyVersion: V3_VERSION,
    aiVersion: `${EVIDENCE_AI_VERSION}+${ASSESS_AI_VERSION}`,
    cached: stats.evidence.cached && stats.assessment.cached,
    tokens: { input: stats.evidence.tokens.input + stats.assessment.tokens.input, output: stats.evidence.tokens.output + stats.assessment.tokens.output },
    sampledFrames: images.length,
    frameTimes: e.format === "video" ? frameTimes : undefined,
    audio: e.audio ? { status: e.audio.status, ...(e.audio.status === "detected" ? { onsetSeconds: e.audio.onsetSeconds } : {}), ...("peakDb" in e.audio && Number.isFinite(e.audio.peakDb) ? { peakDb: e.audio.peakDb } : {}) } : undefined,
    speech: e.speech.status === "transcribed" ? { status: "detected", onsetSeconds: e.speech.segments[0]?.start } : { status: "not_measured", reason: e.speech.status === "no_speech" ? "No speech was detected." : e.speech.reason },
    cutDetection: e.cuts ? "frames" : e.format === "video" ? "unavailable" : undefined,
    cutsCounted: e.cuts?.times.length,
    cutsAreMinimum: e.cuts ? e.cuts.minimum : undefined,
    motionOnsetSeconds: e.format === "video" ? e.motionOnsetSeconds : undefined,
    creativeContext: e.context,
    classification: e.classification,
    objective,
    placements: placementRecord(placements, { format: e.format, width: e.file.width, height: e.file.height, durationSeconds: e.file.durationSeconds }),
    overall: { basis: placements.length > 1 ? "average" : "primary", placements: placements.length },
    v3,
    v3Evidence: compactEvidence(e),
    v3Run: stats,
  };
  const platformResults = v3.placements.map((p) => {
    const cats = [...p.platform, ...v3.strategy];
    const failedNames = [...p.technical.filter((t) => t.status === "fail").map((t) => t.name), ...cats.filter((k) => k.status === "assessed" && (k.level ?? 4) <= 1).map((k) => k.label)];
    return { platform: p.placement, score: p.readiness ?? 0, failedChecks: failedNames.length, failedNames, criteria: criteriaRows(cats), strategicScore: v3.strategyScore ?? 0, technicalScore: p.platformScore };
  });
  return {
    score: v3.readiness,
    failedChecks: mandatory + failingCategories.size,
    strategicScore: v3.strategyScore ?? 0,
    // Technical compliance is a per-placement gate in 3.0.0, not a score; platform suitability is read from analysis_meta.v3.
    technicalScore: null,
    width: e.file.width,
    height: e.file.height,
    durationSeconds: e.file.durationSeconds ?? undefined,
    criteria: platformResults[0]?.criteria ?? criteriaRows(v3.strategy),
    platformResults,
    findings,
    topFix: { title: top?.title ?? "No changes needed", clears: top?.category ? 1 : 0, criteria: top?.category ? [categoryDef(top.category).label] : [], body: top?.problem ?? "", timestamps: top?.timestamps ?? [], benefit: "", priority: top?.priority ?? "low" },
    assessment: v3.summary,
    fixPlan,
    beats: e.format === "video" ? e.beats : undefined,
    momentum: e.format === "video" ? e.momentum : undefined,
    frames: e.format === "video" ? images : undefined,
    contentHash,
    meta,
  };
}

// What the report needs to show the evidence (frames read, transcript, file facts), without the token counts or cache bookkeeping.
export type CompactEvidence = Pick<AssetEvidence, "problem" | "format" | "file" | "cards" | "speech" | "coverage" | "frames" | "understanding" | "moments" | "cuts" | "motionOnsetSeconds"> & { audioStatus: string | null };
export function compactEvidence(e: AssetEvidence): CompactEvidence {
  return { ...(e.problem ? { problem: e.problem } : {}), format: e.format, file: e.file, ...(e.cards ? { cards: e.cards } : {}), speech: e.speech, coverage: e.coverage, frames: e.frames, understanding: e.understanding, moments: e.moments, cuts: e.cuts, motionOnsetSeconds: e.motionOnsetSeconds, audioStatus: e.audio?.status ?? null };
}

export { CATEGORIES, assembleV3 };
