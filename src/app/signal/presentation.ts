// How results are presented, in one place, so the app and the PDF say the same
// thing. Pure functions over the stored analysis: no new AI calls, no new
// storage. Internal criterion names stay as they are in the database; this maps
// them to the words a strategist would use.

import type { AssetFormat, FixPlan, Format, Platform } from "./data";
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
import { checkInstruction, splitInstruction } from "@/lib/signal/instructions";
import { DELIBERATE_PACE, HUMAN_LED, type CreativeContext } from "@/lib/signal/applicability";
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
// The tone each status is drawn in, so every screen colours a status the same way.
export type StatusToneName = "good" | "amber" | "bad" | "neutral";
export const TECH_BADGE_TONE: Record<TechnicalStatus, StatusToneName> = { pass: "good", fail: "bad", na: "neutral", unverified: "neutral" };
export const STRAT_BADGE_TONE: Record<StrategicStatus, StatusToneName> = { strong: "good", opportunity: "amber", weak: "bad", na: "neutral", unverified: "neutral" };

// A clean title from an upload name: no extension, separators turned into
// spaces. The raw filename stays available as metadata.
// The name to show for a creative: what the team called it, otherwise a readable form of the file name. The file name itself is never changed.
export function assetTitle(a: { filename: string; displayName?: string | null }): string {
  return a.displayName?.trim() || readableTitle(a.filename);
}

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
export function assetShapeLabel(a: { format: AssetFormat; slideCount?: number; width?: number | null; height?: number | null }): string {
  const ratio = a.width && a.height ? ratioLabel(a.width, a.height) : null;
  // A carousel says how many slides it has instead of a duration.
  if (a.format === "carousel") return ["Carousel", a.slideCount ? `${a.slideCount} slides` : null, ratio].filter(Boolean).join(" · ");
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

// How much of the technical side the readiness score stands on, in words. "Verified" is only said of what was verified:
// no confirmed failure is not the same as confirmed compliance, and a score with no verified technical check is the
// strategic score alone. Shown beside the score and in the answers, never a green tick.
export type TechnicalBasis = { state: "verified" | "partial" | "failed" | "unverified" | "none"; note: string | null; line: string };
export function technicalBasis(a: Assessment): TechnicalBasis {
  const applicable = a.technical.filter((t) => t.status !== "na");
  const passed = applicable.filter((t) => t.status === "pass").length;
  const failed = applicable.filter((t) => t.status === "fail").length;
  const unverified = applicable.filter((t) => t.status === "unverified").length;
  const n = (k: number) => `${k} technical requirement${k === 1 ? "" : "s"}`;
  if (applicable.length === 0) return { state: "none", note: null, line: "No technical requirements apply to this creative." };
  if (failed > 0) return { state: "failed", note: null, line: `${n(failed)} confirmed not met.` };
  if (passed === 0) return { state: "unverified", note: "No technical requirement could be verified, so technical compliance has not been established. This readiness score rests on the strategic criteria alone.", line: "Technical compliance has not been established: no requirement could be verified." };
  if (unverified > 0) return { state: "partial", note: null, line: `${n(passed)} verified as met; ${unverified} could not be verified, so full compliance is not established.` };
  return { state: "verified", note: null, line: `All ${n(passed)} verified as met.` };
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

// A title is a complete short phrase that names the change, never a clause cut from an instruction. Full stops inside abbreviations
// (e.g., i.e., vs., etc.), numbers (0.5, v2.1) and prices ($4.99) are not sentence ends, and an example ("e.g. ...") belongs in the
// edit, not the heading.
const ABBREV = /\b(e\.g|i\.e|vs|etc|approx|cf|incl|no)\.(?=\s|,|$)/gi;
const DOT = "\u0001";
const protectDots = (s: string) => s.replace(ABBREV, (m) => m.replace(/\./g, DOT)).replace(/(\d)\.(\d)/g, `$1${DOT}$2`).replace(/\$(\d+)\./g, `$$$1${DOT}`);
const restoreDots = (s: string) => s.split(DOT).join(".");
const TRAILING = /(?:[,;:–—-]|\b(?:and|or|but|then|so|to|of|for|with|in|on|at|by|the|a|an|than|into|e\.g|i\.e|such as|like|including)\b)\s*\.?$/i;

export function cleanTitle(raw: string): string {
  // Examples and bracketed detail are implementation, not the headline.
  let s = protectDots(raw).replace(/\s*\([^)]*\)/g, "").replace(/\s*[,;:–—-]?\s*(?:e\u0001g\u0001?|i\u0001e\u0001?|for example|for instance|such as)\b.*$/i, "");
  s = s.split(/(?<=[.;!?])\s|\s[–—]\s/)[0] ?? s;
  s = restoreDots(s).replace(/[.;\s]+$/, "").trim();
  // Shorten at a natural break, never mid-phrase.
  const words = s.split(/\s+/);
  if (words.length > 14) {
    const upto = words.slice(0, 18).join(" ");
    const breaks = [upto.lastIndexOf(","), upto.lastIndexOf(" and ")].filter((i) => i > 20);
    if (breaks.length) s = upto.slice(0, Math.max(...breaks)).replace(/[,\s]+$/, "");
  }
  // A heading may not end on a conjunction, a preposition or a comma.
  for (let i = 0; i < 4 && TRAILING.test(s); i++) s = s.replace(TRAILING, "").replace(/[,\s]+$/, "").trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// Whether a heading is fit to show: a few words, no unfinished example, no dangling connective.
export function isCompleteTitle(title: string): boolean {
  const s = title.trim();
  return s.split(/\s+/).length >= 2 && !TRAILING.test(s) && !/\b(e\.g|i\.e)\.?$/i.test(s) && !/[(\[]$/.test(s) && (s.match(/\(/g) ?? []).length === (s.match(/\)/g) ?? []).length;
}

const actionTitle = (instruction: string) => cleanTitle(instruction);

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
  "Message clarity in hook window": /\b(message|statement|offer|headline|value proposition|clear|hook|open(?:ing)?|caption\w*|benefit|tagline|text overlay|on-screen text|first frame)\b/i,
  "On-screen text coverage": /\b(caption\w*|subtitle\w*|text|on-screen|super\w*)\b/i,
  "Sound-off redundancy": /\b(caption\w*|subtitle\w*|text|on-screen|sound[- ]off|muted|silent)\b/i,
  "Text legibility & hold time": /\b(legib\w*|contrast|font|size|readab\w*|hold|longer on screen|read)\b/i,
  // Introducing the product sooner. An end card or a closing logo is the opposite
  // end of the ad and says nothing about when the product first appears.
  "Product first appearance": /\b(introduc\w*|earlier|sooner|first (?:\d+|few|couple of) seconds?|open(?:ing)? (?:with|on) the product|show (?:the )?product (?:first|early|from the start)|bring (?:the )?product (?:in|forward))\b/i,
  // How long the product stays on screen. Moving a logo or a product earlier is about when it
  // first appears, not how long it stays, so naming the product is not enough: the advice has to
  // be about keeping it in view for longer.
  "Product visible duration": /\b(keep (?:the )?(?:product|brand|logo|offer) (?:in view|on screen|visible)|(?:product|brand|logo|footage|scenes?)[^.]*\b(?:longer|throughout|for more of)\b|for more of the (?:runtime|video|ad)|stay(?:s)? (?:in view|on screen)|(?:show|keep|feature)\b[^.]*\b(?:product|brand|logo)\b[^.]*\b(?:from|between)\s+\d{1,2}:\d{2}\s+(?:to|and)\s+\d{1,2}:\d{2})\b/i,
  // Pace means how often the picture changes, not just that something is removed.
  "Cut frequency vs platform pacing": /\b(pace|pacing|cut (?:more|every|faster|rate)|shorter shots?|shot length|quick(?:er)? cuts?|more cuts|edit (?:faster|tighter)|tighten (?:the )?(?:edit|cuts?|pacing))\b/i,
  // Only advice about the total running time. Trimming a section is not the same
  // as shortening the creative, so "trim" alone doesn't count.
  "Duration": /\b(overall length|recommended length|shorter ads|total length|running time|duration|shorter (?:version|cut)|\d+\s?s(?:ec\w*)? (?:version|cut)|\d+[- ]second (?:version|cut))\b/i,
  "Safe-zone overlap across full runtime": /\b(safe|margin|crop\w*|reposition|layout|ui|interface|overlay|keep .* (?:clear|inside))\b/i,
  "Safe-zone overlap": /\b(safe|margin|crop\w*|reposition|layout|ui|interface|overlay|keep .* (?:clear|inside))\b/i,
  "Native feel vs polished ad": /\b(native|ugc|authentic|polish\w*|organic|handheld|creator)\b/i,
  "On-screen text legibility": /\b(legib\w*|contrast|font|size|readab\w*)\b/i,
  "Product framing & legibility": /\b(product|framing|crop\w*|centre|center|larger|bigger)\b/i,
  "Scroll-stopping composition": /\b(composition|layout|focal|contrast|bold|headline|image)\b/i,
  "Message clarity at a glance": /\b(message|headline|clear|simplif\w*|copy|offer)\b/i,
};

// Criteria about the first seconds of the ad. An instruction about the closing
// offer, the end card or the call to action is about the other end of the ad and
// cannot resolve them, however many of the same words ("offer", "message") it uses.
const OPENING_CRITERIA = new Set(["Hook window audio onset", "Hook window motion detected", "Hook window face detected", "Hook window text on screen", "Message clarity in hook window"]);
const OPENING_WORDS = /\b(open(?:ing)?|first (?:\d+|few|couple of|second|frame)|start of|hook|intro(?:duction)?|from the start|within the first|before (?:a viewer|viewers?) can scroll)\b/i;
const CLOSING_WORDS = /\b(clos(?:e|ing)|end (?:card|frame|screen|slate)|final (?:frame|seconds?|screen|card)|last (?:\d+|few|frame|second)|outro|sign[- ]off|call[- ]to[- ]action|cta|pre-?order|price|end of the (?:ad|video))\b/i;
// The hook window is a few seconds; anything first placed after this is not the opening.
const OPENING_END_SECONDS = 3;

// What an instruction is plainly about, for the criteria that can be set aside as not applicable.
const NA_SUBJECT: Record<string, RegExp> = {
  "Hook window face detected": /\b(human face|a face|faces?|person|people|presenter|talent|spokes\w+|speaker|on-camera|to camera)\b/i,
};
const BROAD = new Set(["Message clarity in hook window", "Message clarity at a glance", "Scroll-stopping composition"]);

export function canAddress(text: string, criterion: string, timestamps?: number[]): boolean {
  const re = FIXES[criterion];
  if (!re || !re.test(text)) return false;
  if (OPENING_CRITERIA.has(criterion)) {
    if (CLOSING_WORDS.test(text) && !OPENING_WORDS.test(text)) return false;
    const at = timestamps && timestamps.length ? timestamps : timestampsIn(text);
    if (at.length > 0 && at.every((s) => s > OPENING_END_SECONDS) && !OPENING_WORDS.test(text)) return false;
  }
  return true;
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

// ---------------------------------------------------------------------
// The recommendation: one structured object
// ---------------------------------------------------------------------

// One thing to do. A recommendation can contain several, and each is kept as its own action so a
// summary of the work can never replace the detail of it. `source` says where the words came from:
// the model's own fix plan, a clause of the model's own title (kept verbatim so nothing the title
// promises is left without an instruction), or Signal's standard guidance.
export type RecommendationAction = {
  id: string;
  text: string;
  timestamps: number[];
  // The criteria this action addresses: only ones its own wording can fix.
  criteria: string[];
  source: "model" | "title" | "standard";
  // True when the wording was made conditional because the campaign's purpose isn't known.
  conditional?: boolean;
};

// Where a claim in a recommendation can be checked: the criterion and what the analysis recorded.
export type EvidenceRef = { criterion: string; label: string; evidence: string };

// What a recommendation is, and so what it may claim.
//   scored      addresses at least one applicable, evidence-backed criterion; it may count towards an estimate
//   refinement  an evidence-backed creative improvement with no scored criterion; it never claims to clear a check
// (An alternative creative concept is not a recommendation at all: see testIdeasOf.)
export type RecommendationType = "scored" | "refinement";
export const RECOMMENDATION_TYPE_LABEL: Record<RecommendationType, string> = { scored: "Scored improvement", refinement: "Creative refinement" };

export type Recommendation = {
  // The model's own heading for the action, used when it passes the heading checks (rec-heading.ts, SIG-030), and what must stay as it
  // is while making the edit (a constraint, never the heading).
  modelHeading?: string;
  preserve?: string;
  // Stable across re-renders so a status can be stored against it.
  id: string;
  type: RecommendationType;
  kind: "top" | "edit" | "technical" | "category";
  title: string;
  priority: "high" | "medium" | "low";
  // Every moment any of its actions refers to, in order.
  timestamps: number[];
  // The sampled frame nearest the first timestamp, when there is one.
  frameT: number | null;
  // The moment (or range) that most directly shows the issue, and the other moments that support it. The frame shown with a task is
  // chosen from the primary evidence, never from whichever time happens to come first.
  primaryTimestamps: number[];
  supportingTimestamps: number[];
  // One sentence: what is wrong and what putting it right achieves.
  summary: string;
  issue: string;
  // The detailed instructions, one per action. Always the complete set for this recommendation.
  actions: RecommendationAction[];
  // The actions as a single paragraph, derived from `actions` and never written separately.
  edit: string;
  benefit: string;
  // Display names of the assessment criteria this recommendation addresses. Derived from criteriaRaw.
  criteria: string[];
  // The criteria it addresses, by name: validated, distinct, and what every count is taken from.
  criteriaRaw: string[];
  // Where the supporting evidence comes from, in the report's own vocabulary.
  evidence: EvidenceSource[];
  // The recorded evidence behind each criterion it addresses.
  evidenceRefs: EvidenceRef[];
  // The placements this matters for (those whose assessment flags the same criteria). Empty with one placement.
  placements: Platform[];
  // The campaign objective the advice was written for, or null when none was given.
  objective: string | null;
  // Things a person should check before relying on it. Empty when the recommendation validates cleanly.
  review: string[];
  // Methodology 3.0.0: which of the four classes it belongs to, and the readiness points its category leaves on the table (an
  // estimate from Signal's own scoring). Absent on earlier analyses.
  findingClass?: "mandatory" | "strategic" | "execution" | "alternative";
  impact?: number | null;
  // Set by the last step before display (lib/signal/rec-refine.ts): 1 technical blocker, 2 material weakness, 3 placement
  // improvement, 4 refinement, 5 optional. `optional` marks anything that does not address a scored weakness, so it never reads as a
  // route to a higher score. `notes` say how it was reconciled with the rest of the analysis (merged, a disclosure kept, a claim made
  // conditional, an opposing suggestion set aside).
  tier?: 1 | 2 | 3 | 4 | 5;
  optional?: boolean;
  notes?: string[];
  // A measured check that fell short (v3 measured findings exist only for a level of 2 or lower): a scored weakness whatever its
  // category's overall rating (rec-refine.ts tierOf, SIG-002). `forcedOptional` is the refine step's own working flag, never shown.
  failedCheck?: boolean;
  forcedOptional?: boolean;
  // A still creative: where on the image the finding is, in percent of the image, when the evidence recorded a box for it (3.x text
  // and element boxes). Never invented: absent when no box was recorded.
  region?: { top: number; left: number; width: number; height: number; label: string } | null;
};

type RecommendationBase = Omit<Recommendation, "type" | "primaryTimestamps" | "supportingTimestamps" | "evidence" | "evidenceRefs" | "placements" | "objective" | "review" | "edit" | "summary"> & { review?: string[] };

// Words that carry the meaning of a phrase, lightly stemmed, for comparing two phrases.
const STOP = new Set(["the", "and", "into", "with", "that", "this", "for", "from", "your", "its", "are", "you", "can", "not", "all", "one", "any", "than", "then", "when", "have", "has", "was", "will", "such", "each", "every", "more", "less"]);
function contentWords(text: string): Set<string> {
  const out = new Set<string>();
  for (const raw of text.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/)) {
    if (raw.length < 3 || STOP.has(raw) || /^\d+$/.test(raw)) continue;
    out.add(raw.length > 3 && raw.endsWith("s") ? raw.slice(0, -1) : raw);
  }
  return out;
}

// Whether any of the given instructions is about the same thing as a phrase.
export function coversPhrase(instructions: string[], phrase: string): boolean {
  const want = contentWords(phrase);
  if (want.size === 0) return true;
  return instructions.some((t) => {
    const have = contentWords(t);
    let shared = 0;
    for (const w of want) if (have.has(w)) shared++;
    return shared / want.size >= 0.5;
  });
}

// The separate things a title promises: "Add captions throughout and move the logo into the
// first 3 seconds" promises two. Fragments too short to be an instruction are not counted.
export function titleClauses(title: string): string[] {
  // Split only where each part is a complete instruction of its own. A title is never cut at a comma or a bare "and".
  return splitInstruction(title);
}

const sentence = (t: string) => {
  const s = t.trim().replace(/[.]+$/, "");
  return `${s.charAt(0).toUpperCase()}${s.slice(1)}.`;
};

// When the campaign's purpose is unknown, advice that assumes one is made conditional rather
// than stated as fact. A testimonial is not a recruitment ad unless the ad says it is.
const RESPONSE_COPY = /\b(apply|book now|buy|shop now|sign up|subscribe|enquire|enquiry|get a quote|learn more|join (?:us|our)|call us|order now)\b/i;
const lowerFirst = (t: string) => (/^[A-Z][a-z]/.test(t) ? `${t.charAt(0).toLowerCase()}${t.slice(1)}` : t);
function conditionalise(text: string, objective: string | null | undefined): { text: string; conditional: boolean } {
  const unknown = !objective || objective === "general";
  if (!unknown || !RESPONSE_COPY.test(text) || /^if this creative/i.test(text)) return { text, conditional: false };
  return { text: `If this creative is intended to prompt a response, ${lowerFirst(text)}`, conditional: true };
}

const firstSentence = (t: string, max = 170) => {
  const m = t.trim().match(/^(.+?[.!?])(\s|$)/);
  return (m ? m[1] : t.trim()).slice(0, max);
};

// Changes that would turn the creative into a different kind of creative. An edit improves what is there; these replace it,
// so they are offered as concepts to test and never as corrections, and never lower a readiness score.
const CONCEPT_SHIFTS: { re: RegExp; applies: (c: CreativeContext) => boolean }[] = [
  // A presenter or a face, for a creative that is not built around people.
  { re: /\b(?:add|introduce|bring in|include|film|feature|cast|show)\b[^.]*\b(?:presenter|spokes\w+|human|person|people|face|talent|creator|founder|customer)\b/i, applies: (c) => !isHumanLedContext(c) },
  // UGC or creator styling for a produced creative.
  { re: /\b(?:ugc|user[- ]generated|creator[- ]style|selfie|handheld)\b/i, applies: (c) => c.archetype !== "ugc" },
  // Speech for a creative that has none by design.
  { re: /\b(?:add|record|include|write)\b[^.]*\b(?:dialogue|spoken|talking|speech|narration)\b/i, applies: (c) => c.audioIntent === "silent_visual" || c.audioIntent === "music_led" || ["animation", "motion_graphics", "typography_led"].includes(c.productionStyle ?? "") },
  // Sales pressure for a brand or luxury film.
  { re: /\b(?:discount|\d+% off|percent off|limited[- ]time|countdown|urgency)\b/i, applies: (c) => c.archetype === "brand_storytelling" || c.productionStyle === "cinematic" },
  // Real-world or live-action footage for an animated or studio-made creative.
  { re: /\b(?:real[- ]world|in[- ]context|lifestyle|on[- ]location|live[- ]action|real[- ]life)\b[^.]*\b(?:shot|footage|scene|photo|product)\b/i, applies: (c) => styleIsDeliberate(c) },
  // A faster edit for a deliberately measured one.
  { re: /\b(?:faster cuts?|quick(?:er)? cuts?|more cuts|cut more often)\b/i, applies: (c) => (!!c.archetype && DELIBERATE_PACE.includes(c.archetype)) || ["cinematic", "documentary"].includes(c.productionStyle ?? "") },
];
// Production choices that are deliberate: animation, motion graphics, studio or cinematic work. Not looking like a creator's phone video is
// a choice there, not a weakness.
export function styleIsDeliberate(c: CreativeContext | null | undefined): boolean {
  if (!c || c.confidence === "low" || c.archetype === "ugc") return false;
  return ["animation", "motion_graphics", "stop_motion", "typography_led", "cinematic", "photography", "mixed_media", "ai_generated"].includes(c.productionStyle ?? "") || c.presentation === "animation_graphic" || c.presentation === "product_only";
}
const isHumanLedContext = (c: CreativeContext) => (!!c.archetype && HUMAN_LED.includes(c.archetype)) || (c.secondaryArchetypes ?? []).some((a) => HUMAN_LED.includes(a)) || (!c.archetype && c.presentation === "people_led");

export function isConceptShift(text: string, context: CreativeContext | null | undefined): boolean {
  // With no reading of the creative nothing is assumed about it.
  if (!context || context.confidence === "low") return false;
  return CONCEPT_SHIFTS.some((s) => s.re.test(text) && s.applies(context));
}

// The ideas worth testing as separate versions: the model's own test ideas, plus any edit it proposed that would change the
// creative's approach. Each is worded as a test. Never part of the revision brief and never counted in a score or an estimate.
export function testIdeasOf(fixPlan: FixPlan | null | undefined, context: CreativeContext | null | undefined, extra: string[] = []): string[] {
  const asTest = (s: string) => {
    const x = s.trim().replace(/[.]+$/, "");
    return /^test\b/i.test(x) ? `${x}.` : `Test a separate version: ${x.charAt(0).toLowerCase()}${x.slice(1)}.`;
  };
  const fromChanges = (fixPlan?.changes ?? []).map((c) => c.instruction).filter((i) => isConceptShift(i, context)).map(asTest);
  const own = (fixPlan?.testIdeas ?? []).filter((s) => typeof s === "string" && s.trim().length > 12).map(asTest);
  const seen = new Set<string>();
  return [...own, ...fromChanges, ...extra.map(asTest)].filter((s) => { const k = s.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 4);
}

const LEGIBILITY = ["Text legibility & hold time", "On-screen text legibility"];
const LEGIBILITY_ACTION = "Set any new text at a legible size and contrast, and keep each line on screen long enough to read.";

export function buildRecommendations(args: {
  assessment: Assessment;
  topFix: { title: string; body: string; criteria: string[]; timestamps?: number[]; benefit?: string; priority?: "high" | "medium" | "low" | null };
  fixPlan: FixPlan | null;
  format: Format;
  frameTimes?: number[];
  durationSeconds?: number | null;
  // Every placement's assessment, the primary first, so a task can say which placements it matters for.
  assessments?: Assessment[];
  // The campaign objective, when one was chosen. "general" and null both mean it wasn't.
  objective?: string | null;
  // The file has no sound at all. Sound is then something to test, not a correction.
  silentFile?: boolean;
  // What the creative was read as. Edits that would change its approach are not revisions.
  context?: CreativeContext | null;
}): Recommendation[] {
  const { assessment: a, topFix, fixPlan, frameTimes = [], durationSeconds } = args;
  const nearestFrame = (t: number | undefined) => (t === undefined || frameTimes.length === 0 ? null : frameTimes.reduce((c, f) => (Math.abs(f - t) < Math.abs(c - t) ? f : c)));
  const gaps = a.strategic.filter((r) => r.status === "weak" || r.status === "opportunity").sort((x, y) => (x.status === y.status ? y.weight - x.weight : x.status === "weak" ? -1 : 1));
  const gapNames = new Set(gaps.map((g) => g.name));
  const techFails = a.technical.filter((t) => t.status === "fail");
  const claimable = (name: string) => gapNames.has(name) || techFails.some((t) => t.name === name);
  const claimed = new Set<string>();
  const rank = { high: 0, medium: 1, low: 2 } as const;
  const times = (text: string) => normaliseTimes(timestampsIn(text), durationSeconds);
  const mk = (id: string, text: string, source: RecommendationAction["source"], extraTimes: number[] = []): RecommendationAction => {
    const cond = conditionalise(text, args.objective);
    // "The very first frame" is 0:00: evidence the instruction itself names.
    const named = /\bfirst frame\b/i.test(text) ? [0] : [];
    return { id, text: cond.text, timestamps: normaliseTimes([...times(text), ...named, ...extraTimes], durationSeconds), criteria: [], source, ...(cond.conditional ? { conditional: true } : {}) };
  };

  // 1. The model's own words, as actions. Nothing is rewritten, merged away or replaced.
  // The same instruction given twice is one action; its moments are never lost because the first copy keeps its own.
  const seenInstr = new Set<string>();
  // An instruction that is not a whole sentence is never shown as a revision step, and neither is one that only
  // addresses a criterion this creative has set aside as not applicable (it would contradict the assessment).
  const notApplicable = a.strategic.filter((r) => r.status === "na").map((r) => r.name);
  const dropped: string[] = [];
  const usable = (text: string) => {
    if (!checkInstruction(text).ok) return false;
    if (isConceptShift(text, args.context)) return false;
    // Broad criteria match everyday words ("opening", "clear"), so they cannot rescue an instruction that is plainly about a set-aside one.
    const addresses = Object.keys(FIXES).filter((n) => !BROAD.has(n) && FIXES[n].test(text));
    const onlyNa = addresses.length > 0 && addresses.every((n) => notApplicable.includes(n));
    // An instruction whose subject is the set-aside criterion is dropped even when a looser word ("introduce") also matches another one.
    const aboutNa = notApplicable.some((n) => NA_SUBJECT[n]?.test(text));
    return !onlyNa && !aboutNa;
  };
  const planActions = (fixPlan?.changes ?? []).filter((c) => { if (usable(c.instruction)) return true; dropped.push(c.instruction); return false; }).filter((c) => { const k = c.instruction.toLowerCase().replace(/\s+/g, " ").trim(); if (seenInstr.has(k)) return false; seenInstr.add(k); return true; }).map((c, i) => ({ index: i, target: c.target, raw: c.instruction, action: mk(`edit-${i}`, c.instruction, "model", timestampsIn(c.target)) }));

  // 2. Which actions are part of the top fix: the same work as its title and reasoning.
  const titleText = topFix.title ? `${topFix.title} ${firstSentence(topFix.body)}` : "";
  const titleGroups = new Set(groupsFromText(titleText));
  // An instruction belongs to the top fix when it is about the same thing: the same words, the same kind of work, the same
  // element named as its target ("Closing"), or the same moment in the ad.
  const titleWords = contentWords(`${topFix.title} ${topFix.body}`);
  const topTimes = normaliseTimes(topFix.timestamps ?? [], durationSeconds);
  const sameMoment = (p: (typeof planActions)[number]) => topTimes.length > 0 && p.action.timestamps.some((s) => topTimes.some((x) => Math.abs(x - s) <= 2));
  const sameTarget = (p: (typeof planActions)[number]) => [...contentWords(p.target)].some((w) => titleWords.has(w));
  // Two things at different moments of the ad are different editing tasks, however similar their wording.
  const apart = (x: number[], y: number[]) => x.length > 0 && y.length > 0 && !x.some((a1) => y.some((b1) => Math.abs(a1 - b1) <= 2));
  const inTop = (p: (typeof planActions)[number]) =>
    !!topFix.title && !apart(p.action.timestamps, topTimes) && (overlap(`${p.target} ${p.action.text}`, `${topFix.title} ${topFix.body}`) >= 0.5 || groupsFromText(p.action.text).some((g) => titleGroups.has(g)) || sameMoment(p) || (sameTarget(p) && p.target.toLowerCase() !== "whole ad"));
  const topActions = planActions.filter(inTop).map((p) => p.action);
  const rest = planActions.filter((p) => !inTop(p));

  const tasks: (RecommendationBase & { actions: RecommendationAction[] })[] = [];

  if (topFix.title) {
    // Every clause of the title that no action covers becomes an action, using the title's own words.
    const actions = [...topActions];
    titleClauses(topFix.title).forEach((clause, i) => {
      if (!coversPhrase(actions.map((x) => x.text), clause)) actions.push(mk(`top-title-${i}`, sentence(clause), "title", topFix.timestamps ?? []));
    });
    // An edit that only restates the title is not an instruction. When there are specific ones, the restatement goes.
    if (actions.length > 1) {
      const restates = (x: RecommendationAction) => overlap(x.text, topFix.title) >= 0.85 && x.source !== "model";
      const specific = actions.filter((x) => !restates(x));
      if (specific.length > 0) actions.splice(0, actions.length, ...specific);
    }
    tasks.push({
      id: "top",
      kind: "top",
      title: cleanTitle(topFix.title),
      priority: topFix.priority ?? "high",
      timestamps: [],
      frameT: null,
      issue: topFix.body,
      benefit: topFix.benefit ?? "",
      criteria: [],
      criteriaRaw: [],
      actions,
    });
  }

  // 3. The remaining model actions: one task each, folded together only when they are the same piece of work.
  const clusters: { first: number; actions: RecommendationAction[]; targets: string[]; raw: string }[] = [];
  for (const p of rest) {
    const g = new Set(groupsFromText(p.action.text));
    const hit = clusters.findIndex((c) => c.actions.some((x) => !apart(x.timestamps, p.action.timestamps) && (groupsFromText(x.text).some((id) => g.has(id)) || overlap(x.text, p.action.text) >= 0.6)));
    if (hit < 0) clusters.push({ first: p.index, actions: [p.action], targets: [p.target], raw: p.raw });
    else clusters[hit].actions.push(p.action);
  }
  for (const c of clusters) {
    tasks.push({
      id: `edit-${c.first}`,
      kind: "edit",
      title: actionTitle(c.raw),
      priority: c.first >= 2 ? "low" : "medium",
      timestamps: [],
      frameT: null,
      issue: "",
      benefit: "",
      criteria: [],
      criteriaRaw: [],
      actions: c.actions,
    });
  }

  // 4. Link each task to the criteria its own actions can address, and only those. A criterion
  //    belongs to the first task that validly addresses it, so none is counted twice.
  for (const t of tasks) {
    const texts = t.actions.map((x) => x.text);
    const addressed = (name: string) => texts.some((x) => canAddress(x, name));
    const candidates = t.kind === "top" ? topFix.criteria.filter(claimable) : [];
    const linked = [...candidates, ...gaps.map((g) => g.name)].filter((n, i, all) => all.indexOf(n) === i);
    const raw = linked.filter((n) => claimable(n) && !claimed.has(n.toLowerCase()) && addressed(n)).slice(0, t.kind === "top" ? 8 : 4);
    raw.forEach((n) => claimed.add(n.toLowerCase()));
    t.criteriaRaw = raw;
    t.criteria = raw.map(displayName);
    for (const x of t.actions) x.criteria = raw.filter((n) => canAddress(x.text, n));
    const linkedGap = raw.map((n) => gaps.find((g) => g.name === n)).find(Boolean);
    if (t.kind === "edit") {
      t.issue = linkedGap ? linkedGap.evidence : "";
      if (raw.some((n) => gaps.find((g) => g.name === n)?.status === "weak")) t.priority = "high";
    }
  }

  // 5. If text is being added and legibility is a gap nothing else addresses, say how the new text
  //    should be set. It is a step of that task, in conditional terms, not a separate boilerplate task.
  const textTask = tasks.find((t) => t.actions.some((x) => groupsFromText(x.text).includes("captions")));
  const legibilityGap = LEGIBILITY.find((n) => gapNames.has(n) && !claimed.has(n.toLowerCase()));
  if (textTask && legibilityGap) {
    claimed.add(legibilityGap.toLowerCase());
    textTask.criteriaRaw = [...textTask.criteriaRaw, legibilityGap];
    textTask.criteria = textTask.criteriaRaw.map(displayName);
    textTask.actions.push({ id: `${textTask.id}-legibility`, text: LEGIBILITY_ACTION, timestamps: [], criteria: [legibilityGap], source: "standard" });
  }

  // 6. A confirmed technical failure is always its own task.
  for (const t of techFails) {
    tasks.push({
      id: `tech-${t.name}`,
      kind: "technical",
      title: `Resolve: ${displayName(t.name)}`,
      priority: "high",
      timestamps: [],
      frameT: null,
      issue: t.evidence,
      benefit: "",
      criteria: [displayName(t.name)],
      criteriaRaw: [t.name],
      actions: [{ id: `tech-${t.name}-a`, text: TECH_EDIT[t.name] ?? "Re-export so the requirement is met.", timestamps: [], criteria: [t.name], source: "standard" }],
    });
    claimed.add(t.name.toLowerCase());
  }

  // 7. Whatever is still unaddressed becomes one standard task per kind of gap, worded about exactly
  //    the criteria it lists, so it never claims something it can't fix.
  const placed = new Set<string>();
  for (const g of GROUPS) {
    if (g.id === "legibility" && textTask) continue;
    // A file with no sound is not asked to start its audio in the opening: that becomes a test idea, never a required task.
    if (g.id === "audio" && args.silentFile) { g.criteria.forEach((n) => placed.add(n)); continue; }
    // A creative that is deliberately polished, animated or studio-made is not told to look native: that is a concept to test.
    if (g.id === "style" && styleIsDeliberate(args.context)) { g.criteria.forEach((n) => placed.add(n)); continue; }
    const left = g.criteria.filter((n) => gapNames.has(n) && !claimed.has(n.toLowerCase()));
    if (left.length === 0) continue;
    // Generic advice ("Strengthen the opening") is not a second task when a specific instruction already does that work.
    const specific = tasks.filter((x) => x.kind === "top" || x.kind === "edit").flatMap((x) => x.actions);
    if (specific.some((x) => groupsFromText(x.text).includes(g.id) || left.some((c) => canAddress(x.text, c)) || overlap(x.text, g.edit) >= 0.3)) {
      left.forEach((n) => placed.add(n));
      continue;
    }
    left.forEach((n) => {
      placed.add(n);
      claimed.add(n.toLowerCase());
    });
    const items = left.map((n) => gaps.find((x) => x.name === n)!);
    tasks.push({
      id: `group-${g.id}`,
      kind: "category",
      title: g.title,
      priority: items.some((r) => r.status === "weak") ? "medium" : "low",
      timestamps: [],
      frameT: null,
      issue: items[0].evidence,
      benefit: "",
      criteria: left.map(displayName),
      criteriaRaw: left,
      actions: [{ id: `group-${g.id}-a`, text: g.edit, timestamps: [], criteria: left, source: "standard" }],
    });
  }
  for (const g of gaps) {
    if (claimed.has(g.name.toLowerCase()) || placed.has(g.name) || (textTask && LEGIBILITY.includes(g.name))) continue;
    if (args.silentFile && g.name === "Hook window audio onset") continue;
    tasks.push({
      id: `other-${g.name}`,
      kind: "category",
      title: `Improve ${displayName(g.name).toLowerCase()}`,
      priority: g.status === "weak" ? "medium" : "low",
      timestamps: [],
      frameT: null,
      issue: g.evidence,
      benefit: "",
      criteria: [displayName(g.name)],
      criteriaRaw: [g.name],
      actions: [],
    });
  }

  const assessments = args.assessments ?? [a];
  const evidenceRef = (name: string): EvidenceRef | null => {
    const s = a.strategic.find((x) => x.name === name);
    if (s) return { criterion: name, label: displayName(name), evidence: s.evidence };
    const t = a.technical.find((x) => x.name === name);
    return t ? { criterion: name, label: displayName(name), evidence: t.evidence } : null;
  };

  return tasks
    .map((t): Recommendation => {
      const stamps = [...new Set([...(t.kind === "top" ? normaliseTimes(topFix.timestamps ?? [], durationSeconds) : []), ...t.actions.flatMap((x) => x.timestamps)])].sort((x, y) => x - y).slice(0, 6);
      // Primary evidence: the top fix's own moment(s); otherwise the first instruction that names a moment.
      const own = t.kind === "top" ? normaliseTimes(topFix.timestamps ?? [], durationSeconds) : [];
      const primary = own.length > 0 ? own : (t.actions.find((x) => x.timestamps.length > 0)?.timestamps ?? []);
      // Two nearby times are one range (0:09 to 0:11). Times far apart are separate moments: the first is the primary evidence and the rest support it.
      const sorted = [...new Set(primary)].sort((x, y) => x - y);
      const primaryStamps = sorted.length >= 2 && sorted[1] - sorted[0] <= 4 ? sorted.slice(0, 2) : sorted.slice(0, 1);
      const mid = primaryStamps.length === 0 ? undefined : primaryStamps.length === 1 ? primaryStamps[0] : (primaryStamps[0] + primaryStamps[primaryStamps.length - 1]) / 2;
      const base: RecommendationBase = { ...t, timestamps: stamps, frameT: nearestFrame(mid ?? stamps[0]) };
      return {
        ...base,
        // Only a recommendation tied to a scored criterion may say it improves the score.
        type: t.criteriaRaw.length > 0 ? "scored" : "refinement",
        primaryTimestamps: primaryStamps,
        supportingTimestamps: stamps.filter((s) => !primaryStamps.includes(s)),
        summary: firstSentence(t.issue || t.title),
        edit: t.actions.map((x) => x.text).join(" "),
        evidence: evidenceFor(base, a),
        evidenceRefs: t.criteriaRaw.map(evidenceRef).filter((x): x is EvidenceRef => !!x),
        placements: placementsFor(base, assessments),
        objective: args.objective && args.objective !== "general" ? args.objective : null,
        review: [],
      };
    })
    .sort((x, y) => (x.kind === "top" ? -1 : y.kind === "top" ? 1 : rank[x.priority] - rank[y.priority]));
}

// The groups a piece of advice is about, from its own words. Used to tell whether two actions are
// the same piece of editing. These patterns are deliberately stricter than the relevance rules
// above: those ask "could this advice fix that criterion?", where a bare word like "text" is enough;
// this asks "is this the same piece of editing?", where moving an end card's text out of the bottom
// margin must not be folded into adding captions. The opening group is left out: its wording
// ("clear", "open", "message") is too common to say two edits are one.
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

// The Highest-impact card and the revision brief must say the same thing. This is the stored top
// fix with its title, reasoning, moments and criteria replaced by the validated top recommendation,
// so the number of checks it claims to address is the number it actually does.
export function topFixView<T extends { title: string; body: string; criteria: string[]; clears?: number; timestamps?: number[]; refinement?: boolean }>(topFix: T, recs: Recommendation[]): T {
  const top = recs.find((r) => r.kind === "top");
  if (!top) return topFix;
  return { ...topFix, title: top.title, body: top.issue || topFix.body, criteria: top.criteriaRaw, clears: top.criteriaRaw.length, refinement: top.type === "refinement", timestamps: top.timestamps };
}

// Estimated readiness if every open recommendation were done. Labelled as an
// estimate wherever it is shown.
export function estimateAfter(a: Assessment, recs: Recommendation[], currentScore: number): { estimate: number; delta: number } | null {
  // 3.0.0: each finding carries the points its category leaves on the table under the 3.0.0 weights; each category counts once.
  if (recs.some((r) => r.impact != null)) {
    const byCategory = new Map<string, number>();
    for (const r of recs) if (r.impact != null && r.findingClass !== "alternative" && r.criteriaRaw[0]) byCategory.set(r.criteriaRaw[0], Math.max(byCategory.get(r.criteriaRaw[0]) ?? 0, r.impact));
    const delta = Math.round([...byCategory.values()].reduce((x, y) => x + y, 0));
    return delta > 0 ? { estimate: Math.min(95, currentScore + delta), delta } : null;
  }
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

// The one count of recommendations every surface shows (17 Dec: the Platform tab counted optional refinements as recommended changes,
// the Creative tab counted them and left out technical ones, and the v3 Fix First line counted by class over every item). Recommended
// changes and optional refinements are counted apart; each recommendation once, however many placements it names; the caller passes the
// list it shows (open items, a placement's items) so the count and the list are the same set.
export type RecCounts = { changes: number; optional: number; technical: number; creative: number; total: number };
export function recCounts(recs: Recommendation[]): RecCounts {
  const unique = [...new Map(recs.map((r) => [r.id, r])).values()];
  const changes = unique.filter((r) => !r.optional);
  return { changes: changes.length, optional: unique.length - changes.length, technical: changes.filter((r) => r.kind === "technical").length, creative: changes.filter((r) => r.kind !== "technical").length, total: unique.length };
}
// "6 recommended changes · 2 optional": the optional ones beside the recommended number, never inside it.
export function recCountText(c: Pick<RecCounts, "changes" | "optional">, one = "recommended change", many = "recommended changes"): string {
  const main = `${c.changes} ${c.changes === 1 ? one : many}`;
  return c.optional ? `${main} · ${c.optional} optional` : main;
}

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
