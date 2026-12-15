import { describe, expect, it } from "vitest";
import type { Asset } from "@/app/signal/data";
import { ELIGIBILITY_COLUMNS, eligibilityFactsFromMeta, eligibilityFactsFromRow, readinessOf, resolveEligibility, scoredOnly, type EligibilityRow } from "./completeness";
import { averagesByFormat, currentCohort, health, scoreDistribution, uniqueCreatives } from "./dashboard";
import { applyLibraryFilter, parseLibraryFilter } from "./library-filter";
import { compare, compareSummary, type Side } from "./compare";
import { scoreModel } from "./score-model";
import { comparableByMethod, comparablePeers, medianOf, peersOf, percentileWithin } from "@/app/signal/live-data";
import { rankRound, roundCsv } from "./round-export";
import { hasEnoughPeers } from "@/app/signal/methodology";

// One eligibility decision for every surface (lib/signal/completeness.ts). These cases are shaped like the audited workspace's analyses
// (a static with a stored 100 and no strategy assessed, a video with a stored 71 whose product could not be established, a video with a
// stored 64 whose frames were never read) but are synthetic: nothing here reads or names a real analysis.

type Meta = Record<string, unknown>;
type V3Opts = { coverage?: number | null; strategyScore?: number | null; offering?: string | null; frames?: number | null; problem?: string; stored?: unknown; version?: string };

function v3Meta(o: V3Opts = {}): Meta {
  const version = o.version ?? "3.0.0";
  return {
    v3: { methodologyVersion: version, coverage: o.coverage === undefined ? 0.92 : o.coverage, strategyScore: o.strategyScore === undefined ? 70 : o.strategyScore, understanding: o.offering === null ? { offeringLabel: "" } : { offeringLabel: o.offering ?? "Whitening strips" } },
    ...(o.frames === null ? {} : { v3Evidence: { format: "video", frames: Array.from({ length: o.frames ?? 6 }, (_, i) => ({ t: i * 2, description: "frame" })), ...(o.problem ? { problem: o.problem } : {}) } }),
    ...(o.stored ? { completeness: o.stored } : {}),
  };
}

// What PostgREST returns for ELIGIBILITY_COLUMNS: `->` keeps JSON types, `->>` returns text (or null when the path is missing).
function rowFromMeta(status: string, methodology_version: string, meta: Meta): EligibilityRow {
  const v3 = meta.v3 as { methodologyVersion?: string; coverage?: number | null; strategyScore?: number | null; understanding?: { offeringLabel?: string } } | undefined;
  const ev = meta.v3Evidence as { format?: string; frames?: { t: number }[]; problem?: string } | undefined;
  const text = (v: unknown) => (v === undefined || v === null ? null : String(v));
  return {
    status,
    methodology_version,
    completeness: meta.completeness ?? null,
    v3Version: text(v3?.methodologyVersion),
    v3Coverage: v3?.coverage ?? null,
    v3StrategyScore: v3?.strategyScore ?? null,
    v3Offering: text(v3?.understanding?.offeringLabel),
    v3EvidenceFormat: text(ev?.format),
    v3FirstFrame: ev?.frames && ev.frames.length ? text(ev.frames[0].t) : null,
    v3EvidenceProblem: text(ev?.problem),
  };
}

// Both readings of the same stored analysis must reach the same decision: the library row and the full report.
function decide(status: string, version: string, meta: Meta) {
  const fromMeta = resolveEligibility(eligibilityFactsFromMeta({ status, methodology_version: version, analysis_meta: meta }));
  const fromRow = resolveEligibility(eligibilityFactsFromRow(rowFromMeta(status, version, meta)));
  expect(fromRow).toEqual(fromMeta);
  return fromMeta;
}

describe("one eligibility decision", () => {
  it("selects every fact it decides from in the shared columns", () => {
    for (const col of ["status", "methodology_version", "completeness", "v3Version", "v3Coverage", "v3StrategyScore", "v3Offering", "v3EvidenceFormat", "v3FirstFrame", "v3EvidenceProblem"]) expect(ELIGIBILITY_COLUMNS).toContain(col);
  });

  it("scores a genuinely complete video and a complete static", () => {
    expect(decide("done", "3.0.0", v3Meta())).toEqual({ state: "complete", scored: true });
    expect(decide("done", "3.0.1", v3Meta({ version: "3.0.1", frames: 1 }))).toEqual({ state: "complete", scored: true });
  });

  it("refuses a score to a static whose stored 100 rests on no strategy assessment", () => {
    expect(decide("done", "3.0.0", v3Meta({ strategyScore: null, coverage: 0.4 }))).toMatchObject({ scored: false });
  });

  it("refuses a score to a video whose stored 71 has no established product", () => {
    expect(decide("done", "3.0.0", v3Meta({ offering: null }))).toMatchObject({ state: "incomplete", scored: false });
  });

  it("refuses a score to a video whose stored 64 was reached without any frame being read, in the library and the report alike", () => {
    // The audited inconsistency: coverage, strategy and product all present, but the stored evidence holds no frame.
    expect(decide("done", "3.0.0", v3Meta({ coverage: 0.85, frames: 0 }))).toEqual({ state: "failed", scored: false });
  });

  it("treats a technical-only assessment and missing evidence for the whole creative as incomplete", () => {
    expect(decide("done", "3.0.0", v3Meta({ coverage: 0.3, strategyScore: null }))).toMatchObject({ scored: false });
    expect(decide("done", "3.0.0", v3Meta({ coverage: null, strategyScore: null, offering: null, frames: 0 }))).toMatchObject({ scored: false });
  });

  it("scores partial creative evidence as limited, and missing evidence for one category does not remove the score", () => {
    expect(decide("done", "3.0.0", v3Meta({ coverage: 0.7 }))).toEqual({ state: "limited", scored: true });
    expect(decide("done", "3.0.0", v3Meta({ coverage: 0.88 }))).toEqual({ state: "complete", scored: true });
  });

  it("honours a decision saved at analysis time only to make it stricter", () => {
    expect(decide("done", "3.0.1", v3Meta({ stored: { state: "failed", scored: false } }))).toMatchObject({ scored: false });
    expect(decide("done", "3.0.1", v3Meta({ coverage: 0.3, strategyScore: null, stored: { state: "complete", scored: true } }))).toMatchObject({ scored: false });
    expect(decide("done", "3.0.1", v3Meta({ problem: "few_frames" }))).toEqual({ state: "failed", scored: false });
  });

  it("does not make a legacy analysis incomplete for lacking fields a later version added", () => {
    expect(decide("done", "2.5.0", {})).toEqual({ state: "complete", scored: true });
    expect(decide("done", "1.0.0", {})).toEqual({ state: "complete", scored: true });
    // A 3.x analysis saved before the canonical assessment or the evidence were kept.
    expect(decide("done", "3.0.0", {})).toEqual({ state: "complete", scored: true });
    expect(decide("done", "3.0.0", v3Meta({ frames: null }))).toEqual({ state: "complete", scored: true });
    // A 2.x analysis whose saved completeness says it could not be scored.
    expect(decide("done", "2.5.0", { completeness: { state: "incomplete", scored: false } })).toMatchObject({ scored: false });
  });

  it("never scores an analysis that is still processing or failed to run, whatever number is stored", () => {
    expect(decide("processing", "3.0.0", v3Meta())).toEqual({ state: "processing", scored: false });
    expect(decide("failed", "3.0.0", v3Meta())).toEqual({ state: "failed_run", scored: false });
  });

  it("a stored number alone never establishes eligibility", () => {
    expect(readinessOf({ score: 100, completeness: { scored: false } })).toBeNull();
    expect(readinessOf({ score: null, completeness: { scored: true } })).toBeNull();
    expect(readinessOf({ score: 64 })).toBe(64);
  });
});

// ---------------------------------------------------------------------
// A workspace shaped like the audited one, end to end through the aggregates
// ---------------------------------------------------------------------

let n = 0;
function asset(format: Asset["format"], version: string, meta: Meta, stored: number, extra: Partial<Asset> = {}): Asset {
  n += 1;
  const e = resolveEligibility(eligibilityFactsFromMeta({ status: "done", methodology_version: version, analysis_meta: meta }));
  return {
    id: `a${n}`,
    filename: `creative-${n}.${format === "video" ? "mp4" : "png"}`,
    format,
    platforms: ["Meta Stories"],
    // What the data layer does: the stored number only when the analysis carries a score.
    score: e.scored ? stored : null,
    completeness: { state: e.state === "processing" || e.state === "failed_run" ? "failed" : e.state, scored: e.scored },
    failedChecks: 0,
    postedAt: "Dec 1",
    createdAtIso: new Date(Date.UTC(2026, 11, 1, 0, n)).toISOString(),
    clientId: "c1",
    campaign: null,
    methodologyVersion: version,
    contentHash: `h${n}`,
    criteria: [],
    ...extra,
  } as Asset;
}

function workspace() {
  n = 0;
  const videoScores = [52, 58, 60, 61, 63, 64, 65, 65, 66, 70, 72, 75, 78, 81];
  const videos = videoScores.map((s) => asset("video", "3.0.0", v3Meta(), s));
  const statics = [63, 74].map((s) => asset("static", "3.0.0", v3Meta(), s));
  const legacy = [asset("video", "2.5.0", {}, 88)];
  const incomplete = [
    asset("static", "3.0.0", v3Meta({ strategyScore: null, coverage: 0.4 }), 100),
    asset("video", "3.0.0", v3Meta({ offering: null }), 71),
    asset("video", "3.0.0", v3Meta({ coverage: 0.85, frames: 0 }), 64),
  ];
  return { all: [...videos, ...statics, ...legacy, ...incomplete], videoScores };
}

describe("aggregates use only analyses that carry a score", () => {
  it("reconciles counts, populations and the video median from the eligibility rules", () => {
    const { all, videoScores } = workspace();
    expect(all).toHaveLength(20);
    expect(all.filter((a) => a.score === null)).toHaveLength(3);
    const cohort = currentCohort(uniqueCreatives(all));
    expect(cohort.method).toBe("3.0.0");
    expect(cohort.assets.filter((a) => a.format === "video")).toHaveLength(14);
    expect(cohort.assets.filter((a) => a.format === "static")).toHaveLength(2);
    expect(scoredOnly(all).filter((a) => a.methodologyVersion !== cohort.method)).toHaveLength(1);
    const videoMedian = medianOf(comparableByMethod(scoredOnly(all)).filter((a) => a.format === "video").map((a) => a.score));
    expect(videoMedian).toBe(medianOf(videoScores));
    // The incomplete video's stored 64 and 71 never reach a population.
    expect(cohort.assets.some((a) => a.score === 71 || a.score === 100)).toBe(false);
  });

  it("dashboard health, distribution and per-format averages skip the incomplete ones", () => {
    const { all } = workspace();
    const h = health(all);
    expect(h.incomplete).toBe(3);
    expect(h.averageN).toBe(16);
    expect(scoreDistribution(all).reduce((t, b) => t + b.count, 0)).toBe(16);
    expect(averagesByFormat(all).find((f) => f.format === "static")).toMatchObject({ n: 2, average: 69 });
  });

  it("has no average or median when nothing is eligible, and no median for too few peers", () => {
    n = 0;
    const none = [asset("video", "3.0.0", v3Meta({ offering: null }), 71)];
    expect(health(none).average).toBeNull();
    expect(scoreDistribution(none).every((b) => b.count === 0)).toBe(true);
    // No median is shown without enough peers (every caller checks before it reads medianOf, which returns 0 for an empty list).
    expect(scoredOnly(none)).toHaveLength(0);
    expect(hasEnoughPeers(scoredOnly(none).length - 1)).toBe(false);
    expect(hasEnoughPeers(2 - 1)).toBe(false);
  });

  it("sorts and filters by readiness with incomplete analyses after every scored one and outside every band", () => {
    const { all } = workspace();
    const highest = applyLibraryFilter(all, parseLibraryFilter({ sort: "highest" }));
    expect(highest.slice(-3).every((a) => a.score === null)).toBe(true);
    const lowest = applyLibraryFilter(all, parseLibraryFilter({ sort: "lowest" }));
    expect(lowest.slice(-3).every((a) => a.score === null)).toBe(true);
    expect(applyLibraryFilter(all, parseLibraryFilter({ band: "ready" })).every((a) => a.score !== null && a.score >= 85)).toBe(true);
    expect(applyLibraryFilter(all, parseLibraryFilter({ band: "incomplete" }))).toHaveLength(3);
  });

  it("ranks a creative only among scored peers of the same client, method, objective and placements", () => {
    const { all } = workspace();
    const rows = scoredOnly(all).map((a) => ({ score: a.score, format: a.format, clientId: a.clientId, methodologyVersion: a.methodologyVersion, objective: null, platforms: a.platforms }));
    const peers = comparablePeers(rows, { clientId: "c1", methodologyVersion: "3.0.0", objective: null, platforms: ["Meta Stories"] }).filter((r) => r.format === "video");
    expect(peers).toHaveLength(14);
    expect(peersOf(rows, "c1", "2.5.0")).toHaveLength(1);
    expect(percentileWithin(81, "video", peers)).not.toBeNull();
  });

  it("never ranks or zeroes an incomplete analysis in the round export", () => {
    const ranked = rankRound([
      { filename: "b", clientName: null, campaign: null, format: "video", platforms: "Reels", score: 70, pass: 0, partial: 0, fail: 0, topFix: "", uploaded: "2026-12-01" },
      { filename: "a", clientName: null, campaign: null, format: "video", platforms: "Reels", score: null, pass: 0, partial: 0, fail: 0, topFix: "", uploaded: "2026-12-01" },
    ]);
    expect(ranked.map((r) => [r.filename, r.rank])).toEqual([["b", 1], ["a", null]]);
    expect(roundCsv(ranked)).toContain("Analysis incomplete");
    expect(roundCsv(ranked)).not.toMatch(/,0,0,0,0,/);
  });
});

describe("Compare reads the same decision", () => {
  const side = (id: string, score: number | null, extra: Partial<Side> = {}): Side => ({
    id, title: `Creative ${id}`, format: "video", score, methodologyVersion: "3.0.0", objective: "general", platforms: ["Meta Stories"], createdAtIso: "2026-12-01T00:00:00Z", revisionOf: null, assessments: [],
    model: scoreModel({ score, methodologyVersion: "2.5.0", assessments: [] }), ...extra,
  });

  it("gives no winner, difference or summary when one or both analyses are incomplete, and says why in plain words", () => {
    const one = compare(side("1", 70), side("2", null));
    expect(one.compatible).toBe(false);
    expect(one.delta).toBeNull();
    expect(one.leader).toBeNull();
    expect(compareSummary(one)).toBeNull();
    expect(one.incompatibilities[0].text).toBe("The analysis of Creative 2 is incomplete, so it has no readiness score to compare.");
    expect(one.incompatibilities[0].text).not.toMatch(/could be completed/);
    const both = compare(side("1", null), side("2", null));
    expect(both.incompatibilities[0].text).toBe("Both analyses are incomplete, so neither has a readiness score to compare.");
  });

  it("still refuses different formats and methods, and keeps similarly rated pairs neutral", () => {
    expect(compare(side("1", 70), side("2", 72, { format: "static" })).incompatibilities.map((x) => x.code)).toContain("format");
    expect(compare(side("1", 70), side("2", 72, { methodologyVersion: "2.5.0" })).incompatibilities.map((x) => x.code)).toContain("method");
    const close = compare(side("1", 76), side("2", 75));
    expect(close.compatible).toBe(true);
    expect(compareSummary(close)).toBe("These creatives are similarly rated.");
  });
});
