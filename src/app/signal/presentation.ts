// How results are presented, in one place, so the app and the PDF say the same
// thing. Pure functions over the stored analysis: no new AI calls, no new
// storage. Internal criterion names stay as they are in the database; this maps
// them to the words a strategist would use.

import type { FixPlan, Format } from "./data";
import {
  CATEGORIES,
  estimateReadiness,
  type Assessment,
  type Category,
  type StrategicStatus,
  type TechnicalStatus,
} from "./methodology";
import { formatClock } from "./format";
import { displayName } from "./labels";

// ---------------------------------------------------------------------
// Terminology
// ---------------------------------------------------------------------

export { displayName };

const CATEGORY_LABEL: Record<Category, string> = {
  Hook: "Opening hook",
  Message: "Messaging",
  Product: "Brand and product visibility",
  Pacing: "Pacing",
  "Sound-off": "Sound-off experience",
  Craft: "Creative craft",
  "Platform fit": "Platform suitability",
};

export function categoryLabel(c: Category): string {
  return CATEGORY_LABEL[c];
}

// "Fail" is reserved for a requirement that is objectively not met.
export const TECH_WORD: Record<TechnicalStatus, string> = { pass: "Pass", fail: "Fail", na: "Not applicable", unverified: "Unable to verify" };
export const STRAT_WORD: Record<StrategicStatus, string> = { strong: "Strong", opportunity: "Opportunity", weak: "Weak", na: "Not applicable", unverified: "Unable to verify" };

// A clean title from an upload name: no extension, separators turned into
// spaces. The raw filename stays available as metadata.
export function readableTitle(filename: string): string {
  const base = filename.replace(/\.[a-z0-9]{2,4}$/i, "").replace(/[_]+/g, " ").replace(/\s*-\s*/g, " – ").replace(/\s+/g, " ").trim();
  return base || filename;
}

// ---------------------------------------------------------------------
// Technical summary
// ---------------------------------------------------------------------

// "All met" only when every applicable requirement was actually verified.
export function technicalSummary(a: Assessment): { met: number; failed: number; unverified: number; text: string } {
  const applicable = a.technical.filter((t) => t.status !== "na");
  const met = applicable.filter((t) => t.status === "pass").length;
  const failed = applicable.filter((t) => t.status === "fail").length;
  const unverified = applicable.filter((t) => t.status === "unverified").length;
  let text: string;
  if (applicable.length === 0) text = "Not applicable";
  else if (failed === 0 && unverified === 0) text = "All met";
  else if (failed === 0 && met === 0) text = "Unable to verify";
  else text = [met > 0 ? `${met} met` : null, failed > 0 ? `${failed} not met` : null, unverified > 0 ? `${unverified} unable to verify` : null].filter(Boolean).join(" · ");
  return { met, failed, unverified, text };
}

// ---------------------------------------------------------------------
// Category scores
// ---------------------------------------------------------------------

export type CategoryScore = { category: Category; label: string; score: number; strong: number; total: number };

export function categoryScores(a: Assessment): CategoryScore[] {
  const points: Record<StrategicStatus, number | null> = { strong: 1, opportunity: 0.5, weak: 0, na: null, unverified: null };
  return CATEGORIES.map((category) => {
    const rows = a.strategic.filter((r) => r.category === category && points[r.status] !== null);
    if (rows.length === 0) return null;
    const sum = rows.reduce((t, r) => t + (points[r.status] as number), 0);
    return { category, label: CATEGORY_LABEL[category], score: Math.round((sum / rows.length) * 100), strong: rows.filter((r) => r.status === "strong").length, total: rows.length };
  }).filter((x): x is CategoryScore => x !== null);
}

// ---------------------------------------------------------------------
// Placement comparison
// ---------------------------------------------------------------------

export type MatrixRow = { name: string; kind: "technical" | "strategic"; cells: { platform: string; word: string; tone: "good" | "warn" | "bad" | "neutral" }[]; differs: boolean };

const STRAT_TONE: Record<StrategicStatus, "good" | "warn" | "bad" | "neutral"> = { strong: "good", opportunity: "warn", weak: "bad", na: "neutral", unverified: "neutral" };
const TECH_TONE: Record<TechnicalStatus, "good" | "warn" | "bad" | "neutral"> = { pass: "good", fail: "bad", na: "neutral", unverified: "neutral" };

// One row per criterion, one column per placement. A row where the placements
// differ is flagged so the table can lead with the differences.
export function placementMatrix(assessments: Assessment[], labelOf: (p: Assessment["platform"]) => string): MatrixRow[] {
  const rows: MatrixRow[] = [];
  const names = (pick: (a: Assessment) => string[]) => [...new Set(assessments.flatMap(pick))];
  for (const name of names((a) => a.technical.map((t) => t.name))) {
    const cells = assessments.map((a) => {
      const t = a.technical.find((x) => x.name === name);
      return { platform: labelOf(a.platform), word: t ? TECH_WORD[t.status] : "–", tone: t ? TECH_TONE[t.status] : ("neutral" as const) };
    });
    rows.push({ name: displayName(name), kind: "technical", cells, differs: new Set(cells.map((c) => c.word)).size > 1 });
  }
  for (const name of names((a) => a.strategic.map((s) => s.name))) {
    const cells = assessments.map((a) => {
      const s = a.strategic.find((x) => x.name === name);
      return { platform: labelOf(a.platform), word: s ? STRAT_WORD[s.status] : "–", tone: s ? STRAT_TONE[s.status] : ("neutral" as const) };
    });
    rows.push({ name: displayName(name), kind: "strategic", cells, differs: new Set(cells.map((c) => c.word)).size > 1 });
  }
  return rows;
}

// ---------------------------------------------------------------------
// Recommendations: a revision brief
// ---------------------------------------------------------------------

export type RecStatus = "outstanding" | "in_progress" | "resolved" | "dismissed";
export const REC_STATUSES: { id: RecStatus; label: string }[] = [
  { id: "outstanding", label: "Outstanding" },
  { id: "in_progress", label: "In progress" },
  { id: "resolved", label: "Resolved" },
  { id: "dismissed", label: "Dismissed" },
];
export function isRecStatus(v: unknown): v is RecStatus {
  return REC_STATUSES.some((s) => s.id === v);
}

export type Recommendation = {
  // Stable across re-renders so a status can be stored against it.
  id: string;
  kind: "top" | "edit" | "technical" | "category";
  title: string;
  priority: "high" | "medium" | "low";
  timestamps: number[];
  // The sampled frame nearest the first timestamp, when there is one.
  frameT: number | null;
  issue: string;
  edit: string;
  benefit: string;
  // Display names of the assessment criteria this one change addresses.
  criteria: string[];
  // Internal names, for estimating the effect.
  criteriaRaw: string[];
};

const WORDS = (t: string) => new Set(t.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w.length > 3));
function overlap(a: string, b: string): number {
  const x = WORDS(a);
  const y = WORDS(b);
  if (x.size === 0 || y.size === 0) return 0;
  let shared = 0;
  for (const w of x) if (y.has(w)) shared++;
  return shared / Math.min(x.size, y.size);
}

function timestampsIn(text: string): number[] {
  return [...new Set([...text.matchAll(/\b(\d{1,2}):([0-5]\d)\b/g)].map((m) => Number(m[1]) * 60 + Number(m[2])))].slice(0, 4);
}

// First clause of an instruction as a title, in sentence case.
function actionTitle(instruction: string): string {
  const first = instruction.split(/(?<=[.;])\s|\s[–—-]\s/)[0].replace(/[.;]+$/, "").trim();
  const words = first.split(/\s+/);
  const cut = words.length > 11 ? `${words.slice(0, 11).join(" ")}…` : first;
  return cut.charAt(0).toUpperCase() + cut.slice(1);
}

// Which categories a fix-plan target is about.
function categoriesFor(target: string): Category[] {
  const t = target.toLowerCase();
  if (/hook|open|headline|title/.test(t)) return ["Hook", "Message"];
  if (/problem|demo|product/.test(t)) return ["Product", "Message"];
  if (/proof/.test(t)) return ["Message", "Product"];
  if (/offer|cta|call/.test(t)) return ["Message"];
  if (/layout|safe/.test(t)) return ["Platform fit", "Craft"];
  if (/text|caption|sound/.test(t)) return ["Sound-off", "Message"];
  return ["Pacing", "Craft", "Sound-off"];
}

const CATEGORY_EDIT: Record<Category, string> = {
  Hook: "Make the subject and the main message clear in the opening seconds, before a viewer can scroll past.",
  Message: "State the core message plainly and early, in words on screen as well as in audio.",
  Product: "Show the product earlier and keep it in view for more of the runtime.",
  Pacing: "Tighten the edit so the picture changes more often.",
  "Sound-off": "Add captions or on-screen text so the ad makes sense with the sound off.",
  Craft: "Improve text legibility and give on-screen text enough time to read.",
  "Platform fit": "Adjust the layout, length and framing to suit this placement.",
};

const TECH_EDIT: Record<string, string> = {
  "Aspect ratio": "Re-export in an aspect ratio the placement accepts.",
  "Minimum resolution": "Re-export at or above the placement's minimum resolution.",
  "Video length limits": "Trim or extend the video to fit the placement's length limits.",
};

export function buildRecommendations(args: {
  assessment: Assessment;
  topFix: { title: string; body: string; criteria: string[]; timestamps?: number[]; benefit?: string; priority?: "high" | "medium" | "low" | null };
  fixPlan: FixPlan | null;
  format: Format;
  frameTimes?: number[];
}): Recommendation[] {
  const { assessment: a, topFix, fixPlan, frameTimes = [] } = args;
  const out: Recommendation[] = [];
  const nearestFrame = (t: number | undefined) => (t === undefined || frameTimes.length === 0 ? null : frameTimes.reduce((c, f) => (Math.abs(f - t) < Math.abs(c - t) ? f : c)));
  const gaps = a.strategic.filter((r) => r.status === "weak" || r.status === "opportunity").sort((x, y) => (x.status === y.status ? y.weight - x.weight : x.status === "weak" ? -1 : 1));
  const covered = new Set<string>();
  const cover = (names: string[]) => names.forEach((n) => covered.add(n.toLowerCase()));

  if (topFix.title) {
    const raw = topFix.criteria;
    // The fix plan usually carries the concrete edit for the top fix; use it
    // rather than repeating the title as the instruction.
    const merged = (fixPlan?.changes ?? []).find((c) => overlap(`${c.target} ${c.instruction}`, `${topFix.title} ${topFix.body}`) >= 0.5);
    out.push({
      id: "top",
      kind: "top",
      title: topFix.title.replace(/[.]+$/, ""),
      priority: topFix.priority ?? "high",
      timestamps: topFix.timestamps ?? [],
      frameT: nearestFrame(topFix.timestamps?.[0]),
      issue: topFix.body,
      edit: merged?.instruction ?? "",
      benefit: topFix.benefit ?? "",
      criteria: raw.map(displayName),
      criteriaRaw: raw,
    });
    cover(raw);
  }

  // Edits from the fix plan, merged into the top fix when they say the same thing.
  (fixPlan?.changes ?? []).forEach((c, i) => {
    if (topFix.title && overlap(`${c.target} ${c.instruction}`, `${topFix.title} ${topFix.body}`) >= 0.5) return;
    const cats = categoriesFor(c.target);
    const linked = gaps.filter((g) => cats.includes(g.category) && !covered.has(g.name.toLowerCase())).slice(0, 3);
    const ts = timestampsIn(c.instruction);
    out.push({
      id: `edit-${i}`,
      kind: "edit",
      title: actionTitle(c.instruction),
      priority: linked.some((l) => l.status === "weak") ? "high" : i >= 2 ? "low" : "medium",
      timestamps: ts,
      frameT: nearestFrame(ts[0]),
      issue: linked[0] ? linked[0].evidence : "",
      edit: c.instruction,
      benefit: "",
      criteria: linked.map((l) => displayName(l.name)),
      criteriaRaw: linked.map((l) => l.name),
    });
    cover(linked.map((l) => l.name));
  });

  // A confirmed technical failure is always its own task.
  for (const t of a.technical.filter((x) => x.status === "fail")) {
    out.push({
      id: `tech-${t.name}`,
      kind: "technical",
      title: `Resolve: ${displayName(t.name)}`,
      priority: "high",
      timestamps: [],
      frameT: null,
      issue: t.evidence,
      edit: TECH_EDIT[t.name] ?? "Re-export so the requirement is met.",
      benefit: "",
      criteria: [displayName(t.name)],
      criteriaRaw: [t.name],
    });
  }

  // Anything still unaddressed, one task per category rather than one per criterion.
  for (const category of CATEGORIES) {
    const rest = gaps.filter((g) => g.category === category && !covered.has(g.name.toLowerCase()));
    if (rest.length === 0) continue;
    out.push({
      id: `category-${category}`,
      kind: "category",
      title: `Improve ${CATEGORY_LABEL[category].toLowerCase()}`,
      priority: rest.some((r) => r.status === "weak") ? "medium" : "low",
      timestamps: [],
      frameT: null,
      issue: rest[0].evidence,
      edit: CATEGORY_EDIT[category],
      benefit: "",
      criteria: rest.map((r) => displayName(r.name)),
      criteriaRaw: rest.map((r) => r.name),
    });
  }

  const rank = { high: 0, medium: 1, low: 2 } as const;
  return out.sort((x, y) => (x.kind === "top" ? -1 : y.kind === "top" ? 1 : rank[x.priority] - rank[y.priority]));
}

// Estimated readiness if every open recommendation were done. Labelled as an
// estimate wherever it is shown.
export function estimateAfter(a: Assessment, recs: Recommendation[], currentScore: number): { estimate: number; delta: number } | null {
  const names = recs.flatMap((r) => r.criteriaRaw);
  const r = estimateReadiness(a, names);
  if (!r || r.delta <= 0) return null;
  // Never promise a perfect score: even a finished revision is only expected to
  // land near the top of the range.
  return { estimate: Math.min(95, currentScore + r.delta), delta: r.delta };
}

export function timestampLabel(ts: number[]): string {
  if (ts.length === 0) return "";
  return ts.length === 1 ? formatClock(ts[0]) : `${formatClock(ts[0])}–${formatClock(ts[ts.length - 1])}`;
}

// Opening lines suit every objective; calls to action only when the campaign
// is about getting someone to act. With no objective chosen, none is assumed.
export function showCtaSuggestions(objective: string | null | undefined): boolean {
  return objective === "traffic" || objective === "leads" || objective === "sales" || objective === "retargeting";
}
