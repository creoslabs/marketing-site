import { LEGACY_METHODOLOGY_VERSION, MIN_PEERS_FOR_COMPARISON } from "@/app/signal/methodology";
import { distribution, labelFor } from "./taxonomy";
import { normaliseStatus } from "./review";
import type { Asset } from "@/app/signal/data";
import { isScoredItem, scoredOnly, type Scored } from "./completeness";

// What the workspace overview shows, worked out from analyses already stored. No model is called, and every figure comes with
// the number of analyses it rests on. Where there is too little to say anything, nothing is said: an insight is only produced
// above a stated minimum, and the interface shows the minimum rather than a weaker claim.

const DAY = 86_400_000;

// Scores from different scoring methods are not averaged together. The overview uses the newest method with enough analyses
// (the same rule the benchmarks use), and says which.
// Only analyses that carry a score count (lib/signal/completeness.ts): an incomplete analysis is never averaged, as zero or otherwise.
export function currentCohort(all: Asset[]): { assets: Scored<Asset>[]; method: string; mixed: boolean } {
  const assets = scoredOnly(all);
  const version = (a: Asset) => a.methodologyVersion ?? LEGACY_METHODOLOGY_VERSION;
  const count = new Map<string, number>();
  for (const a of assets) count.set(version(a), (count.get(version(a)) ?? 0) + 1);
  const order = [...count.keys()].sort((x, y) => y.localeCompare(x, undefined, { numeric: true }));
  const method = order.find((v) => (count.get(v) ?? 0) >= MIN_PEERS_FOR_COMPARISON) ?? order[0] ?? LEGACY_METHODOLOGY_VERSION;
  return { assets: assets.filter((a) => version(a) === method), method, mixed: order.length > 1 };
}

// One creative once, however many placements or re-runs it was analysed for: the latest analysis of each file.
export function uniqueCreatives(assets: Asset[]): Asset[] {
  const latest = new Map<string, Asset>();
  for (const a of assets) {
    const key = a.contentHash ?? a.id;
    const cur = latest.get(key);
    if (!cur || new Date(a.createdAtIso) > new Date(cur.createdAtIso)) latest.set(key, a);
  }
  return [...latest.values()];
}

export const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export type Health = {
  // Analyses (all methods) and unique creatives (files).
  analyses: number;
  unique: number;
  // Average readiness over the current-method cohort, with how many that is.
  average: number | null;
  averageN: number;
  method: string;
  mixedMethods: boolean;
  readyToTest: number;
  needRevision: number;
  complete: number;
  // Unique creatives whose latest analysis could not be scored: listed, never counted as ready or needing revision.
  incomplete: number;
};

export function health(all: Asset[]): Health {
  const live = all.filter((a) => !a.archivedAt);
  const unique = uniqueCreatives(live);
  const cohort = currentCohort(unique);
  const avg = mean(cohort.assets.map((a) => a.score));
  const status = (a: Asset) => normaliseStatus(a.reviewStatus);
  const scored = scoredOnly(unique);
  return {
    analyses: live.length,
    unique: unique.length,
    average: avg === null ? null : Math.round(avg),
    averageN: cohort.assets.length,
    method: cohort.method,
    mixedMethods: cohort.mixed,
    // "Ready" is the assessment (85 or more); it is not an approval.
    readyToTest: scored.filter((a) => Math.round(a.score) >= 85).length,
    // Still open and under 70. A creative marked complete was judged good enough as it is.
    needRevision: scored.filter((a) => Math.round(a.score) < 70 && status(a) !== "analysis_complete").length,
    complete: unique.filter((a) => status(a) === "analysis_complete").length,
    incomplete: unique.length - scored.length,
  };
}

// Average readiness in the last 30 days against the 30 before, within one method and only when each period has at least
// MIN_PEERS analyses. Otherwise null: a change between two single assets is not a trend.
export function readinessChange(all: Asset[], now = Date.now()): { current: number; previous: number; delta: number; nCurrent: number; nPrevious: number } | null {
  const cohort = currentCohort(uniqueCreatives(all.filter((a) => !a.archivedAt))).assets;
  const within = (from: number, to: number) => cohort.filter((a) => { const t = new Date(a.createdAtIso).getTime(); return t >= now - to * DAY && t < now - from * DAY; });
  const cur = within(0, 30);
  const prev = within(30, 60);
  if (cur.length < MIN_PEERS_FOR_COMPARISON || prev.length < MIN_PEERS_FOR_COMPARISON) return null;
  const c = mean(cur.map((a) => a.score))!;
  const p = mean(prev.map((a) => a.score))!;
  return { current: Math.round(c), previous: Math.round(p), delta: Math.round(c) - Math.round(p), nCurrent: cur.length, nPrevious: prev.length };
}

// Average readiness by calendar month for the current method, only months with at least one analysis, and only if there are
// at least three such months (otherwise there is no line to draw).
export function monthlyAverages(all: Asset[]): { month: string; average: number; n: number }[] | null {
  const cohort = currentCohort(uniqueCreatives(all.filter((a) => !a.archivedAt))).assets;
  const by = new Map<string, number[]>();
  for (const a of cohort) {
    const d = new Date(a.createdAtIso);
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    by.set(key, [...(by.get(key) ?? []), a.score]);
  }
  const out = [...by.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, xs]) => ({ month, average: Math.round(mean(xs)!), n: xs.length }));
  return out.length >= 3 ? out : null;
}

// Average readiness by format, each over the newest scoring method with enough analyses. Videos and statics are scored on different
// checks, so they are never averaged together.
export function averagesByFormat(all: Asset[]): { format: import("@/app/signal/data").AssetFormat; average: number; n: number; method: string }[] {
  const live = uniqueCreatives(all.filter((a) => !a.archivedAt));
  return (["video", "static", "carousel"] as const).flatMap((format) => {
    const c = currentCohort(live.filter((a) => a.format === format));
    const avg = mean(c.assets.map((a) => a.score));
    return avg === null ? [] : [{ format, average: Math.round(avg), n: c.assets.length, method: c.method }];
  });
}

// The line under the average: each format's average with how many analyses it rests on and the method they were scored under. One
// method is named once; formats scored under different methods each name their own, so a figure is never labelled with a method it
// was not scored under (audit 2026-12-16: "Static 55 (1)" shown under "Method v3.0.0" when the 55 was scored under 3.0.2).
export function averagesNote(byFormat: { format: string; average: number; n: number; method: string }[], label: (format: string) => string): string {
  if (byFormat.length === 0) return "Not enough yet";
  const methods = [...new Set(byFormat.map((f) => f.method))];
  if (methods.length === 1) return `${byFormat.map((f) => `${label(f.format)} ${f.average} (${f.n})`).join(" · ")}. Placements and objectives vary. Method v${methods[0]}`;
  return `${byFormat.map((f) => `${label(f.format)} ${f.average} (${f.n}, method v${f.method})`).join(" · ")}. Placements and objectives vary.`;
}

export const BUCKETS = [
  { key: "revise", label: "Under 50", lo: 0, hi: 49 },
  { key: "revise2", label: "50 to 69", lo: 50, hi: 69 },
  { key: "minor", label: "70 to 84", lo: 70, hi: 84 },
  { key: "ready", label: "85 and above", lo: 85, hi: 100 },
] as const;

export function scoreDistribution(all: Asset[]): { label: string; count: number }[] {
  const cohort = currentCohort(uniqueCreatives(all.filter((a) => !a.archivedAt))).assets;
  return BUCKETS.map((b) => ({ label: b.label, count: cohort.filter((a) => { const s = Math.round(a.score); return s >= b.lo && s <= b.hi; }).length }));
}

// Original against revision: for each revision whose original is in the library, made under the same method.
export function revisionImprovement(all: Asset[]): { pairs: number; meanDelta: number; improved: number } | null {
  const byId = new Map(all.map((a) => [a.id, a]));
  const deltas: number[] = [];
  for (const a of all) {
    const parent = a.revisionOf ? byId.get(a.revisionOf) : undefined;
    if (!parent || a.archivedAt || parent.archivedAt) continue;
    // A change can only be measured between two scored analyses.
    if (!isScoredItem(a) || !isScoredItem(parent)) continue;
    if ((a.methodologyVersion ?? LEGACY_METHODOLOGY_VERSION) !== (parent.methodologyVersion ?? LEGACY_METHODOLOGY_VERSION)) continue;
    deltas.push(Math.round(a.score) - Math.round(parent.score));
  }
  if (deltas.length === 0) return null;
  return { pairs: deltas.length, meanDelta: Math.round(mean(deltas)! * 10) / 10, improved: deltas.filter((d) => d > 0).length };
}

// A plain sentence for a recurring weakness. The criterion's name is used as a label, never as the subject of a verb, so it reads correctly
// whether the name is singular or plural ("Placement safe zones", "Editing pace").
export function weaknessSentence(label: string, weak: number, applicable: number): string {
  return weak >= applicable ? `${label}: weak in all ${applicable} creatives assessed on it.` : `${label}: weak in ${weak} of the ${applicable} creatives assessed on it.`;
}

export type Insight = {
  id: string;
  text: string;
  // How many analyses the statement rests on, shown with it.
  basis: number;
  href?: string;
  // Some insights are positive; the tone only chooses the icon.
  tone: "attention" | "positive" | "neutral";
};

// Minimums below which no portfolio statement is made.
export const MIN_FOR_PATTERN = 5;
export const MIN_CLASSIFIED = 8;
const SHARE = 0.6;
// Labels start lower-case in a sentence, except acronyms such as UGC.
const inSentence = (label: string) => (/^[A-Z]{2,}\b/.test(label) ? label : label.toLowerCase());

export function insights(args: {
  assets: Asset[];
  // Most common weaknesses with how many of the assessed creatives each applies to (from stored criteria).
  weaknesses: { name: string; label: string; weak: number; applicable: number }[];
}): { insights: Insight[]; withheld: string[] } {
  const live = uniqueCreatives(args.assets.filter((a) => !a.archivedAt));
  const out: Insight[] = [];
  const withheld: string[] = [];

  const top = args.weaknesses.filter((w) => w.applicable >= MIN_FOR_PATTERN).sort((a, b) => b.weak / b.applicable - a.weak / a.applicable)[0];
  if (top && top.weak / top.applicable >= 0.4 && top.weak >= 2) {
    out.push({ id: "weakness", tone: "attention", text: weaknessSentence(top.label, top.weak, top.applicable), basis: top.applicable, href: `/signal?issue=${encodeURIComponent(top.name)}` });
  } else if (args.weaknesses.length === 0 || args.weaknesses.every((w) => w.applicable < MIN_FOR_PATTERN)) {
    withheld.push(`Recurring weaknesses appear once at least ${MIN_FOR_PATTERN} creatives have been assessed on the same criterion.`);
  }

  const rev = revisionImprovement(args.assets);
  if (rev && rev.pairs >= 3 && rev.meanDelta >= 5) {
    out.push({ id: "revisions", tone: "positive", text: `Revisions score ${rev.meanDelta} points higher than their originals on average, and ${rev.improved} of ${rev.pairs} improved.`, basis: rev.pairs });
  } else if (!rev || rev.pairs < 3) {
    withheld.push("Improvement between original and revised creative appears after at least 3 revisions have been analysed.");
  }

  const classified = live.filter((a) => a.classification && Object.keys(a.classification).length > 0);
  if (classified.length >= MIN_CLASSIFIED) {
    const resolved = classified.map((a) => a.classification!);
    const formats = distribution("visualFormat", resolved);
    const formatTotal = formats.reduce((n, f) => n + f.count, 0);
    if (formatTotal >= MIN_CLASSIFIED && formats[0] && formats[0].count / formatTotal >= SHARE) {
      out.push({ id: "format", tone: "neutral", text: `${formats[0].count >= formatTotal ? `All ${formatTotal}` : `${formats[0].count} of ${formatTotal}`} classified creatives are ${inSentence(formats[0].label)}. Little else has been tried.`, basis: formatTotal });
    }
    const angles = distribution("messagingAngle", resolved);
    const angleTotal = angles.reduce((n, f) => n + f.count, 0);
    if (angleTotal >= MIN_CLASSIFIED && angles[0] && (angles[0].count / angleTotal >= SHARE || angles.length <= 2)) {
      out.push({ id: "angle", tone: "neutral", text: `${angles[0].count >= angleTotal ? `All ${angleTotal}` : `${angles[0].count} of ${angleTotal}`} classified creatives use the ${inSentence(labelFor("messagingAngle", angles[0].value))} angle${angles.length <= 2 ? `, and only ${angles.length} angle${angles.length === 1 ? " has" : "s have"} been used` : ""}.`, basis: angleTotal });
    }
  } else {
    withheld.push(`Patterns in creative formats and messaging angles appear once at least ${MIN_CLASSIFIED} creatives have been classified (${classified.length} so far).`);
  }
  return { insights: out, withheld };
}

// Pending: analyses still running.
export const DASH_RECENT = 5;
