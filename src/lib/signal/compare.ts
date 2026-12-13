import { PLACEMENTS_SINCE, versionAtLeast, type Assessment } from "@/app/signal/methodology";
import { categoryScores } from "@/app/signal/presentation";
import { displayName } from "@/app/signal/presentation";

// Comparing two creatives. The rule behind every line here: scores are only set against each other when they were produced the same way.
// Otherwise no winner, no difference in points and no improvement is stated, and the reasons are given with what to do next.

export type Side = {
  id: string;
  title: string;
  format: import("@/app/signal/data").AssetFormat;
  // The score stored with the analysis: the authoritative headline.
  score: number;
  methodologyVersion: string;
  objective: string;
  platforms: string[];
  createdAtIso: string;
  revisionOf: string | null;
  // The primary placement's assessment.
  assessment: Assessment;
};

export type Incompatibility = { code: "format" | "method" | "objective" | "placement"; text: string; next: string };

export type Gap = { name: string; label: string; a: string; b: string };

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
  categories: { label: string; a: number | null; b: number | null }[] | null;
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

// Gaps are what could be improved: a strategic check that is weak or an opportunity, or a technical requirement that fails.
type State = "gap" | "good" | "unverified" | "na";
function states(x: Assessment): Map<string, { state: State; word: string }> {
  const m = new Map<string, { state: State; word: string }>();
  for (const t of x.technical) m.set(t.name, { state: t.status === "fail" ? "gap" : t.status === "pass" ? "good" : t.status === "unverified" ? "unverified" : "na", word: t.status === "pass" ? "Pass" : t.status === "fail" ? "Fail" : t.status === "unverified" ? "Unable to verify" : "Not applicable" });
  for (const r of x.strategic)
    m.set(r.name, {
      state: r.status === "weak" || r.status === "opportunity" ? "gap" : r.status === "strong" ? "good" : r.status === "unverified" ? "unverified" : "na",
      word: r.status === "strong" ? "Strong" : r.status === "opportunity" ? "Opportunity" : r.status === "weak" ? "Weak" : r.status === "unverified" ? "Unable to verify" : "Not applicable",
    });
  return m;
}

export function compare(left: Side, right: Side): Comparison {
  // An original and its revision are always shown in that order.
  const revision = right.revisionOf === left.id || left.revisionOf === right.id;
  const [a, b] = revision && left.revisionOf === right.id ? [right, left] : [left, right];
  const bad = incompatibilities(a, b);
  const compatible = bad.length === 0;
  const base: Comparison = { relationship: revision ? "revision" : "two_creatives", a, b, compatible, incompatibilities: bad, delta: null, leader: null, categories: null, resolved: [], remaining: [], introduced: [], sharedStrengths: [], sharedWeaknesses: [], differences: [], unverified: 0, caveats: [] };
  if (!compatible) return base;

  const sa = states(a.assessment);
  const sb = states(b.assessment);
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
    const gap: Gap = { name, label: displayName(name), a: x.word, b: y.word };
    if (x.state === "gap" && y.state === "good") base.resolved.push(gap);
    else if (x.state === "gap" && y.state === "gap") base.remaining.push(gap);
    else if (x.state === "good" && y.state === "gap") base.introduced.push(gap);
    else if (x.state === "good" && y.state === "good") base.sharedStrengths.push(gap);
    if (x.word !== y.word) base.differences.push(gap);
  }
  base.sharedWeaknesses = base.remaining;
  base.unverified = unverified;

  const ca = categoryScores(a.assessment);
  const cb = categoryScores(b.assessment);
  base.categories = [...new Set([...ca.map((c) => c.label), ...cb.map((c) => c.label)])].map((label) => ({ label, a: ca.find((c) => c.label === label)?.score ?? null, b: cb.find((c) => c.label === label)?.score ?? null }));
  base.delta = Math.round(b.score) - Math.round(a.score);
  base.leader = !revision && base.delta !== 0 ? (base.delta > 0 ? b.id : a.id) : null;
  base.caveats.push("Each score comes from an AI reading of sampled frames plus measurements from the file. Signal has not yet measured how much a score can vary between analyses of the same creative, so a small difference may not be a real one.");
  if (a.assessment.evidence.provisional || b.assessment.evidence.provisional) base.caveats.push("At least one score is provisional because too little could be assessed, so treat the difference with extra caution.");
  // From 2.3.0 a creative assessed for several placements is scored as their average; the checks compared below are its first placement's.
  if (a.platforms.length > 1 && versionAtLeast(a.methodologyVersion, PLACEMENTS_SINCE)) base.caveats.push(`Both scores are the average of the same ${a.platforms.length} placements. The checks compared are for ${a.platforms[0]}; each placement's own results are in its report.`);
  if (unverified > 0) base.caveats.push(`${unverified} check${unverified === 1 ? " was" : "s were"} unable to be verified for one or both creatives and ${unverified === 1 ? "is" : "are"} left out of the comparison.`);
  return base;
}
