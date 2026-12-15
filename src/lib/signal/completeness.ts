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
  if (failed) reasons.push({ code: args.evidenceProblem === "no_frames" ? "no_frames" : "evidence_unreadable", text: "The creative's content could not be read from the frames, so it could not be assessed." });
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

// A library row, from the few fields read with it (no full assessment). A stored completeness wins; otherwise a 3.x row is judged from
// its stored coverage, creative-strategy score and what it advertises; a 2.x row is taken as scored (its report reads the full check).
export type RowCompletenessInput = { methodologyVersion?: string | null; stored?: unknown; v3Coverage?: unknown; v3StrategyScore?: unknown; v3Offering?: unknown; v3Present?: boolean };
export function completenessOfRow(r: RowCompletenessInput): Pick<Completeness, "state" | "scored"> {
  const s = r.stored as Partial<Completeness> | null | undefined;
  if (s && typeof s.state === "string" && ["complete", "limited", "incomplete", "failed"].includes(s.state)) return { state: s.state as CompletenessState, scored: s.state === "complete" || s.state === "limited" };
  const major = parseInt(String(r.methodologyVersion ?? "").split(".")[0] ?? "", 10);
  if (major >= 3 && r.v3Present) {
    const coverage = typeof r.v3Coverage === "number" ? r.v3Coverage : null;
    const critical = r.v3StrategyScore === null || r.v3StrategyScore === undefined || !(typeof r.v3Offering === "string" && r.v3Offering.trim());
    const state = stateFrom(coverage, critical, false);
    return { state, scored: state === "complete" || state === "limited" };
  }
  return { state: "complete", scored: true };
}

// Only analyses that carry a score: what every average, median, distribution, trend, percentile and ranking reads.
export function scoredOnly<T extends { completeness?: { scored: boolean } | null }>(items: T[]): T[] {
  return items.filter((x) => x.completeness?.scored !== false);
}
