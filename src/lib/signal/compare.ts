import { PLATFORM_LABEL } from "@/app/signal/data";
import { readinessTier, type Assessment } from "@/app/signal/methodology";
import { displayName } from "@/app/signal/presentation";
import { differenceWording } from "./repeatability";
import type { ScoreModel } from "./score-model";
import { BAND_LABEL, bandOfScore } from "@/lib/signal/library-filter";

// Comparing two creatives. The rule behind every line here: scores are only set against each other when they were produced the same way.
// Otherwise no winner, no difference in points and no improvement is stated, and the reasons are given with what to do next.
//
// Every number compared has the same scope as the headline it sits under (lib/signal/score-model.ts): a category is averaged over the same
// placements as the readiness score, never taken from one placement while the headline comes from several.

export type Side = {
  id: string;
  title: string;
  format: import("@/app/signal/data").AssetFormat;
  // The score stored with the analysis: the authoritative headline. Null when the analysis does not carry a score
  // (lib/signal/completeness.ts): such a side is never compared, ranked or given a winner.
  score: number | null;
  methodologyVersion: string;
  objective: string;
  platforms: string[];
  createdAtIso: string;
  revisionOf: string | null;
  // Every placement's assessment, the primary first.
  assessments: Assessment[];
  model: ScoreModel;
  // False when the analysis could not be scored (lib/signal/completeness.ts). Absent: scored.
  scored?: boolean;
};

export type Incompatibility = { code: "format" | "method" | "objective" | "placement" | "incomplete"; text: string; next: string };

export type Gap = { name: string; label: string; a: string; b: string };

// One aligned row: an assessment, and each creative's value under it.
export type CompareRow = {
  key: string;
  label: string;
  a: number | null;
  b: number | null;
  wordA: string;
  wordB: string;
  // Which part of the score it belongs to, and over what it was measured.
  group: "readiness" | "component" | "category";
  scope: string;
};

export type Comparison = {
  relationship: "revision" | "two_creatives";
  // For a revision, a is the original and b the revision (the sides are put in that order whichever way round they were chosen).
  a: Side;
  b: Side;
  compatible: boolean;
  incompatibilities: Incompatibility[];
  // Present only when compatible.
  delta: number | null;
  leader: string | null;
  // How to describe the difference: never more certain than repeat analyses support (lib/signal/repeatability.ts).
  wording: "same" | "within_band" | "difference" | "unmeasured" | null;
  rows: CompareRow[];
  // Categories rated a whole rubric level (25 points) or more apart, largest first.
  material: CompareRow[];
  // The category whose difference contributes most to the gap in readiness (difference × its share of readiness), when one does.
  biggestReason: CompareRow | null;
  // Each category's contribution to the gap, in readiness points (positive favours the second creative).
  contributions: { key: string; label: string; points: number }[];
  // When each creative is stronger in a different category: the strongest category for each.
  tradeOff: { a: string; b: string } | null;
  sharedStrengthRows: CompareRow[];
  sharedWeaknessRows: CompareRow[];
  // Each placement's own readiness, side by side.
  placements: { label: string; a: number | null; b: number | null }[];
  resolved: Gap[];
  remaining: Gap[];
  introduced: Gap[];
  sharedStrengths: Gap[];
  sharedWeaknesses: Gap[];
  differences: Gap[];
  // Checks that could not be verified for one or both, so were left out of the comparison above.
  unverified: number;
  caveats: string[];
};

const placementKey = (s: Side) => [...s.platforms].sort().join("|");

export function incompatibilities(a: Side, b: Side): Incompatibility[] {
  const out: Incompatibility[] = [];
  const unscored = [a, b].filter((x) => x.scored === false || x.score === null);
  if (unscored.length)
    out.push({
      code: "incomplete",
      text: unscored.length === 2 ? "Both analyses are incomplete, so neither has a readiness score to compare." : `The analysis of ${unscored[0].title} is incomplete, so it has no readiness score to compare.`,
      next: unscored.length === 2 ? "Retry each analysis from its report, then compare." : "Retry it from its report, or choose another creative.",
    });
  if (a.format !== b.format)
    out.push({ code: "format", text: "These are different kinds of creative (video, static image or carousel). Their checks barely overlap, so a comparison would not be fair.", next: "Choose two creatives of the same kind." });
  if (a.methodologyVersion !== b.methodologyVersion)
    out.push({ code: "method", text: `They were scored under different methods (v${a.methodologyVersion} and v${b.methodologyVersion}), which weigh and count checks differently.`, next: "Upload the older creative’s file again as a revision so it is scored under the current method, then compare." });
  if (a.objective !== b.objective)
    out.push({ code: "objective", text: "They were assessed for different campaign objectives, which changes how much each check counts.", next: "Analyse them for the same objective, or compare creatives that share one." });
  if (placementKey(a) !== placementKey(b))
    out.push({ code: "placement", text: "They were assessed for different placements, each with its own requirements.", next: "Compare creatives assessed for the same placements." });
  return out;
}

// The word for a score, on the same bands a category level uses: 75 and above strong (Good or better), 50 to 74 worth improving
// (Adequate), below 50 weak.
// The overall readiness uses the readiness bands every other surface uses (the cards, the library, the report): "Revise", never
// "Improve", for the same 63.
export function readinessWord(score: number | null): string {
  return score == null ? "Not scored" : BAND_LABEL[bandOfScore(score)];
}
export function bandWord(score: number | null): string {
  if (score == null) return "Not scored";
  return score >= 75 ? "Strong" : score >= 50 ? "Improve" : "Weak";
}

// Gaps are what could be improved: a strategic check that is weak or an opportunity, or a technical requirement that fails. Across
// several placements a check is a gap if it is a gap on any of them, and good only if it is good on every placement that assessed it.
type State = "gap" | "good" | "unverified" | "na";
const RANK: Record<string, number> = { Weak: 0, Fail: 0, Opportunity: 1, Strong: 2, Pass: 2 };
function states(list: Assessment[]): Map<string, { state: State; word: string }> {
  const per = new Map<string, { state: State; word: string }[]>();
  const put = (name: string, v: { state: State; word: string }) => per.set(name, [...(per.get(name) ?? []), v]);
  for (const x of list) {
    for (const t of x.technical) put(`${t.name}|${x.platform}`, { state: t.status === "fail" ? "gap" : t.status === "pass" ? "good" : t.status === "unverified" ? "unverified" : "na", word: t.status === "pass" ? "Pass" : t.status === "fail" ? "Fail" : t.status === "unverified" ? "Unable to verify" : "Not applicable" });
    for (const r of x.strategic)
      put(r.name, {
        state: r.status === "weak" || r.status === "opportunity" ? "gap" : r.status === "strong" ? "good" : r.status === "unverified" ? "unverified" : "na",
        word: r.status === "strong" ? "Strong" : r.status === "opportunity" ? "Opportunity" : r.status === "weak" ? "Weak" : r.status === "unverified" ? "Unable to verify" : "Not applicable",
      });
  }
  const m = new Map<string, { state: State; word: string }>();
  for (const [name, vals] of per) {
    const assessed = vals.filter((v) => v.state === "gap" || v.state === "good");
    if (assessed.length === 0) { m.set(name, vals.find((v) => v.state === "unverified") ?? vals[0]); continue; }
    const worst = [...assessed].sort((p, q) => (RANK[p.word] ?? 1) - (RANK[q.word] ?? 1))[0];
    m.set(name, worst);
  }
  return m;
}

const labelOfCheck = (name: string) => {
  const [n, platform] = name.split("|");
  return platform ? `${displayName(n)} (${PLATFORM_LABEL[platform as keyof typeof PLATFORM_LABEL] ?? platform})` : displayName(n);
};

function rowsOf(a: Side, b: Side): CompareRow[] {
  const n = a.model.placements.length;
  const scopeOf = (s: string) => (s === "creative" ? "Whole creative" : s === "placements" ? `Average of ${n} placements` : "This placement");
  const rows: CompareRow[] = [{ key: "readiness", label: "Readiness", a: a.score === null ? null : Math.round(a.score), b: b.score === null ? null : Math.round(b.score), wordA: readinessWord(a.score), wordB: readinessWord(b.score), group: "readiness", scope: a.model.basis === "average" && n > 1 ? `Average of ${n} placements` : "This placement" }];
  for (const c of a.model.components) {
    const other = b.model.components.find((x) => x.key === c.key);
    if (c.score == null && other?.score == null) continue;
    rows.push({ key: `component-${c.key}`, label: c.label, a: c.score, b: other?.score ?? null, wordA: bandWord(c.score), wordB: bandWord(other?.score ?? null), group: "component", scope: scopeOf(c.scope) });
  }
  const keys = [...new Set([...a.model.categories.map((c) => c.key), ...b.model.categories.map((c) => c.key)])];
  for (const key of keys) {
    const x = a.model.categories.find((c) => c.key === key);
    const y = b.model.categories.find((c) => c.key === key);
    const any = x ?? y!;
    rows.push({ key, label: any.label, a: x?.score ?? null, b: y?.score ?? null, wordA: bandWord(x?.score ?? null), wordB: bandWord(y?.score ?? null), group: "category", scope: scopeOf(any.scope) });
  }
  return rows;
}

export function compare(left: Side, right: Side): Comparison {
  // An original and its revision are always shown in that order.
  const revision = right.revisionOf === left.id || left.revisionOf === right.id;
  const [a, b] = revision && left.revisionOf === right.id ? [right, left] : [left, right];
  const bad = incompatibilities(a, b);
  const compatible = bad.length === 0;
  const base: Comparison = {
    relationship: revision ? "revision" : "two_creatives", a, b, compatible, incompatibilities: bad, delta: null, leader: null, wording: null,
    rows: [], material: [], biggestReason: null, contributions: [], tradeOff: null, sharedStrengthRows: [], sharedWeaknessRows: [], placements: [],
    resolved: [], remaining: [], introduced: [], sharedStrengths: [], sharedWeaknesses: [], differences: [], unverified: 0, caveats: [],
  };
  if (!compatible || a.score === null || b.score === null) return base;

  const sa = states(a.assessments);
  const sb = states(b.assessments);
  const names = [...new Set([...sa.keys(), ...sb.keys()])];
  let unverified = 0;
  for (const name of names) {
    const x = sa.get(name);
    const y = sb.get(name);
    if (!x || !y) continue;
    if (x.state === "na" || y.state === "na") continue;
    if (x.state === "unverified" || y.state === "unverified") {
      unverified++;
      continue;
    }
    const gap: Gap = { name, label: labelOfCheck(name), a: x.word, b: y.word };
    if (x.state === "gap" && y.state === "good") base.resolved.push(gap);
    else if (x.state === "gap" && y.state === "gap") base.remaining.push(gap);
    else if (x.state === "good" && y.state === "gap") base.introduced.push(gap);
    else if (x.state === "good" && y.state === "good") base.sharedStrengths.push(gap);
    if (x.word !== y.word) base.differences.push(gap);
  }
  base.sharedWeaknesses = base.remaining;
  base.unverified = unverified;

  base.rows = rowsOf(a, b);
  const cats = base.rows.filter((r) => r.group === "category" && r.a != null && r.b != null);
  base.material = cats.filter((r) => Math.abs((r.a as number) - (r.b as number)) >= 25).sort((p, q) => Math.abs((q.a as number) - (q.b as number)) - Math.abs((p.a as number) - (p.b as number)));
  // A category is in one list only: a full level apart is a material difference even when both are strong.
  const materialKeys = new Set(base.material.map((r) => r.key));
  base.sharedStrengthRows = cats.filter((r) => !materialKeys.has(r.key) && (r.a as number) >= 75 && (r.b as number) >= 75);
  base.sharedWeaknessRows = cats.filter((r) => !materialKeys.has(r.key) && (r.a as number) < 50 && (r.b as number) < 50);
  base.delta = Math.round(b.score) - Math.round(a.score);
  base.leader = !revision && base.delta !== 0 ? (base.delta > 0 ? b.id : a.id) : null;
  base.wording = differenceWording(base.delta, a.methodologyVersion);
  // What each category contributes to the gap in readiness: its difference times its share of readiness (3.x stores that share; 2.x
  // category shares are of the best-practice part, which is 75% of readiness when a technical part exists). The largest contribution in
  // the leader's favour explains the gap; when another category pulls the other way, that is the trade-off.
  const share = (key: string) => {
    const c = a.model.categories.find((x) => x.key === key);
    if (!c || c.weight == null) return 0;
    if (c.weightBasis === "readiness") return c.weight / 100;
    const bp = a.model.components.find((x) => x.key === "best_practice");
    return (c.weight / 100) * ((bp?.weight ?? 100) / 100);
  };
  const contributions = cats.map((r) => ({ r, pts: ((r.b as number) - (r.a as number)) * share(r.key) })).filter((x) => Math.abs(x.pts) >= 0.5);
  base.contributions = contributions.map((x) => ({ key: x.r.key, label: x.r.label, points: Math.round(x.pts * 10) / 10 }));
  if (base.delta !== 0) {
    const sign = Math.sign(base.delta);
    base.biggestReason = contributions.filter((x) => sign * x.pts > 0).sort((p, q) => Math.abs(q.pts) - Math.abs(p.pts))[0]?.r ?? null;
  }
  const forA = contributions.filter((x) => x.pts < 0).sort((p, q) => p.pts - q.pts)[0];
  const forB = contributions.filter((x) => x.pts > 0).sort((p, q) => q.pts - p.pts)[0];
  base.tradeOff = forA && forB ? { a: forA.r.label, b: forB.r.label } : null;
  const labels = new Set([...a.model.placements.map((p) => p.label), ...b.model.placements.map((p) => p.label)]);
  base.placements = [...labels].map((label) => ({ label, a: a.model.placements.find((p) => p.label === label)?.readiness ?? null, b: b.model.placements.find((p) => p.label === label)?.readiness ?? null }));

  base.caveats.push("Each score comes from an AI reading of sampled frames plus measurements from the file. Signal has not yet measured how much a score varies between analyses of the same creative, so a small difference may not be a real one.");
  if (a.assessments[0]?.evidence.provisional || b.assessments[0]?.evidence.provisional) base.caveats.push("At least one score is provisional because too little could be assessed, so treat the difference with extra caution.");
  if (a.model.placements.length > 1) base.caveats.push(`Readiness and every placement-specific row are averages over the same ${a.model.placements.length} placements; creative-level rows are the same for every placement. Each placement's own readiness is listed under “By placement”.`);
  if (unverified > 0) base.caveats.push(`${unverified} check${unverified === 1 ? " was" : "s were"} unable to be verified for one or both creatives and ${unverified === 1 ? "is" : "are"} left out of the comparison.`);
  return base;
}

// The comparison's one-line headline. Short: it names the creatives by their position, which their cards label, so a long filename never
// becomes the headline. The exact difference is always given; the wording never claims more than repeat analyses support.
export function compareSummary(cmp: Comparison): string | null {
  if (!cmp.compatible || cmp.delta == null || cmp.a.score === null || cmp.b.score === null) return null;
  const a = Math.round(cmp.a.score);
  const b = Math.round(cmp.b.score);
  const d = Math.abs(cmp.delta);
  const pts = `${d} point${d === 1 ? "" : "s"}`;
  if (cmp.relationship === "revision") {
    if (cmp.delta === 0) return `The revision scores ${b}, the same as the original.`;
    return `The revision scores ${b}, ${pts} ${cmp.delta > 0 ? "higher" : "lower"} than the original's ${a}.`;
  }
  if (cmp.wording === "difference") return `${cmp.leader === cmp.b.id ? "Creative 2" : "Creative 1"} is rated higher (${a} and ${b}).`;
  // Without measured repeatability no small or moderate gap is called an advantage; the exact numbers are in the supporting line.
  // Two scores in the same readiness band (the product's own bands: Ready, Minor improvements, Revision, Significant revision) are
  // described as similarly rated; no new threshold is invented. The exact difference is always given in the supporting line.
  if (cmp.delta === 0 || readinessTier(a) === readinessTier(b) || cmp.wording === "within_band") return "These creatives are similarly rated.";
  return `${cmp.leader === cmp.b.id ? "Creative 2" : "Creative 1"} scores ${pts} higher, a different readiness band.`;
}

// The supporting line under the headline: the exact scores and difference, and the trade-off when each is stronger somewhere.
export function compareDetail(cmp: Comparison): string | null {
  if (!cmp.compatible || cmp.delta == null || cmp.relationship === "revision" || cmp.a.score === null || cmp.b.score === null) return null;
  const a = Math.round(cmp.a.score);
  const b = Math.round(cmp.b.score);
  const exact = `Creative 1 ${a}, Creative 2 ${b}${cmp.delta === 0 ? "" : `: a difference of ${Math.abs(cmp.delta)} point${Math.abs(cmp.delta) === 1 ? "" : "s"}`}.`;
  if (cmp.tradeOff) return `Creative 1 is stronger on ${cmp.tradeOff.a.toLowerCase()}; Creative 2 on ${cmp.tradeOff.b.toLowerCase()}. ${exact}`;
  if (cmp.biggestReason) return `Largest contributor: ${cmp.biggestReason.label} (Creative 1 ${cmp.biggestReason.a}, Creative 2 ${cmp.biggestReason.b}). ${exact}`;
  return exact;
}
