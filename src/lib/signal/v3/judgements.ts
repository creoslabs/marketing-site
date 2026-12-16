// Methodology 3.0.0: the model's rubric judgements, and the deterministic checks every one passes before Signal scores it.
//
// The model gives a rubric level and the evidence it rests on; it never gives a score. Before a level counts:
//   - every evidence id it cites must exist in the evidence; a level that cites nothing real is "unable to verify"
//   - a level must be a whole number 0-4
//   - an issue whose only reason is the absence of a technique Signal never penalises (a face, movement, continuous text, frequent
//     cuts, social proof, a hard CTA on awareness creative) is removed, and a level that rested only on such issues is restored
//   - an opening the evidence records as having no hook mechanism cannot be rated a good hook
//   - predicted performance (ROAS, conversion rates, uplift) is removed from every sentence
//   - an edit too generic to act on is not kept as an issue
// Each change is recorded on the judgement (`adjustments`) so the report can say what was changed and why.
//
// Pure: no I/O.

import { sentencesOf } from "../editorial";
import { boundText } from "../editorial";
import type { Platform } from "@/app/signal/data";
import { FORBIDDEN_CLAIMS, GENERIC_ADVICE, type Level } from "./config";
import { asList, evidenceIds, type AssetEvidence } from "./evidence";

export const JUDGEMENT_KEYS = [
  "text_legibility", "sound_off", "sound_on", "pacing", "platform_native",
  "hook", "message_clarity", "value_proposition", "product_brand", "audience_relevance", "credibility", "cta_objective", "narrative",
] as const;
export type JudgementKey = (typeof JUDGEMENT_KEYS)[number];
// Judged once per chosen placement; every other key is judged once for the creative.
export const PER_PLACEMENT_KEYS: JudgementKey[] = ["platform_native"];

// heading and preserve come from the model since assess prompt 2026-12-17 (SIG-030): the action as a heading, and what must not change.
export type Issue = { problem: string; edit: string; evidenceIds: string[]; severity: "major" | "minor"; heading?: string; preserve?: string };
export type Judgement = {
  key: JudgementKey;
  placement: Platform | null;
  status: "assessed" | "insufficient_evidence" | "not_applicable";
  level: Level | null;
  evidenceIds: string[];
  observation: string;
  rationale: string;
  issues: Issue[];
  adjustments: string[];
};
export type AlternativeTest = { idea: string; rationale: string; evidenceIds: string[] };
export type Judgements = { items: Judgement[]; alternativeTests: AlternativeTest[]; summary: string; tokens: { input: number; output: number } };

// An issue that is only "this technique is missing", for a technique whose absence is never in itself a weakness.
const ABSENCE_ONLY: RegExp[] = [
  /\b(?:no|lacks?|lacking|without|absence of|missing)\b[^.]{0,30}\b(?:human )?(?:face|presenter|person on screen|people)\b/i,
  /\b(?:no|lacks?|lacking|without|absence of|missing)\b[^.]{0,30}\b(?:social proof|testimonials?|reviews?|ratings?)\b/i,
  /\b(?:no|lacks?|lacking|without|absence of|missing|not enough|too few)\b[^.]{0,30}\b(?:cuts|edits|scene changes)\b/i,
  /\b(?:no|lacks?|lacking|without|absence of|missing)\b[^.]{0,30}\b(?:movement|motion|animation)\b/i,
  /\b(?:no|lacks?|lacking|without|absence of|missing)\b[^.]{0,30}\b(?:continuous|constant|persistent)\b[^.]{0,20}\btext\b/i,
];
export function isAbsenceOnly(issue: Issue, ctx: { format: AssetEvidence["format"]; objective: string }): boolean {
  const text = `${issue.problem} ${issue.edit}`;
  if (ABSENCE_ONLY.some((re) => re.test(issue.problem))) {
    // Movement only counts as "never penalised" for a still image; for a video a frozen opening can be a real observation.
    if (/\b(?:movement|motion|animation)\b/i.test(issue.problem) && ctx.format === "video") return false;
    return true;
  }
  if (ctx.objective === "awareness" && /\b(?:no|lacks?|without|missing|add)\b[^.]{0,40}\b(?:call to action|cta|shop now|buy now|sign up)\b/i.test(text)) return true;
  return false;
}

// Removes sentences that predict performance Signal has no evidence for.
export function withoutForbiddenClaims(text: string): { text: string; removed: boolean } {
  if (!FORBIDDEN_CLAIMS.test(text)) return { text, removed: false };
  // Split where sentences end, never inside a quotation (editorial.ts sentencesOf, SIG-031).
  const kept = sentencesOf(text).filter((s) => !FORBIDDEN_CLAIMS.test(s));
  return { text: kept.join(" ").trim(), removed: true };
}

// Bounded by whole sentences, never cut mid-word (lib/signal/editorial.ts).
const str = (v: unknown, max = 600) => boundText(v, max);
const asLevel = (v: unknown): Level | null => (typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 4 ? (v as Level) : null);

export function validateJudgements(
  raw: unknown,
  ctx: { evidence: AssetEvidence; placements: Platform[]; objective: string },
  tokens: { input: number; output: number } = { input: 0, output: 0 }
): Judgements {
  const r = (raw ?? {}) as Record<string, unknown>;
  const known = evidenceIds(ctx.evidence);
  const cite = (v: unknown) => [...new Set(asList(v).filter((x): x is string => typeof x === "string" && known.has(x)))];
  const items: Judgement[] = [];
  const seen = new Set<string>();
  for (const item of asList(r.judgements)) {
    const j = (item ?? {}) as Record<string, unknown>;
    const key = (JUDGEMENT_KEYS as readonly string[]).includes(j.key as string) ? (j.key as JudgementKey) : null;
    if (!key) continue;
    const perPlacement = PER_PLACEMENT_KEYS.includes(key);
    const placement = perPlacement ? (ctx.placements.find((p) => p === j.placement) ?? null) : null;
    if (perPlacement && !placement) continue;
    const id = `${key}|${placement ?? ""}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const adjustments: string[] = [];
    const clean = (t: string) => {
      const c = withoutForbiddenClaims(t);
      if (c.removed) adjustments.push("A predicted-performance claim was removed: Signal has no evidence for it.");
      return c.text;
    };
    let status: Judgement["status"] = j.status === "not_applicable" ? "not_applicable" : j.status === "insufficient_evidence" ? "insufficient_evidence" : "assessed";
    let level = status === "assessed" ? asLevel(typeof j.level === "string" && /^[0-4]$/.test(j.level) ? Number(j.level) : j.level) : null;
    const ids = cite(j.evidenceIds);
    if (status === "assessed" && level === null) {
      status = "insufficient_evidence";
      adjustments.push("No valid rubric level was given, so this could not be verified.");
    }
    if (status === "assessed" && ids.length === 0) {
      status = "insufficient_evidence";
      level = null;
      adjustments.push("The judgement cited no evidence Signal recorded, so it is not scored.");
    }
    // At most three issues: the schema asked for that before strict tool use, which refuses list sizes (strict-schema.ts).
    let issues: Issue[] = asList(j.issues).slice(0, 3).map((x) => {
      const i = (x ?? {}) as Record<string, unknown>;
      const heading = clean(str(i.heading, 160));
      const preserve = clean(str(i.preserve, 300));
      return { problem: clean(str(i.problem, 400)), edit: clean(str(i.edit, 500)), evidenceIds: cite(i.evidenceIds), severity: i.severity === "major" ? ("major" as const) : ("minor" as const), ...(heading ? { heading } : {}), ...(preserve ? { preserve } : {}) };
    });
    const before = issues.length;
    const absence = issues.filter((i) => isAbsenceOnly(i, { format: ctx.evidence.format, objective: ctx.objective }));
    issues = issues.filter((i) => !absence.includes(i) && i.edit.length > 0 && !GENERIC_ADVICE.test(i.edit));
    if (absence.length) adjustments.push(`${absence.length === 1 ? "An issue" : `${absence.length} issues`} resting only on a missing technique Signal does not require (such as a face, social proof or frequent cuts) ${absence.length === 1 ? "was" : "were"} removed.`);
    if (before > 0 && issues.length === 0 && absence.length > 0 && level !== null && level <= 2) {
      level = 3;
      adjustments.push("The level rested only on a missing optional technique, so it was restored to Good.");
    }
    if (key === "hook" && level !== null && level >= 3 && ctx.evidence.understanding?.hookType === "none") {
      level = 2;
      adjustments.push("The evidence records no discernible hook mechanism in the opening, so the hook cannot be rated above Adequate. A face, text or sound in the opening is not by itself an effective hook.");
    }
    items.push({ key, placement, status, level, evidenceIds: ids, observation: clean(str(j.observation)), rationale: clean(str(j.rationale)), issues, adjustments });
  }
  const alternativeTests = asList(r.alternativeTests)
    .map((x) => {
      const a = (x ?? {}) as Record<string, unknown>;
      return { idea: withoutForbiddenClaims(str(a.idea, 300)).text, rationale: withoutForbiddenClaims(str(a.rationale, 300)).text, evidenceIds: cite(a.evidenceIds) };
    })
    .filter((a) => a.idea.length > 12)
    .slice(0, 3);
  return { items, alternativeTests, summary: withoutForbiddenClaims(str(r.summary, 400)).text, tokens };
}
