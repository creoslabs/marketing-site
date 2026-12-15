// One canonical reading of a creative's score, for every surface that shows more than the headline number.
//
// The headline readiness is always the score stored with the analysis. What this adds is everything that explains it, computed once
// and the same way for every reader (the report's "How this score is calculated", Compare, the PDF):
//   - the components the readiness is made of, with their weights (2.x: best practice 75% and technical 25%; 3.0.0: platform suitability
//     40% and creative strategy 60%)
//   - every placement's own readiness and components
//   - category scores over the SAME scope as the headline: a creative-level category once, a placement-specific one averaged over the
//     placements the headline averages, so a category bar can never come from one placement while the headline comes from three
//   - what was excluded (not applicable) or could not be verified, with the reason
//   - the technical status, kept apart from creative readiness
//
// Pure: no I/O. It reads the Assessments (2.x, re-derived with the stored version's rules) and, for 3.0.0, the stored canonical object.

import { PLATFORM_LABEL, type Platform } from "@/app/signal/data";
import { categoryLabel } from "@/app/signal/presentation";
import {
  CATEGORIES as V2_CATEGORIES, OBJECTIVE_WEIGHTS, objectiveLabel, PLACEMENTS_SINCE, STRATEGIC_WEIGHT, TECHNICAL_WEIGHT, versionAtLeast,
  type Assessment, type Objective, type StrategicStatus,
} from "@/app/signal/methodology";
import { displayName } from "@/app/signal/labels";
import { CATEGORIES as V3_CATEGORIES, COMPONENT_LABEL, COMPONENT_WEIGHTS, isV3 } from "./v3/config";
import type { V3Assessment } from "./v3/types";

export type ScoreScope = "creative" | "placements" | "placement";

export type ScoreCategory = {
  key: string;
  label: string;
  // 0-100 over the scope, or null when nothing in it could be assessed.
  score: number | null;
  scope: ScoreScope;
  component: string;
  // Each placement's own score, for a placement-specific category. Empty for a creative-level one.
  byPlacement: { platform: Platform; label: string; score: number | null }[];
  // Its weight, in percent, as it actually counted once excluded categories were set aside (null when not known). `weightBasis` says of
  // what: 3.x stores each category's share of overall readiness; 2.x weights are shares of the best-practice part.
  weight: number | null;
  weightBasis: "readiness" | "component";
};

export type ScoreComponent = { key: string; label: string; score: number | null; weight: number; scope: ScoreScope };

export type TechnicalState = "met" | "not_met" | "partly_verified" | "unverified" | "none";
export const TECHNICAL_STATE_LABEL: Record<TechnicalState, string> = {
  met: "Requirements met",
  not_met: "Requirement not met",
  partly_verified: "Partly verified",
  unverified: "Unable to verify",
  none: "No requirements checked",
};

export type PlacementScore = {
  platform: Platform;
  label: string;
  readiness: number;
  components: { key: string; score: number | null }[];
  technical: { state: TechnicalState; met: number; failed: number; unverified: number };
};

export type ScoreModel = {
  methodologyVersion: string;
  objective: Objective;
  // Null when the analysis does not carry a readiness score (lib/signal/completeness.ts).
  readiness: number | null;
  // "average": the headline is the mean of the placements' readiness. "primary": the first placement's own score (before 2.3.0).
  basis: "average" | "primary";
  placements: PlacementScore[];
  components: ScoreComponent[];
  categories: ScoreCategory[];
  excluded: { name: string; reason: string }[];
  unverified: { name: string; reason: string }[];
  technical: { state: TechnicalState; met: number; failed: number; unverified: number; affectsScore: boolean };
  // The headline recomputed from the components shown, to show the explanation adds up (null when it cannot be recomputed).
  recomputed: number | null;
  // Set when today's reading of the stored evidence differs from the stored score.
  derived: number | null;
};

const POINTS: Record<StrategicStatus, number | null> = { strong: 1, opportunity: 0.5, weak: 0, na: null, unverified: null };
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const round = (x: number | null) => (x == null ? null : Math.round(x));

function technicalOf(a: { technical: Assessment["technical"] }): PlacementScore["technical"] {
  const met = a.technical.filter((t) => t.status === "pass").length;
  const failed = a.technical.filter((t) => t.status === "fail").length;
  const unverified = a.technical.filter((t) => t.status === "unverified").length;
  // A placement is only "met" when every applicable requirement was verified. One pass beside unverified checks is "partly verified".
  const state: TechnicalState = failed > 0 ? "not_met" : met > 0 && unverified === 0 ? "met" : met > 0 ? "partly_verified" : unverified > 0 ? "unverified" : "none";
  return { state, met, failed, unverified };
}
function rollUp(parts: PlacementScore["technical"][]): Omit<ScoreModel["technical"], "affectsScore"> {
  const met = parts.reduce((t, p) => t + p.met, 0);
  const failed = parts.reduce((t, p) => t + p.failed, 0);
  const unverified = parts.reduce((t, p) => t + p.unverified, 0);
  const state: TechnicalState = failed > 0 ? "not_met" : met > 0 && unverified === 0 ? "met" : met > 0 ? "partly_verified" : unverified > 0 ? "unverified" : "none";
  return { state, met, failed, unverified };
}

// A 2.x display category's score for one placement: the weighted mean of its assessed checks (the same weights the strategic score uses).
function v2CategoryScore(a: Assessment, category: string): number | null {
  let total = 0;
  let weight = 0;
  for (const r of a.strategic) {
    if (r.category !== category) continue;
    const p = POINTS[r.status];
    if (p === null) continue;
    const w = r.weight > 0 ? r.weight : 1;
    total += p * w;
    weight += w;
  }
  return weight === 0 ? null : (total / weight) * 100;
}

function fromV2(input: ModelInput): ScoreModel {
  const { assessments } = input;
  const version = input.methodologyVersion;
  const averaged = versionAtLeast(version, PLACEMENTS_SINCE) && assessments.length > 1;
  const scope = averaged ? assessments : assessments.slice(0, 1);
  const placements: PlacementScore[] = assessments.map((a) => ({
    platform: a.platform,
    label: PLATFORM_LABEL[a.platform] ?? a.platform,
    readiness: a.readiness,
    components: [{ key: "best_practice", score: a.strategicScore }, { key: "technical", score: a.technicalPassRate }],
    technical: technicalOf(a),
  }));
  const objective = (assessments[0]?.objective ?? "general") as Objective;
  const weights = OBJECTIVE_WEIGHTS[objective] ?? OBJECTIVE_WEIGHTS.general;
  const assessedCats = V2_CATEGORIES.filter((c) => scope.some((a) => v2CategoryScore(a, c) != null));
  const weightTotal = assessedCats.reduce((t, c) => t + weights[c], 0);
  const categories: ScoreCategory[] = V2_CATEGORIES.map((c) => {
    const byPlacement = scope.map((a) => ({ platform: a.platform, label: PLATFORM_LABEL[a.platform] ?? a.platform, score: round(v2CategoryScore(a, c)) }));
    const vals = byPlacement.map((p) => p.score).filter((x): x is number => x != null);
    return { key: c, label: categoryLabel(c), score: round(mean(vals)), scope: (scope.length > 1 ? "placements" : "placement") as ScoreScope, component: "best_practice", byPlacement: scope.length > 1 ? byPlacement : [], weight: vals.length && weightTotal ? Math.round((weights[c] / weightTotal) * 100) : null, weightBasis: "component" as const };
  }).filter((c) => c.score != null);
  const strategic = round(mean(scope.map((a) => a.strategicScore)));
  const techVals = scope.map((a) => a.technicalPassRate).filter((t): t is number => t != null);
  const technical = round(mean(techVals));
  const recomputedParts = scope.map((a) => (a.technicalPassRate == null ? a.strategicScore : Math.round(a.strategicScore * STRATEGIC_WEIGHT + a.technicalPassRate * TECHNICAL_WEIGHT)));
  const seen = new Set<string>();
  const excluded: ScoreModel["excluded"] = [];
  const unverified: ScoreModel["unverified"] = [];
  for (const a of scope) {
    for (const r of a.strategic) {
      if (r.status !== "na" && r.status !== "unverified") continue;
      const key = `${r.status}|${r.name}`;
      if (seen.has(key)) continue;
      seen.add(key);
      (r.status === "na" ? excluded : unverified).push({ name: displayName(r.name), reason: r.evidence });
    }
    for (const t of a.technical) {
      if (t.status !== "unverified") continue;
      const key = `t|${t.name}|${a.platform}`;
      if (seen.has(key)) continue;
      seen.add(key);
      unverified.push({ name: `${displayName(t.name)} (${PLATFORM_LABEL[a.platform] ?? a.platform})`, reason: t.evidence });
    }
  }
  const derivedVals = scope.map((a) => a.derivedReadiness ?? a.readiness);
  const derived = scope.some((a) => a.derivedReadiness != null) ? Math.round(mean(derivedVals) ?? 0) : null;
  return {
    methodologyVersion: version,
    objective,
    readiness: input.score,
    basis: averaged ? "average" : "primary",
    placements,
    components: [
      { key: "best_practice", label: "Best practice", score: strategic, weight: techVals.length ? STRATEGIC_WEIGHT * 100 : 100, scope: scope.length > 1 ? "placements" : "placement" },
      { key: "technical", label: "Technical", score: technical, weight: techVals.length ? TECHNICAL_WEIGHT * 100 : 0, scope: scope.length > 1 ? "placements" : "placement" },
    ],
    categories,
    excluded,
    unverified,
    technical: { ...rollUp(scope.map((a) => technicalOf(a))), affectsScore: true },
    recomputed: round(mean(recomputedParts)),
    derived: derived != null && derived !== input.score ? derived : null,
  };
}

function fromV3(input: ModelInput, v3: V3Assessment): ScoreModel {
  const placements: PlacementScore[] = v3.placements.map((p) => ({
    platform: p.placement,
    label: PLATFORM_LABEL[p.placement] ?? p.placement,
    readiness: p.readiness ?? v3.readiness,
    components: [{ key: "platform", score: p.platformScore }, { key: "strategy", score: v3.strategyScore }],
    technical: technicalOf(p),
  }));
  const categories: ScoreCategory[] = [];
  for (const def of V3_CATEGORIES) {
    if (def.component === "strategy") {
      const k = v3.strategy.find((x) => x.id === def.id);
      if (!k || k.status !== "assessed") continue;
      categories.push({ key: def.id, label: def.label, score: k.points, scope: "creative", component: "strategy", byPlacement: [], weight: Math.round(k.effectiveWeight * 10) / 10, weightBasis: "readiness" });
    } else {
      const byPlacement = v3.placements.map((p) => {
        const k = p.platform.find((x) => x.id === def.id);
        return { platform: p.placement, label: PLATFORM_LABEL[p.placement] ?? p.placement, score: k && k.status === "assessed" ? k.points : null };
      });
      const vals = byPlacement.map((b) => b.score).filter((x): x is number => x != null);
      if (vals.length === 0) continue;
      const weights = v3.placements.map((p) => p.platform.find((x) => x.id === def.id)?.effectiveWeight).filter((w): w is number => typeof w === "number");
      categories.push({ key: def.id, label: def.label, score: round(mean(vals)), scope: v3.placements.length > 1 ? "placements" : "placement", component: "platform", byPlacement: v3.placements.length > 1 ? byPlacement : [], weight: weights.length ? Math.round((mean(weights) ?? 0) * 10) / 10 : null, weightBasis: "readiness" });
    }
  }
  const seen = new Set<string>();
  const excluded: ScoreModel["excluded"] = [];
  const unverified: ScoreModel["unverified"] = [];
  const all = [...v3.strategy, ...v3.placements.flatMap((p) => p.platform)];
  for (const k of all) {
    if (k.status === "assessed" || seen.has(`${k.status}|${k.id}`)) continue;
    seen.add(`${k.status}|${k.id}`);
    (k.status === "not_applicable" ? excluded : unverified).push({ name: k.label, reason: k.reason ?? "" });
  }
  for (const p of v3.placements) for (const t of p.technical) if (t.status === "unverified") unverified.push({ name: `${t.name} (${PLATFORM_LABEL[p.placement] ?? p.placement})`, reason: t.evidence });
  const readinessParts = v3.placements.map((p) => p.readiness).filter((r): r is number => r != null);
  return {
    methodologyVersion: v3.methodologyVersion,
    objective: v3.objective,
    readiness: input.score,
    basis: v3.placements.length > 1 ? "average" : "primary",
    placements,
    components: [
      { key: "platform", label: COMPONENT_LABEL.platform, score: v3.platformScore, weight: COMPONENT_WEIGHTS.platform * 100, scope: v3.placements.length > 1 ? "placements" : "placement" },
      { key: "strategy", label: COMPONENT_LABEL.strategy, score: v3.strategyScore, weight: COMPONENT_WEIGHTS.strategy * 100, scope: "creative" },
    ],
    categories,
    excluded,
    unverified,
    // 3.0.0 keeps technical requirements as a separate gate: they never move the readiness score.
    technical: { ...rollUp(placements.map((p) => p.technical)), affectsScore: false },
    recomputed: readinessParts.length ? Math.round(mean(readinessParts) ?? 0) : null,
    derived: input.derivedV3 ?? null,
  };
}

export type ModelInput = {
  // Null when the analysis does not carry a readiness score (lib/signal/completeness.ts).
  score: number | null;
  methodologyVersion: string;
  assessments: Assessment[];
  v3?: V3Assessment | null;
  derivedV3?: number | null;
};

export function scoreModel(input: ModelInput): ScoreModel {
  if (input.v3 && isV3(input.v3.methodologyVersion)) return fromV3(input, input.v3);
  return fromV2(input);
}

// ---------------------------------------------------------------------
// The explanation, in words, from the model's own numbers
// ---------------------------------------------------------------------

export type ScoreExplanation = { lines: string[]; placements: { label: string; formula: string }[]; weights: { label: string; weight: number }[]; weightsTitle: string; notes: string[] };

const pct = (x: number) => `${Math.round(x)}%`;

export function explainScore(m: ScoreModel): ScoreExplanation {
  const v3 = isV3(m.methodologyVersion);
  const [c1, c2] = m.components;
  const lines: string[] = [];
  if (v3) {
    lines.push(`Each placement's readiness is ${pct(c1.weight)} ${c1.label.toLowerCase()} (how well the creative suits that placement) and ${pct(c2.weight)} ${c2.label.toLowerCase()} (the same for every placement).`);
  } else if (c2.weight > 0) {
    lines.push(`Each placement's readiness is ${pct(c1.weight)} best practice (the creative checks, weighted by category) and ${pct(c2.weight)} technical (the share of verified platform requirements met).`);
  } else {
    lines.push("Each placement's readiness is its best-practice score: no technical requirement could be verified, so none counted.");
  }
  lines.push(m.basis === "average" && m.placements.length > 1 ? `The headline ${m.readiness} is the average of the ${m.placements.length} placements' readiness, each counting equally.` : `The headline ${m.readiness} is ${m.placements[0]?.label ?? "the placement"}'s readiness.`);
  if (v3) lines.push(`The campaign objective (${objectiveLabel(m.objective)}) changes how each category is judged; under ${m.methodologyVersion} it does not change the category weights.`);
  else lines.push(m.objective === "general" ? "No campaign objective was chosen, so every category carries its baseline weight." : `The campaign objective (${objectiveLabel(m.objective)}) changes how much each category counts, as listed below.`);
  lines.push(m.technical.affectsScore ? "Technical requirements that could not be verified are left out of the technical share rather than counted as passes or failures." : "Technical requirements are a separate publishing check: meeting or missing them does not move this score.");

  const placements = m.placements.map((p) => {
    const a = p.components[0]?.score;
    const b = p.components[1]?.score;
    // A part that could not be assessed is said in words: an equation with "not scored" in it would not add up.
    const formula = v3
      ? a == null || b == null
        ? `Not calculated: ${a == null ? c1.label.toLowerCase() : c2.label.toLowerCase()} could not be assessed`
        : `${p.readiness} ≈ ${(c1.weight / 100).toFixed(2)} × ${a} + ${(c2.weight / 100).toFixed(2)} × ${b}`
      : b == null
        ? `${p.readiness} ≈ best practice ${a ?? "not scored"} (no technical requirement verified)`
        : `${p.readiness} ≈ ${(STRATEGIC_WEIGHT).toFixed(2)} × ${a} + ${(TECHNICAL_WEIGHT).toFixed(2)} × ${b}`;
    return { label: p.label, formula };
  });

  const weights = m.categories.filter((c) => c.weight != null).map((c) => ({ label: c.label, weight: c.weight as number }));
  const weightsTitle = v3 ? "Each category's share of readiness, as it counted" : "Each category's share of the best-practice score, as it counted";
  const notes: string[] = [];
  if (m.recomputed != null && m.readiness != null && Math.abs(m.recomputed - m.readiness) > 1) notes.push(`Recomputing from the parts shown gives ${m.recomputed}; the stored ${m.readiness} is kept as it was scored. Rounding each placement before averaging accounts for a point either way.`);
  else notes.push("Each figure is rounded to a whole number, so the parts can differ from the headline by a point.");
  if (m.derived != null) notes.push(`Reading the same stored evidence with today's rules gives ${m.derived}. The score stored when the analysis was made is the one shown.`);
  notes.push(`Scoring method v${m.methodologyVersion}. A readiness score describes the creative against the assessment's checks; it is not a prediction of advertising results and not an approval.`);
  if (v3) notes.unshift(`The category shares add up to the 100% of readiness that was assessed: ${pct(c1.weight)} for ${c1.label.toLowerCase()} and ${pct(c2.weight)} for ${c2.label.toLowerCase()}, redistributed within each part when a category does not apply.`);
  return { lines, placements, weights, weightsTitle, notes };
}

// A category bar's scope, in words, for a footnote.
export function scopeLabel(c: Pick<ScoreCategory, "scope" | "byPlacement">, placements: number): string {
  if (c.scope === "creative") return "Whole creative";
  if (c.scope === "placements") return `Average of ${placements} placements`;
  return "This placement";
}
