// How results are presented, in one place, so the app and the PDF say the same
// thing. Pure functions over the stored analysis: no new AI calls, no new
// storage. Internal criterion names stay as they are in the database; this maps
// them to the words a strategist would use.

import type { FixPlan, Format, Platform } from "./data";
import {
  CATEGORIES,
  estimateReadiness,
  type Assessment,
  type Category,
  type StrategicStatus,
  type TechnicalStatus,
} from "./methodology";
import { formatClock, ratioLabel } from "./format";
import { displayName } from "./labels";
import { PROVENANCE_LABEL, type Provenance } from "./methodology";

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

// Colour for a readiness score. Green only when it is ready for review; red
// only when significant revision is recommended. Not a launch gate.
export function readinessTone(score: number): "good" | "amber" | "bad" {
  return score >= 85 ? "good" : score >= 50 ? "amber" : "bad";
}

// "Video · 16:9" from the file's own dimensions. Never assumes a ratio: an asset
// whose size wasn't recorded just says "Video".
export function assetShapeLabel(a: { format: Format; width?: number | null; height?: number | null }): string {
  const ratio = a.width && a.height ? ratioLabel(a.width, a.height) : null;
  return [a.format === "video" ? "Video" : "Static", ratio].filter(Boolean).join(" · ");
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

// Where a finding's evidence comes from. The first four are how the app obtained
// it; "requirement" is a published platform rule, checked against an official source.
export type EvidenceSource = Provenance | "requirement";
export const EVIDENCE_LABEL: Record<EvidenceSource, string> = { ...PROVENANCE_LABEL, requirement: "Published platform requirement" };

type RecommendationBase = Omit<Recommendation, "evidence" | "placements">;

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
  // Where the supporting evidence comes from, in the report's own vocabulary:
  // a measurement of the file, sampled frames, an AI judgement or best practice.
  evidence: EvidenceSource[];
  // The placements this task matters for (those whose assessment flags the same
  // criteria). Empty when there is a single placement.
  placements: Platform[];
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

// First clause of an instruction as a title, in sentence case. A long clause is
// shortened at a natural break (a comma or "and"), never cut mid-phrase and never
// ended with an ellipsis: a title that trails off is worse than a longer one.
function actionTitle(instruction: string): string {
  let first = instruction.split(/(?<=[.;])\s|\s[–—-]\s/)[0].replace(/[.;]+$/, "").trim();
  const words = first.split(/\s+/);
  if (words.length > 14) {
    const upto = words.slice(0, 18).join(" ");
    const breaks = [upto.lastIndexOf(","), upto.lastIndexOf(" and ")].filter((i) => i > 20);
    if (breaks.length) first = upto.slice(0, Math.max(...breaks)).replace(/[,\s]+$/, "");
  }
  return first.charAt(0).toUpperCase() + first.slice(1);
}

// What a piece of advice can actually change. A recommendation only claims a
// criterion when its own words are about that criterion: adding captions does
// not fix missing opening audio, and moving an end card does not fix how long
// the product is visible. Keyed by the internal criterion names.
const FIXES: Record<string, RegExp> = {
  // Opening audio is about sound starting. "Works when silent" is a captions
  // point, so silence is only counted when the advice is about the start of the sound.
  "Hook window audio onset": /\b(voice\s?over|voiceover|music|narrat\w*|sound effects?|sfx|soundtrack|audio (?:in|from|at|within|starts?|begins?)|start(?:s|ing)? the (?:audio|sound)|bring in (?:audio|sound))\b/i,
  "Hook window motion detected": /\b(motion|movement|action|dynamic|animat\w*|open(?:ing)? (?:on|with)|first (?:frame|second))\b/i,
  "Hook window face detected": /\b(face|person|people|presenter|talent|human|spokes\w+|speaker|someone)\b/i,
  "Hook window text on screen": /\b(text|caption\w*|subtitle\w*|headline|title|super\w*|on-screen|statement|lower[- ]third)\b/i,
  "Message clarity in hook window": /\b(message|statement|offer|headline|value proposition|clear|hook|open(?:ing)?)\b/i,
  "On-screen text coverage": /\b(caption\w*|subtitle\w*|text|on-screen|super\w*)\b/i,
  "Sound-off redundancy": /\b(caption\w*|subtitle\w*|text|on-screen|sound[- ]off|muted|silent)\b/i,
  "Text legibility & hold time": /\b(legib\w*|contrast|font|size|readab\w*|hold|longer on screen|read)\b/i,
  // Introducing the product sooner. An end card or a closing logo is the opposite
  // end of the ad and says nothing about when the product first appears.
  "Product first appearance": /\b(introduc\w*|earlier|sooner|first (?:\d+|few|couple of) seconds?|open(?:ing)? (?:with|on) the product|show (?:the )?product (?:first|early|from the start)|bring (?:the )?product (?:in|forward))\b/i,
  "Product visible duration": /\b(product|brand|logo|pack\s?shot|keep .* (?:in view|on screen|visible)|longer|throughout)\b/i,
  // Pace means how often the picture changes, not just that something is removed.
  "Cut frequency vs platform pacing": /\b(pace|pacing|cut (?:more|every|faster|rate)|shorter shots?|shot length|quick(?:er)? cuts?|more cuts|edit (?:faster|tighter)|tighten (?:the )?(?:edit|cuts?|pacing))\b/i,
  // Only advice about the total running time. Trimming a section is not the same
  // as shortening the creative, so "trim" alone doesn't count.
  "Duration": /\b(overall length|total length|running time|duration|shorter (?:version|cut)|\d+\s?s(?:ec\w*)? (?:version|cut)|\d+[- ]second (?:version|cut))\b/i,
  "Safe-zone overlap across full runtime": /\b(safe|margin|crop\w*|reposition|layout|ui|interface|overlay|keep .* (?:clear|inside))\b/i,
  "Safe-zone overlap": /\b(safe|margin|crop\w*|reposition|layout|ui|interface|overlay|keep .* (?:clear|inside))\b/i,
  "Native feel vs polished ad": /\b(native|ugc|authentic|polish\w*|organic|handheld|creator)\b/i,
  "On-screen text legibility": /\b(legib\w*|contrast|font|size|readab\w*)\b/i,
  "Product framing & legibility": /\b(product|framing|crop\w*|centre|center|larger|bigger)\b/i,
  "Scroll-stopping composition": /\b(composition|layout|focal|contrast|bold|headline|image)\b/i,
  "Message clarity at a glance": /\b(message|headline|clear|simplif\w*|copy|offer)\b/i,
};

export function canAddress(text: string, criterion: string): boolean {
  const re = FIXES[criterion];
  return !!re && re.test(text);
}

// The standard task for each kind of gap, used when nothing in the fix plan
// covers it. Each group's wording is about exactly the criteria it lists.
const GROUPS: { id: string; title: string; edit: string; criteria: string[] }[] = [
  { id: "opening", title: "Strengthen the opening", edit: "Show the subject and state the main message clearly in the first seconds, before a viewer can scroll past.", criteria: ["Hook window motion detected", "Hook window face detected", "Message clarity in hook window", "Scroll-stopping composition", "Message clarity at a glance"] },
  { id: "audio", title: "Start the audio in the opening", edit: "Bring in music, a voiceover or sound effects within the first second.", criteria: ["Hook window audio onset"] },
  { id: "captions", title: "Add captions and on-screen text", edit: "Add burned-in captions or key lines on screen so the ad makes sense with the sound off.", criteria: ["On-screen text coverage", "Sound-off redundancy", "Hook window text on screen"] },
  { id: "legibility", title: "Improve text legibility", edit: "Increase text size and contrast, and hold each line on screen long enough to read.", criteria: ["Text legibility & hold time", "On-screen text legibility"] },
  { id: "product", title: "Show the product earlier and for longer", edit: "Introduce the product sooner and keep it in view for more of the runtime.", criteria: ["Product first appearance", "Product visible duration", "Product framing & legibility"] },
  { id: "pace", title: "Tighten the edit", edit: "Cut more often so the picture changes at the pace this placement rewards.", criteria: ["Cut frequency vs platform pacing"] },
  { id: "length", title: "Consider a shorter cut for this placement", edit: "If this creative will run on a placement that favours shorter ads, a cut closer to its recommended length may suit it better. The full version can stay where length isn't a constraint.", criteria: ["Duration"] },
  { id: "safezone", title: "Keep key elements inside the safe zones", edit: "Move text, logos and product away from the screen edges the placement's interface covers.", criteria: ["Safe-zone overlap across full runtime", "Safe-zone overlap"] },
  { id: "style", title: "Make the style feel native", edit: "Move towards a more native, less polished look that suits the platform.", criteria: ["Native feel vs polished ad"] },
];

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
  durationSeconds?: number | null;
  // Every placement's assessment, the primary first, so a task can say which
  // placements it matters for. Optional: with one placement there is nothing to say.
  assessments?: Assessment[];
}): Recommendation[] {
  const { assessment: a, topFix, fixPlan, frameTimes = [], durationSeconds } = args;
  const out: RecommendationBase[] = [];
  const nearestFrame = (t: number | undefined) => (t === undefined || frameTimes.length === 0 ? null : frameTimes.reduce((c, f) => (Math.abs(f - t) < Math.abs(c - t) ? f : c)));
  const gaps = a.strategic.filter((r) => r.status === "weak" || r.status === "opportunity").sort((x, y) => (x.status === y.status ? y.weight - x.weight : x.status === "weak" ? -1 : 1));
  const gapByName = new Map(gaps.map((g) => [g.name, g]));
  const covered = new Set<string>();
  const cover = (names: string[]) => names.forEach((n) => covered.add(n.toLowerCase()));

  if (topFix.title) {
    // The fix plan usually carries the concrete edit for the top fix; use it
    // rather than repeating the title as the instruction.
    const merged = (fixPlan?.changes ?? []).find((c) => overlap(`${c.target} ${c.instruction}`, `${topFix.title} ${topFix.body}`) >= 0.5);
    const text = `${topFix.title} ${topFix.body} ${merged?.instruction ?? ""}`;
    // Only the criteria the change can actually address, from what the model claimed.
    const raw = topFix.criteria.filter((c) => canAddress(text, c));
    const times = normaliseTimes(topFix.timestamps ?? [], durationSeconds);
    out.push({
      id: "top",
      kind: "top",
      title: topFix.title.replace(/[.]+$/, ""),
      priority: topFix.priority ?? "high",
      timestamps: times,
      frameT: nearestFrame(times[0]),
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
    const text = `${c.target} ${c.instruction}`;
    const linked = gaps.filter((g) => canAddress(text, g.name) && !covered.has(g.name.toLowerCase())).slice(0, 4);
    const ts = normaliseTimes(timestampsIn(c.instruction), durationSeconds);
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

  // Anything still unaddressed becomes one standard task per kind of gap. The
  // wording of each task is about exactly the criteria it lists, so a task never
  // claims something it can't fix.
  const placed = new Set<string>();
  for (const g of GROUPS) {
    const rest = g.criteria.filter((n) => gapByName.has(n) && !covered.has(n.toLowerCase()));
    if (rest.length === 0) continue;
    rest.forEach((n) => placed.add(n));
    const items = rest.map((n) => gapByName.get(n)!);
    out.push({
      id: `group-${g.id}`,
      kind: "category",
      title: g.title,
      priority: items.some((r) => r.status === "weak") ? "medium" : "low",
      timestamps: [],
      frameT: null,
      issue: items[0].evidence,
      edit: g.edit,
      benefit: "",
      criteria: rest.map(displayName),
      criteriaRaw: rest,
    });
  }
  // A criterion no group knows about is still listed, on its own.
  for (const g of gaps) {
    if (covered.has(g.name.toLowerCase()) || placed.has(g.name)) continue;
    out.push({ id: `other-${g.name}`, kind: "category", title: `Improve ${displayName(g.name).toLowerCase()}`, priority: g.status === "weak" ? "medium" : "low", timestamps: [], frameT: null, issue: g.evidence, edit: "", benefit: "", criteria: [displayName(g.name)], criteriaRaw: [g.name] });
  }

  const merged = consolidate(out);
  const rank = { high: 0, medium: 1, low: 2 } as const;
  return merged
    .map((r) => ({ ...r, evidence: evidenceFor(r, a), placements: placementsFor(r, args.assessments ?? [a]) }))
    .sort((x, y) => (x.kind === "top" ? -1 : y.kind === "top" ? 1 : rank[x.priority] - rank[y.priority]));
}

// Which standard group of work each criterion belongs to. Two tasks about criteria
// in the same group are one piece of editing, however the model happened to phrase
// them ("add captions", "make it work with the sound off", "put text in the opening").
const GROUP_OF = new Map<string, string>(GROUPS.flatMap((g) => g.criteria.map((c) => [c, g.id] as const)));

// Folds tasks that ask for the same change into one, so the revision brief is a
// short list of distinct edits and not several rewordings of one. The top fix
// leads: anything in its group merges into it rather than appearing again beneath it.
// The groups a piece of advice is about, from its own words as well as the criteria it
// was linked to. A fix-plan edit often links to no criterion (the top fix already
// claimed it), but "add captions" is still the same edit as the top fix's captions.
//
// These patterns are deliberately stricter than the relevance rules above. Those ask
// "could this advice fix that criterion?", and a bare word like "text" is enough; this
// asks "is this the same piece of editing?", where moving an end card's text out of the
// bottom margin must not be folded into adding captions. The opening group is left out:
// its wording ("clear", "open", "message") is too common to say two edits are one.
const GROUP_TEXT: Record<string, RegExp> = {
  audio: /\b(voice\s?over|voiceover|music|narrat\w*|sound effects?|sfx|soundtrack|start(?:s|ing)? the (?:audio|sound)|bring in (?:audio|sound))\b/i,
  captions: /\b(caption\w*|subtitle\w*|burned[- ]in|sound[- ]off|muted|on[- ]?screen|text on screen)\b/i,
  legibility: /\b(legib\w*|contrast|font|readab\w*|hold (?:each|every|the) (?:line|text)|longer on screen)\b/i,
  product: /\b(introduce the product|show (?:the )?product|bring (?:the )?product|product (?:earlier|sooner|first)|keep (?:the )?product)\b/i,
  pace: /\b(pace|pacing|cut (?:more|every|faster)|cutting|shorter shots?|shot length|quick(?:er)? cuts?|more cuts|edit (?:faster|tighter)|tighten (?:the )?(?:edit|cuts?|pacing))\b/i,
  length: /\b(overall length|total length|running time|shorter (?:version|cut)|\d+\s?s(?:ec\w*)? (?:version|cut)|\d+[- ]second (?:version|cut))\b/i,
  safezone: /\b(safe[- ]?zones?|margin|crop\w*|reposition|interface|keep .* (?:clear|inside))\b/i,
  style: /\b(native|ugc|authentic|handheld|less polished)\b/i,
};

function groupsFromText(text: string): string[] {
  return Object.entries(GROUP_TEXT)
    .filter(([, re]) => re.test(text))
    .map(([id]) => id);
}

function consolidate(tasks: RecommendationBase[]): RecommendationBase[] {
  const groupsOf = (t: RecommendationBase) =>
    new Set([...t.criteriaRaw.map((c) => GROUP_OF.get(c)), ...(t.kind === "technical" ? [] : groupsFromText(`${t.title} ${t.edit}`))].filter((g): g is string => !!g));
  const out: RecommendationBase[] = [];
  const keys: Set<string>[] = [];
  for (const t of tasks) {
    // A confirmed technical failure is always its own task.
    if (t.kind === "technical") { out.push(t); keys.push(new Set()); continue; }
    const g = groupsOf(t);
    const hit = out.findIndex((o, i) => o.kind !== "technical" && (overlap(`${o.title} ${o.edit}`, `${t.title} ${t.edit}`) >= 0.6 || [...g].some((x) => keys[i].has(x))));
    if (hit < 0) { out.push(t); keys.push(g); continue; }
    const base = out[hit];
    const rank = { high: 0, medium: 1, low: 2 } as const;
    // Add this task's edit as a further step, unless it only repeats what's there.
    const extra = t.edit && overlap(base.edit, t.edit) < 0.6 ? t.edit : "";
    out[hit] = {
      ...base,
      edit: [base.edit, extra].filter(Boolean).join(" "),
      issue: base.issue || t.issue,
      benefit: base.benefit || t.benefit,
      priority: rank[t.priority] < rank[base.priority] ? t.priority : base.priority,
      timestamps: [...new Set([...base.timestamps, ...t.timestamps])].sort((x, y) => x - y).slice(0, 4),
      frameT: base.frameT ?? t.frameT,
      criteria: [...new Set([...base.criteria, ...t.criteria])],
      criteriaRaw: [...new Set([...base.criteriaRaw, ...t.criteriaRaw])],
    };
    g.forEach((x) => keys[hit].add(x));
  }
  return out;
}

// The kinds of evidence behind a task, read from the criteria it addresses.
function evidenceFor(r: RecommendationBase, a: Assessment): EvidenceSource[] {
  const out = new Set<EvidenceSource>();
  for (const name of r.criteriaRaw) {
    const s = a.strategic.find((x) => x.name === name);
    if (s) out.add(s.source);
    else if (a.technical.some((x) => x.name === name)) out.add("requirement");
  }
  // A suggestion that isn't tied to a measured criterion is the model's own advice.
  return out.size ? [...out] : ["ai"];
}

// The placements a task matters for: those whose own assessment flags the same criteria.
function placementsFor(r: RecommendationBase, assessments: Assessment[]): Platform[] {
  if (assessments.length < 2) return [];
  return assessments
    .filter((x) => r.criteriaRaw.some((name) => x.strategic.some((s) => s.name === name && (s.status === "weak" || s.status === "opportunity")) || x.technical.some((t) => t.name === name && t.status === "fail")))
    .map((x) => x.platform);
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

// Times for a recommendation, sorted, de-duplicated and kept inside the asset.
// A reversed pair ("0:33 to 0:27") becomes the same two times in order, and
// anything beyond the end of the asset is dropped rather than shown.
export function normaliseTimes(times: number[], durationSeconds?: number | null): number[] {
  const limit = durationSeconds && durationSeconds > 0 ? durationSeconds : Infinity;
  return [...new Set(times.filter((t) => Number.isFinite(t) && t >= 0 && t <= limit).map((t) => Math.round(t)))].sort((a, b) => a - b);
}

// One time, a short run written as a range, or separate moments listed. Two
// times far apart are two edits, not one stretch of footage.
const RANGE_GAP_SECONDS = 8;
export function timestampLabel(ts: number[]): string {
  const t = [...new Set(ts)].sort((x, y) => x - y);
  if (t.length === 0) return "";
  if (t.length === 1) return formatClock(t[0]);
  if (t.length === 2 && t[1] - t[0] <= RANGE_GAP_SECONDS) return `${formatClock(t[0])}–${formatClock(t[1])}`;
  return t.map((x) => formatClock(x)).join(", ");
}

// Opening lines suit every objective; calls to action only when the campaign
// is about getting someone to act. With no objective chosen, none is assumed.
export function showCtaSuggestions(objective: string | null | undefined): boolean {
  return objective === "traffic" || objective === "leads" || objective === "sales" || objective === "retargeting";
}

// ---------------------------------------------------------------------
// Counts: one definition, used everywhere
// ---------------------------------------------------------------------

// The numbers a report quotes, defined once so the overview, the recommendations,
// the assessment, the shared page and the PDF can never disagree. They measure
// different things on purpose, and each has one name:
//
//   findings            strategic criteria rated Weak or Opportunity: the things the
//                       assessment says could be better (weak + opportunity)
//   weak, opportunity   the two parts of that
//   tasks               distinct recommended editing tasks in the revision brief.
//                       Several findings can be fixed by one edit, so this is
//                       usually fewer than the findings
//   highPriority        tasks that are high priority and still open
//   technicalFailed     requirements confirmed against an official source and not met
//   unverified          checks that could not be confirmed (technical or strategic)
//   resolved            tasks the team has marked resolved (not verified by a revision)
//
// Counted for the primary placement, the same assessment the revision brief is
// built from.
export type ReportCounts = {
  findings: number;
  weak: number;
  opportunity: number;
  tasks: number;
  openTasks: number;
  highPriority: number;
  resolved: number;
  technicalFailed: number;
  unverified: number;
};

export function reportCounts(a: Assessment, recs: Recommendation[], status: Record<string, string> = {}): ReportCounts {
  const weak = a.strategic.filter((r) => r.status === "weak").length;
  const opportunity = a.strategic.filter((r) => r.status === "opportunity").length;
  const isOpen = (r: Recommendation) => (status[r.id] ?? "outstanding") === "outstanding" || status[r.id] === "in_progress";
  const open = recs.filter(isOpen);
  return {
    findings: weak + opportunity,
    weak,
    opportunity,
    tasks: recs.length,
    openTasks: open.length,
    highPriority: open.filter((r) => r.priority === "high").length,
    resolved: recs.filter((r) => status[r.id] === "resolved").length,
    technicalFailed: a.technical.filter((r) => r.status === "fail").length,
    unverified: a.technical.filter((r) => r.status === "unverified").length + a.strategic.filter((r) => r.status === "unverified").length,
  };
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

// The same chips on every surface that shows them.
export function countChips(c: ReportCounts): { text: string; tone?: "fail" }[] {
  return [
    { text: plural(c.findings, "assessment finding", "assessment findings") },
    { text: plural(c.tasks, "editing task", "editing tasks") },
    ...(c.highPriority > 0 ? [{ text: `${c.highPriority} high priority` }] : []),
    { text: plural(c.technicalFailed, "confirmed technical issue", "confirmed technical issues"), tone: c.technicalFailed > 0 ? ("fail" as const) : undefined },
    ...(c.unverified > 0 ? [{ text: `${c.unverified} unable to verify` }] : []),
  ];
}
