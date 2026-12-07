import type { Recommendation } from "@/app/signal/presentation";

// The same recommendation, presented for the person who will act on it. Nothing here is written separately: every view is a selection
// and ordering of the one recommendation's own actions, timestamps, criteria and evidence, so the views cannot disagree with each other
// or with the report. An action no role-specific rule claims is shown to every production role rather than hidden from all of them.

export const PRODUCTION_ROLES = ["editor", "videographer", "designer", "ugc", "copywriter", "strategist", "marketer"] as const;
export type ProductionRole = (typeof PRODUCTION_ROLES)[number];

export const ROLE_LABEL: Record<ProductionRole, string> = {
  editor: "Video editor",
  videographer: "Videographer",
  designer: "Graphic designer",
  ugc: "UGC creator",
  copywriter: "Copywriter",
  strategist: "Creative strategist",
  marketer: "Performance marketer",
};

type Kind = "edit" | "shoot" | "graphic" | "words" | "audio";

const KIND: Record<Kind, RegExp> = {
  edit: /\b(cut|trim|reorder|move|shorten|lengthen|speed|slow|pace|timeline|keep .* on screen|hold|crop|fade|transition|open on|swap|replace the)\b|\b\d{1,2}:\d{2}\b/i,
  shoot: /\b(re-?shoot|shoot|film|pick-?up|footage|b-?roll|angle|capture|record a|on location|in person|face to camera)\b/i,
  graphic: /\b(logo|legib|contrast|safe zone|safe-zone|layout|end[- ]?card|lower[- ]third|font|size|colour|color|badge|overlay|nameplate|margin|edge)\b/i,
  words: /\b(caption|subtitle|headline|line|script|copy|wording|text|call to action|cta|words|phrase|burn in|on-screen)\b/i,
  audio: /\b(audio|sound|music|voice|narration|dialogue|volume)\b/i,
};

export function actionKinds(text: string): Kind[] {
  return (Object.keys(KIND) as Kind[]).filter((k) => KIND[k].test(text));
}

const WANTS: Record<ProductionRole, Kind[]> = {
  editor: ["edit", "audio", "words"],
  videographer: ["shoot"],
  designer: ["graphic", "words"],
  ugc: ["shoot", "words"],
  copywriter: ["words"],
  strategist: [],
  marketer: [],
};

export type RoleView = {
  role: ProductionRole;
  // What to do, in order.
  lines: { text: string; conditional: boolean }[];
  // Where to do it.
  timestamps: number[];
  // Context offered to this role, if any (strategists and marketers get the reasoning, editors do not).
  context: { label: string; text: string }[];
  // Actions that did not fit this role and are on the full recommendation.
  elsewhere: number;
};

export function roleView(rec: Recommendation, role: ProductionRole): RoleView {
  const all = rec.actions.map((a) => ({ text: a.text, conditional: Boolean(a.conditional), kinds: actionKinds(a.text) }));
  const strategic = role === "strategist" || role === "marketer";
  const wanted = WANTS[role];
  // Untagged actions are shown to every production role; tagged ones only to the roles that do that kind of work.
  const mine = strategic ? all : all.filter((a) => a.kinds.length === 0 || a.kinds.some((k) => wanted.includes(k)));
  const context: RoleView["context"] = [];
  if (role === "strategist") {
    if (rec.issue) context.push({ label: "Why", text: rec.issue });
    if (rec.criteria.length) context.push({ label: "Assessed on", text: rec.criteria.join(", ") });
    if (rec.evidenceRefs.length) context.push({ label: "Evidence", text: rec.evidenceRefs.map((e) => `${e.label}: ${e.evidence}`).join(" ") });
    context.push({ label: "Hypothesis", text: `Making these changes should address the checks listed above. That is a creative-quality hypothesis to test, not a prediction of ${rec.objective ? "campaign" : "advertising"} results.` });
  }
  if (role === "marketer") {
    context.push({ label: "Priority", text: `${rec.priority} priority${rec.timestamps.length ? `, at ${rec.timestamps.length} moment${rec.timestamps.length === 1 ? "" : "s"} in the creative` : ""}` });
    if (rec.placements.length) context.push({ label: "Matters for", text: rec.placements.join(", ") });
    if (rec.objective) context.push({ label: "Objective", text: rec.objective });
    context.push({ label: "To test", text: "Compare the revised creative with this one under the same placement and objective. Readiness is a rating against best practice, not a measure of results." });
  }
  return { role, lines: mine.map((a) => ({ text: a.text, conditional: a.conditional })), timestamps: rec.timestamps, context, elsewhere: all.length - mine.length };
}
