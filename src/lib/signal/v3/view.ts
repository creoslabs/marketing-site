// Methodology 3.0.0, read side: the stored canonical assessment (analysis_meta.v3) turned into what every surface already renders.
//
// The report, shared report, PDF, Compare and Insights read an AssetDetail: Assessment per placement, an executive summary and
// recommendations. For a 3.0.0 analysis those are projections of ONE stored object, so no surface can compute a different answer:
//   - each category becomes a strategic result named by its label, its status from its rubric level
//   - each placement's readiness, the creative strategy score and the technical results are the stored ones
//   - findings become recommendations in their class
// and the canonical object travels alongside (AssetDetail.v3) for the parts of the report that show 3.0.0's own structure.
//
// Client-safe: no I/O, no node modules.

import type { Platform } from "@/app/signal/data";
import { readinessTier, type Assessment, type Category, type ExecSummary, type Objective, type StrategicResult, type StrategicStatus } from "@/app/signal/methodology";
import type { EvidenceSource, Recommendation } from "@/app/signal/presentation";
import { categoryDef, isV3, LEVEL_LABEL, type CategoryId } from "./config";
import type { SpeechSegment } from "./evidence";
import type { CategoryResult, FindingV3, V3Assessment } from "./types";
import { firstSentence as firstSentenceOf } from "./text";
import { humaniseRefs } from "../rec-refine";
import { reconcileStoredTechnical, technicalStatusOf } from "./technical";

export type V3Detail = {
  assessment: V3Assessment;
  // What was said, with timestamps, for the evidence timeline. Empty when speech was not transcribed.
  transcript: SpeechSegment[];
  speechNote: string | null;
  // Set when today's re-derivation of the stored evidence and judgements gives a different readiness (it never replaces the stored one).
  derivedReadiness: number | null;
  // The file as measured (ffprobe / sharp), and each moment's first appearance kept apart by how it was observed: in a sampled frame or
  // in the transcript. Absent on analyses that did not store them.
  file?: { width: number; height: number; durationSeconds: number | null; sizeBytes: number | null; container: string | null; videoCodec: string | null; audioCodec: string | null; frameRate: number | null; bitrateKbps: number | null } | null;
  // heardAt is the first word's time when word timing exists; otherwise the start of the line it was heard in, and `heardWithin` gives
  // that line's span so the time is shown as approximate, never as a precise moment.
  moments?: { key: string; label: string; seenAt: number | null; heardAt: number | null; heardWithin?: { start: number; end: number } | null; what: string }[];
};

const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, "");
// The first word (or two-word run) that spells a name, ignoring spacing and case ("Hi Smile", "HiSmile").
export function firstWordTime(words: { start: number; word: string }[], name: string | null | undefined): number | null {
  const target = norm(name ?? "");
  if (target.length < 3) return null;
  for (let i = 0; i < words.length; i++) {
    const one = norm(words[i].word);
    const two = i + 1 < words.length ? one + norm(words[i + 1].word) : one;
    if (one === target || two === target || (one.length >= 4 && target.startsWith(one) && two === target)) return words[i].start;
  }
  return null;
}

// The recorded box behind an evidence id on a still image: a piece of on-screen text (T@0#n) or nothing. Frames and moments have no box.
export function boxLookupOf(raw: unknown): BoxLookup {
  const frames = ((raw ?? {}) as { frames?: { t: number; text?: { text?: string; role?: string; box?: { x: number; y: number; w: number; h: number } }[] }[] }).frames ?? [];
  return (id: string) => {
    const m = id.match(/^T@(\d+)#(\d+)$/);
    if (!m) return null;
    const block = frames.find((f) => f.t === Number(m[1]))?.text?.[Number(m[2]) - 1];
    const b = block?.box;
    if (!b || ![b.x, b.y, b.w, b.h].every((n) => typeof n === "number" && Number.isFinite(n)) || b.w <= 0 || b.h <= 0) return null;
    return { top: b.y, left: b.x, width: b.w, height: b.h, label: block?.text ? `the ${block.role ?? "text"} “${block.text.slice(0, 40)}”` : "the text" };
  };
}

// Reads the stored evidence's file facts and moments for the report. Tolerant of anything missing.
export function evidenceExtrasOf(raw: unknown, labels: Record<string, string>): Pick<V3Detail, "file" | "moments"> {
  const e = (raw ?? {}) as { file?: V3Detail["file"]; moments?: Record<string, { frameT?: number | null; speechAt?: number | null; what?: string } | undefined>; speech?: { status?: string; segments?: { start: number; end: number }[]; words?: { start: number; word: string }[] }; understanding?: { brandName?: string | null; offeringLabel?: string } | null };
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const segments = Array.isArray(e.speech?.segments) ? e.speech!.segments : [];
  const words = Array.isArray(e.speech?.words) ? e.speech!.words : [];
  // A mention timed by its word where possible (brand by its name, product by its label); otherwise the line it falls in.
  const named: Record<string, string | null | undefined> = { firstBrand: e.understanding?.brandName, firstProduct: e.understanding?.offeringLabel };
  const heard = (key: string, at: number | null): { at: number | null; within: { start: number; end: number } | null } => {
    if (at === null) return { at, within: null };
    const exact = words.length ? firstWordTime(words, named[key]) : null;
    if (exact !== null) return { at: exact, within: null };
    const seg = segments.find((s) => at >= s.start - 0.05 && at <= s.end);
    return { at, within: seg && seg.end - seg.start > 1.5 ? { start: seg.start, end: seg.end } : null };
  };
  const file = e.file && typeof e.file.width === "number" ? { width: e.file.width, height: e.file.height, durationSeconds: num(e.file.durationSeconds), sizeBytes: num(e.file.sizeBytes), container: e.file.container ?? null, videoCodec: e.file.videoCodec ?? null, audioCodec: e.file.audioCodec ?? null, frameRate: num(e.file.frameRate), bitrateKbps: num(e.file.bitrateKbps) } : null;
  const moments = e.moments
    ? Object.entries(labels).map(([key, label]) => {
        const h = heard(key, num(e.moments?.[key]?.speechAt));
        return { key, label, seenAt: num(e.moments?.[key]?.frameT), heardAt: h.at, heardWithin: h.within, what: humaniseRefs(e.moments?.[key]?.what ?? "") };
      })
    : [];
  return { file, moments };
}

// Accepts what was stored only if it is a 3.x assessment with the parts every reader relies on.
export function readStoredV3(raw: unknown): V3Assessment | null {
  if (!raw || typeof raw !== "object") return null;
  const v = raw as V3Assessment;
  if (!isV3(v.methodologyVersion) || !Array.isArray(v.placements) || !Array.isArray(v.strategy) || !Array.isArray(v.findings) || typeof v.readiness !== "number") return null;
  // Technical states are read under today's rules (technical.ts reconcileStoredTechnical); they never changed the stored score.
  const placements = v.placements.map((p) => {
    const technical = reconcileStoredTechnical(p.placement, Array.isArray(p.technical) ? p.technical : []);
    return { ...p, technical, technicalStatus: technicalStatusOf(technical) };
  });
  return {
    ...v,
    placements,
    technical: {
      ready: placements.filter((p) => p.technicalStatus === "ready").map((p) => p.placement),
      notReady: placements.filter((p) => p.technicalStatus === "not_ready").map((p) => p.placement),
      unverified: placements.filter((p) => p.technicalStatus === "unverified").map((p) => p.placement),
    },
  };
}

export function transcriptOf(raw: unknown): { segments: SpeechSegment[]; note: string | null } {
  const s = (raw as { speech?: { status?: string; segments?: unknown; reason?: string } } | null)?.speech;
  if (s?.status === "transcribed" && Array.isArray(s.segments)) return { segments: (s.segments as SpeechSegment[]).filter((x) => typeof x?.start === "number" && typeof x?.text === "string"), note: null };
  if (s?.status === "no_speech") return { segments: [], note: "No speech was detected." };
  return { segments: [], note: typeof s?.reason === "string" ? s.reason : null };
}

// Where a 3.0.0 category sits among the 2.x display groups, so parts of the report that group by them keep working.
const DISPLAY_GROUP: Record<CategoryId, Category> = {
  opening_window: "Hook",
  framing_safe_zones: "Platform fit",
  text_legibility: "Craft",
  sound_experience: "Sound-off",
  pacing_duration: "Pacing",
  platform_native: "Platform fit",
  hook: "Hook",
  message_clarity: "Message",
  value_proposition: "Message",
  product_brand: "Product",
  audience_relevance: "Message",
  credibility: "Message",
  cta_objective: "Message",
  narrative: "Pacing",
};

function statusOf(k: CategoryResult): StrategicStatus {
  if (k.status === "not_applicable") return "na";
  if (k.status === "unverified" || k.level === null) return "unverified";
  return k.level >= 3 ? "strong" : k.level === 2 ? "opportunity" : "weak";
}

function evidenceLine(k: CategoryResult): string {
  if (k.status !== "assessed") return humaniseRefs(k.reason ?? "");
  return humaniseRefs(`${LEVEL_LABEL[k.level!]}. ${[k.observation, k.rationale].filter(Boolean).join(" ")}`.trim());
}

function asStrategic(k: CategoryResult): StrategicResult {
  const def = categoryDef(k.id);
  return {
    kind: "strategic",
    name: k.label,
    status: statusOf(k),
    category: DISPLAY_GROUP[k.id],
    evidence: evidenceLine(k),
    source: k.source === "rubric" ? "ai" : k.source === "measured" ? "measured" : "guideline",
    tier: def.component === "platform" ? 1 : 2,
    weight: k.effectiveWeight,
  };
}

// One Assessment per placement, in the order the asset lists its placements.
export function v3Assessments(v3: V3Assessment, platforms: Platform[]): Assessment[] {
  const order = platforms.filter((p) => v3.placements.some((x) => x.placement === p));
  const list = order.length ? order.map((p) => v3.placements.find((x) => x.placement === p)!) : v3.placements;
  return list.map((p) => {
    const strategic = [...p.platform, ...v3.strategy].map(asStrategic);
    const evaluated = p.technical.filter((t) => t.status === "pass" || t.status === "fail");
    const assessed = strategic.filter((r) => r.status === "strong" || r.status === "opportunity" || r.status === "weak").length;
    const unverified = strategic.filter((r) => r.status === "unverified").length;
    const reasons = [...p.reasons, ...v3.reasons.filter((r) => !p.reasons.includes(r))];
    return {
      platform: p.placement,
      objective: v3.objective,
      methodologyVersion: v3.methodologyVersion,
      technical: p.technical,
      strategic,
      strategicScore: v3.strategyScore ?? 0,
      technicalPassRate: evaluated.length ? Math.round((evaluated.filter((t) => t.status === "pass").length / evaluated.length) * 100) : null,
      readiness: p.readiness ?? v3.readiness,
      evidence: {
        assessed,
        unverified,
        notApplicable: strategic.filter((r) => r.status === "na").length,
        completeness: p.coverage,
        insufficient: reasons.length > 0,
        provisional: p.provisional || v3.provisional,
        reasons,
      },
    };
  });
}

// Model text up to its first full sentence (./text.ts), with its own closing punctuation.
const firstSentence = (t: string) => firstSentenceOf(t, /(?<=[.!?])\s+/).slice(0, 180);

export function v3Exec(v3: V3Assessment, storedScore: number): ExecSummary {
  const cats = [...v3.strategy, ...(v3.placements[0]?.platform ?? [])];
  const strengths = cats.filter((k) => k.status === "assessed" && (k.level ?? 0) >= 3).sort((a, b) => b.effectiveWeight * (b.points ?? 0) - a.effectiveWeight * (a.points ?? 0)).slice(0, 3).map((k) => ({ name: k.label, detail: firstSentence(humaniseRefs(k.rationale || k.observation)) }));
  const actionable = v3.findings.filter((f) => f.class !== "alternative");
  const mandatory = v3.findings.filter((f) => f.class === "mandatory").length;
  const tier = readinessTier(storedScore);
  const fallback = `${tier}. ${mandatory > 0 ? `${mandatory} mandatory publishing issue${mandatory === 1 ? "" : "s"} to resolve` : "No mandatory publishing issues"}${actionable.length > mandatory ? `, and ${actionable.length - mandatory} improvement${actionable.length - mandatory === 1 ? "" : "s"} to consider` : ""}.`;
  return {
    readiness: storedScore,
    tier,
    assessment: humaniseRefs(v3.summary.trim()) || fallback,
    strengths,
    priorities: actionable.slice(0, 3).map((f) => ({ name: f.title, detail: firstSentence(f.problem) })),
    highestImpact: actionable[0]?.title ?? "No changes needed",
    criticalIssues: mandatory,
    opportunities: actionable.length - mandatory,
    unverified: cats.filter((k) => k.status === "unverified").length + (v3.placements[0]?.technical.filter((t) => t.status === "unverified").length ?? 0),
    objective: v3.objective,
    methodologyVersion: v3.methodologyVersion,
    provisional: v3.provisional,
    evidenceNote: v3.provisional && v3.reasons.length ? `${v3.reasons.map((r, i) => (i === 0 ? r.charAt(0).toUpperCase() + r.slice(1) : r)).join("; ")}. The score is provisional and rests on too little evidence to be relied on.` : null,
  };
}

const SOURCE: Record<FindingV3["source"], EvidenceSource> = { model: "ai", measured: "measured", requirement: "requirement" };

export type BoxLookup = (evidenceId: string) => { top: number; left: number; width: number; height: number; label: string } | null;
export function v3Recommendations(v3: V3Assessment, objective: Objective | null, frameTimes: number[] = [], boxOf?: BoxLookup): Recommendation[] {
  const nearest = (t: number | undefined) => (t == null || frameTimes.length === 0 ? null : frameTimes.reduce((best, x) => (Math.abs(x - t) < Math.abs(best - t) ? x : best), frameTimes[0]));
  return v3.findings
    .filter((f) => f.class !== "alternative")
    .map((f, i) => {
      const label = f.category ? categoryDef(f.category).label : (f.requirement ?? "Technical requirement");
      return {
        id: `v3-${f.id}`,
        type: f.category || f.requirement ? "scored" : "refinement",
        kind: f.class === "mandatory" ? "technical" : i === 0 ? "top" : "edit",
        title: f.title,
        priority: f.priority,
        timestamps: f.timestamps,
        frameT: nearest(f.timestamps[0]),
        primaryTimestamps: f.timestamps.slice(0, 1),
        supportingTimestamps: f.timestamps.slice(1),
        summary: f.problem,
        issue: f.problem,
        actions: [{ id: `v3-${f.id}-a`, text: f.edit, timestamps: f.timestamps, criteria: [label], source: f.source === "model" ? "model" : "standard" }],
        edit: f.edit,
        benefit: "",
        criteria: [label],
        criteriaRaw: [label],
        evidence: [SOURCE[f.source]],
        evidenceRefs: f.evidence.map((ev) => ({ criterion: label, label, evidence: ev })),
        placements: f.placements,
        objective: objective ?? null,
        review: [],
        findingClass: f.class,
        impact: f.impact,
        region: boxOf ? (f.evidenceIds.map(boxOf).find(Boolean) ?? null) : null,
      } satisfies Recommendation;
    });
}

export function v3TestIdeas(v3: V3Assessment): string[] {
  return v3.findings.filter((f) => f.class === "alternative").map((f) => f.edit);
}

// The headline numbers as a reader shows them: creative readiness and its two components, and the technical gate.
export type V3Headline = {
  readiness: number;
  platformScore: number | null;
  strategyScore: number | null;
  technical: { ready: number; notReady: number; unverified: number; total: number };
  range: V3Assessment["range"];
  provisional: boolean;
};
export function v3Headline(v3: V3Assessment, storedScore?: number): V3Headline {
  return {
    readiness: storedScore ?? v3.readiness,
    platformScore: v3.platformScore,
    strategyScore: v3.strategyScore,
    technical: { ready: v3.technical.ready.length, notReady: v3.technical.notReady.length, unverified: v3.technical.unverified.length, total: v3.placements.length },
    range: v3.range,
    provisional: v3.provisional,
  };
}
