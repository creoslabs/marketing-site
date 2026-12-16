// Whether an analysis is supported well enough to carry a readiness score. One model for every surface: the report, the shared page,
// the PDF, the library, the dashboard, Insights, Benchmarks, Compare and the percentile all read it, so an analysis that could not be
// assessed is never shown, averaged, ranked or compared as though it had been.
//
//   complete    80% or more of the readiness weight that applies was assessed, and nothing critical is missing
//   limited     60-79% assessed: scored, with its limitations stated beside the score
//   incomplete  under 60%, or no creative-strategy category assessed, or what is advertised could not be established: no score
//   failed      the evidence itself could not be read (the model's description of the frames was empty or unusable): no score
//
// Coverage counts only what applies: a category set aside as not applicable does not lower it, and one that applied but could not be
// verified is never counted as met. The thresholds are starting values (owner brief 2026-12-15), to be validated with rated creative.
//
// Pure: no I/O. Works on stored analyses of every methodology without changing them.

import type { Assessment } from "@/app/signal/methodology";
import type { V3Assessment } from "./v3/types";

export const COMPLETENESS_THRESHOLDS = { standard: 0.8, limited: 0.6 } as const;
export const COMPLETENESS_VERSION = "1";

export type CompletenessState = "complete" | "limited" | "incomplete" | "failed";
export type ReasonCode = "no_strategy" | "low_coverage" | "limited_coverage" | "offering_unknown" | "evidence_unreadable" | "no_frames";
export type Completeness = {
  state: CompletenessState;
  // True when a readiness score may be shown (complete or limited).
  scored: boolean;
  coverage: number | null;
  strategyCoverage: number | null;
  platformCoverage: number | null;
  strategy: { assessed: number; applicable: number };
  reasons: { code: ReasonCode; text: string }[];
  // What could not be assessed, by name.
  missing: string[];
  // Whether running it again could plausibly help (a processing problem rather than the creative itself).
  recoverable: boolean;
  version: string;
};

export const COMPLETENESS_LABEL: Record<CompletenessState, string> = { complete: "Complete", limited: "Limited assessment", incomplete: "Analysis incomplete", failed: "Analysis incomplete" };

const pct = (x: number) => `${Math.round(x * 100)}%`;
function stateFrom(coverage: number | null, critical: boolean, failed: boolean, lowIsLimited = false): CompletenessState {
  if (failed) return "failed";
  if (critical) return "incomplete";
  if (coverage === null) return "incomplete";
  if (coverage < COMPLETENESS_THRESHOLDS.limited) return lowIsLimited ? "limited" : "incomplete";
  if (coverage < COMPLETENESS_THRESHOLDS.standard) return "limited";
  return "complete";
}

function build(args: { coverage: number | null; strategyCoverage: number | null; platformCoverage: number | null; strategy: { assessed: number; applicable: number }; offeringKnown: boolean; evidenceProblem: string | null; missing: string[]; lowIsLimited?: boolean }): Completeness {
  const reasons: Completeness["reasons"] = [];
  const failed = !!args.evidenceProblem;
  if (failed) reasons.push({ code: args.evidenceProblem === "no_frames" ? "no_frames" : "evidence_unreadable", text: "The sampled frames could not be read, so nothing visual was assessed. Anything below rests on the transcript and the file's own measurements." });
  if (args.strategy.applicable > 0 && args.strategy.assessed === 0) reasons.push({ code: "no_strategy", text: "None of the creative-strategy categories could be assessed." });
  if (!args.offeringKnown) reasons.push({ code: "offering_unknown", text: "What the creative advertises could not be established." });
  if (args.coverage !== null && args.coverage < COMPLETENESS_THRESHOLDS.limited) reasons.push({ code: "low_coverage", text: `Only ${pct(args.coverage)} of the readiness weight that applies could be assessed.` });
  else if (args.coverage !== null && args.coverage < COMPLETENESS_THRESHOLDS.standard) reasons.push({ code: "limited_coverage", text: `${pct(args.coverage)} of the readiness weight that applies could be assessed.` });
  const critical = reasons.some((r) => r.code === "no_strategy" || r.code === "offering_unknown");
  const state = stateFrom(args.coverage, critical, failed, args.lowIsLimited);
  return {
    state,
    scored: state === "complete" || state === "limited",
    coverage: args.coverage,
    strategyCoverage: args.strategyCoverage,
    platformCoverage: args.platformCoverage,
    strategy: args.strategy,
    reasons,
    missing: args.missing,
    // A processing problem, or no strategy judged from frames that were read, is worth running again; a creative that simply shows too
    // little is not.
    recoverable: failed || reasons.some((r) => r.code === "no_strategy"),
    version: COMPLETENESS_VERSION,
  };
}

// 3.x: from the stored canonical assessment, and whether the stored evidence was readable.
export function completenessOfV3(v3: V3Assessment, opts: { evidenceProblem?: string | null; framesRead?: number | null } = {}): Completeness {
  const share = (cats: { status: string; weight: number }[]) => {
    const applicable = cats.filter((k) => k.status !== "not_applicable");
    const total = applicable.reduce((a, k) => a + k.weight, 0);
    return total === 0 ? null : applicable.filter((k) => k.status === "assessed").reduce((a, k) => a + k.weight, 0) / total;
  };
  const strategyApplicable = v3.strategy.filter((k) => k.status !== "not_applicable");
  const platformShares = v3.placements.map((p) => share(p.platform)).filter((x): x is number => x !== null);
  const missing = [...new Set([...v3.strategy, ...v3.placements.flatMap((p) => p.platform)].filter((k) => k.status === "unverified").map((k) => k.label))];
  const evidenceProblem = opts.evidenceProblem ?? (opts.framesRead === 0 ? "no_frames" : null);
  return build({
    coverage: v3.coverage,
    strategyCoverage: share(v3.strategy),
    platformCoverage: platformShares.length ? Math.min(...platformShares) : null,
    strategy: { assessed: strategyApplicable.filter((k) => k.status === "assessed").length, applicable: strategyApplicable.length },
    offeringKnown: !!v3.understanding && !!(v3.understanding.offeringLabel || "").trim(),
    evidenceProblem,
    missing,
  });
}

// 2.x and 1.0: from the primary placement's assessment (its evidence completeness, recorded since 2.1.0).
export function completenessOfV2(a: Assessment | undefined): Completeness {
  if (!a) return build({ coverage: 1, strategyCoverage: null, platformCoverage: null, strategy: { assessed: 0, applicable: 0 }, offeringKnown: true, evidenceProblem: null, missing: [] });
  const applicable = a.strategic.filter((r) => r.status !== "na");
  const assessed = applicable.filter((r) => r.status === "strong" || r.status === "opportunity" || r.status === "weak");
  const w = (rs: typeof applicable) => rs.reduce((t, r) => t + (r.weight > 0 ? r.weight : 1), 0);
  const coverage = applicable.length ? w(assessed) / w(applicable) : null;
  return build({
    coverage,
    strategyCoverage: coverage,
    platformCoverage: null,
    strategy: { assessed: assessed.length, applicable: applicable.length },
    offeringKnown: true,
    evidenceProblem: null,
    missing: applicable.filter((r) => r.status === "unverified").map((r) => r.name),
    // 2.x judged every check in one answer that had to be whole (tool-input.ts); what it could not verify were individual timings.
    // Low coverage there is a limitation stated beside the score, not a missing assessment; nothing judged at all is still incomplete.
    lowIsLimited: true,
  });
}

// ---------------------------------------------------------------------
// The one eligibility decision
// ---------------------------------------------------------------------
//
// Whether an analysis carries a readiness score is decided here and nowhere else, from one small set of facts that can be read the
// same way from a database row (ELIGIBILITY_COLUMNS, for the library, dashboard, Insights, Benchmarks, Compare's options, percentiles,
// integrations and retries) or from a full analysis (eligibilityFactsFromMeta, for the report, Compare, shared report and PDF). The
// same facts always give the same answer, so no two surfaces can disagree.
//
// A stored number never establishes eligibility on its own. A historical analysis is not made incomplete because its record lacks a
// field a later version added: a 3.x analysis saved before the evidence was stored, or a 2.x/1.0 analysis, is judged on what it has.

export type EligibilityFacts = {
  status: string | null;
  methodologyVersion: string | null;
  // analysis_meta.completeness as saved (2.x analyses since the gate existed).
  stored: unknown;
  // 3.x only: from the stored canonical assessment and evidence. `present` false: no canonical assessment stored.
  v3: {
    present: boolean;
    coverage: number | null;
    strategyScored: boolean;
    offering: string | null;
    // Whether the evidence was stored at all, whether it holds any described frame, and the problem recorded with it.
    evidenceStored: boolean;
    framesPresent: boolean;
    evidenceProblem: string | null;
  };
};

export type Eligibility = {
  state: CompletenessState | "processing" | "failed_run";
  scored: boolean;
};

// The columns a row is read with so that eligibilityFactsFromRow can decide. JSON paths that are missing read as null.
export const ELIGIBILITY_META_COLUMNS =
  "completeness:analysis_meta->completeness, v3Version:analysis_meta->v3->>methodologyVersion, v3Coverage:analysis_meta->v3->coverage, v3StrategyScore:analysis_meta->v3->strategyScore, v3Offering:analysis_meta->v3->understanding->>offeringLabel, v3EvidenceFormat:analysis_meta->v3Evidence->>format, v3FirstFrame:analysis_meta->v3Evidence->frames->0->>t, v3EvidenceProblem:analysis_meta->v3Evidence->>problem, recoveries:analysis_meta->>recoveries";
export const ELIGIBILITY_COLUMNS = `status, methodology_version, ${ELIGIBILITY_META_COLUMNS}`;

export type EligibilityRow = { status?: unknown; methodology_version?: unknown; completeness?: unknown; v3Version?: unknown; v3Coverage?: unknown; v3StrategyScore?: unknown; v3Offering?: unknown; v3EvidenceFormat?: unknown; v3FirstFrame?: unknown; v3EvidenceProblem?: unknown; recoveries?: unknown };

const strOrNull = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const numOrNull = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : null);

export function eligibilityFactsFromRow(r: EligibilityRow): EligibilityFacts {
  return {
    status: strOrNull(r.status),
    methodologyVersion: strOrNull(r.methodology_version),
    stored: r.completeness ?? null,
    v3: {
      present: !!strOrNull(r.v3Version),
      coverage: numOrNull(r.v3Coverage),
      strategyScored: numOrNull(r.v3StrategyScore) !== null,
      offering: strOrNull(r.v3Offering),
      evidenceStored: !!strOrNull(r.v3EvidenceFormat),
      framesPresent: r.v3FirstFrame !== null && r.v3FirstFrame !== undefined,
      evidenceProblem: strOrNull(r.v3EvidenceProblem),
    },
  };
}

// The same facts from a full analysis row's analysis_meta (the report, Compare, the shared page, the PDF).
export function eligibilityFactsFromMeta(row: { status?: unknown; methodology_version?: unknown; analysis_meta?: unknown }): EligibilityFacts {
  const m = (row.analysis_meta ?? {}) as { completeness?: unknown; v3?: { methodologyVersion?: unknown; coverage?: unknown; strategyScore?: unknown; understanding?: { offeringLabel?: unknown } | null } | null; v3Evidence?: { format?: unknown; frames?: unknown[]; problem?: unknown } | null };
  const frames = Array.isArray(m.v3Evidence?.frames) ? m.v3Evidence!.frames! : null;
  return eligibilityFactsFromRow({
    status: row.status,
    methodology_version: row.methodology_version,
    completeness: m.completeness,
    v3Version: m.v3?.methodologyVersion,
    v3Coverage: m.v3?.coverage,
    v3StrategyScore: m.v3?.strategyScore ?? null,
    v3Offering: m.v3?.understanding?.offeringLabel,
    v3EvidenceFormat: m.v3Evidence?.format,
    // The library reads the same fact as analysis_meta->v3Evidence->frames->0->>t, which is null when the first frame has no time; read
    // the same way here, so the library and the report can never disagree on whether an analysis is scored.
    v3FirstFrame: frames && frames.length ? ((frames[0] as { t?: unknown })?.t ?? null) : null,
    v3EvidenceProblem: m.v3Evidence?.problem,
  });
}

export function resolveEligibility(f: EligibilityFacts): Eligibility {
  if (f.status === "processing") return { state: "processing", scored: false };
  if (f.status === "failed") return { state: "failed_run", scored: false };
  const major = parseInt(String(f.methodologyVersion ?? "").split(".")[0] ?? "", 10);
  if (major >= 3 && f.v3.present) {
    // Evidence stored but unreadable or empty: the creative was never read.
    const failed = !!f.v3.evidenceProblem || (f.v3.evidenceStored && !f.v3.framesPresent);
    const critical = !f.v3.strategyScored || !f.v3.offering;
    const computed = stateFrom(f.v3.coverage, critical, failed);
    // The decision saved when the analysis ran (it saw the model's evidence problem, which older records do not keep) can only make
    // the state stricter, never lift an analysis into a score.
    const saved = savedState(f.stored);
    const state = saved && RANK[saved] > RANK[computed] ? saved : computed;
    return { state, scored: state === "complete" || state === "limited" };
  }
  // 2.x and 1.0 (and a 3.x analysis saved without its canonical assessment): the saved completeness when there is one, otherwise
  // scored. Their stored judgement had to be whole to be saved (tool-input.ts).
  const saved = savedState(f.stored);
  if (saved) return { state: saved, scored: saved === "complete" || saved === "limited" };
  return { state: "complete", scored: true };
}

const RANK: Record<CompletenessState, number> = { complete: 0, limited: 1, incomplete: 2, failed: 3 };
function savedState(stored: unknown): CompletenessState | null {
  const s = stored as Partial<Completeness> | null | undefined;
  return s && typeof s.state === "string" && s.state in RANK ? (s.state as CompletenessState) : null;
}

// Kept for the callers that pass the older shape; decided by resolveEligibility.
export type RowCompletenessInput = { methodologyVersion?: string | null; stored?: unknown; v3Coverage?: unknown; v3StrategyScore?: unknown; v3Offering?: unknown; v3Present?: boolean };
export function completenessOfRow(r: RowCompletenessInput & EligibilityRow): Pick<Completeness, "state" | "scored"> {
  const e = resolveEligibility(eligibilityFactsFromRow({ ...r, methodology_version: r.methodology_version ?? r.methodologyVersion, completeness: r.completeness ?? r.stored, v3Version: r.v3Version ?? (r.v3Present ? r.methodologyVersion : null) }));
  return { state: e.state === "processing" || e.state === "failed_run" ? "failed" : e.state, scored: e.scored };
}

// Only analyses that carry a score: what every average, median, distribution, trend, percentile and ranking reads.
export type Scored<T> = T & { score: number };
export function isScoredItem<T extends { score?: number | null; completeness?: { scored: boolean } | null }>(x: T): x is Scored<T> {
  return x.completeness?.scored !== false && typeof x.score === "number" && Number.isFinite(x.score);
}
export function scoredOnly<T extends { score?: number | null; completeness?: { scored: boolean } | null }>(items: T[]): Scored<T>[] {
  return items.filter(isScoredItem);
}
// The readiness score to show for an analysis, or null: the stored number only when the analysis carries a score.
export function readinessOf(x: { score?: number | null; completeness?: { scored: boolean } | null }): number | null {
  return isScoredItem(x) ? x.score : null;
}

// ---------------------------------------------------------------------
// What evidence an analysis had: one answer for every surface
// ---------------------------------------------------------------------

// Each finding needs a source that can support it: the file's own measurements (size, shape, length), the sampled frames (anything on
// screen: text, product, framing, pacing between shots), the transcript (anything said) and the audio track. The report, the brief, the
// timeline, the labels, the PDF and Insights read this one answer instead of deciding it again.
export type Availability = { file: boolean; duration: boolean; frames: boolean; transcript: boolean; audio: boolean };

export function availabilityOf(args: { completeness: Pick<Completeness, "reasons"> | null | undefined; width?: number | null; height?: number | null; durationSeconds?: number | null; isVideo: boolean; transcriptLines: number; silentFile: boolean }): Availability {
  const framesUnread = (args.completeness?.reasons ?? []).some((r) => r.code === "no_frames" || r.code === "evidence_unreadable");
  return {
    file: !!(args.width && args.height),
    duration: !args.isVideo || !!(args.durationSeconds && args.durationSeconds > 0),
    frames: !framesUnread,
    transcript: args.transcriptLines > 0,
    audio: args.isVideo && !args.silentFile,
  };
}

// Whether a completeness record says the frames were read. The same rule as availabilityOf, for callers holding only the record.
export const framesWereRead = (c: Pick<Completeness, "reasons"> | null | undefined) => !(c?.reasons ?? []).some((r) => r.code === "no_frames" || r.code === "evidence_unreadable");

// What a person can do to get a score for an analysis that has none (SIG-029), decided from what Signal actually kept, so the library
// and the report say the same thing. "retry": it can be read again without the file (a static's or carousel's original is kept; a
// methodology-3 video keeps its frames, transcript and measurements), it failed for a reason another attempt can fix, and it has had
// fewer than two manual retries (recover-run.ts MAX_RECOVERIES). "reupload": none of that holds, so only a new upload can help.
export const RECOVERY_LIMIT = 2;
export function recoveryAction(args: { scored: boolean; format: unknown; methodologyVersion: unknown; completeness: unknown; evidenceProblem: unknown; recoveries: unknown }): "retry" | "reupload" | null {
  if (args.scored) return null;
  if ((Number(args.recoveries ?? 0) || 0) >= RECOVERY_LIMIT) return "reupload";
  const c = args.completeness as { recoverable?: unknown } | null | undefined;
  const recoverable = c?.recoverable === true || (typeof args.evidenceProblem === "string" && args.evidenceProblem.length > 0);
  if (!recoverable) return "reupload";
  if (args.format === "video" && !String(args.methodologyVersion ?? "").startsWith("3")) return "reupload";
  return "retry";
}
