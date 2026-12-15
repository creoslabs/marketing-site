import { canAddress, coversPhrase, titleClauses, type Recommendation } from "@/app/signal/presentation";
import type { Assessment } from "@/app/signal/methodology";

// A check between producing an analysis and showing it. Everything here is deterministic and runs
// on the data already in hand, so it adds no model calls and almost no time.
//
// What it is for: a report is assembled from several sources (measurements, the model's judgement,
// its fix plan, Signal's standard guidance), and any two of them can disagree. A title can promise
// something its instructions never say. A count can include a criterion the advice doesn't touch.
// A time can fall outside the file. These checks find that, so a contradiction is either repaired
// where that is safe, or flagged for a person, and never published silently.
//
// What it does not do: regenerate anything, loop, or hide a legitimate negative finding.

export type IntegrityIssue = {
  severity: "error" | "warning";
  code:
    | "NO_ACTIONS"
    | "TITLE_ACTION_UNCOVERED"
    | "CRITERION_NOT_A_GAP"
    | "CRITERION_UNSUPPORTED"
    | "CRITERIA_COUNT"
    | "TIMESTAMP_OUT_OF_RANGE"
    | "TIMESTAMP_ORDER"
    | "EVIDENCE_MISSING"
    | "CONTRADICTORY_ACTIONS"
    | "DUPLICATE_ACTIONS"
    | "OBJECTIVE_ASSUMED"
    | "PLACEMENT_UNKNOWN"
    | "SUMMARY_MISMATCH"
    | "COUNT_MISMATCH"
    | "RECONCILED";
  message: string;
  recId?: string;
};

const PLAIN = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

// Instructions that undo each other: adding something and removing the same thing.
const ADD = /\b(add|introduce|insert|burn in|put|include|bring in|keep)\b/i;
const REMOVE = /\b(remove|delete|drop|take out|cut out|strip|hide|get rid of)\b/i;
const OBJECTS = ["caption", "text", "logo", "brand", "offer", "music", "voiceover", "audio", "subtitle", "cta"];

function contradictions(texts: string[]): string[] {
  const found: string[] = [];
  for (let i = 0; i < texts.length; i++) {
    for (let j = 0; j < texts.length; j++) {
      if (i === j) continue;
      if (!ADD.test(texts[i]) || !REMOVE.test(texts[j])) continue;
      const shared = OBJECTS.find((o) => texts[i].toLowerCase().includes(o) && texts[j].toLowerCase().includes(o));
      if (shared) found.push(shared);
    }
  }
  return [...new Set(found)];
}

// Advice that assumes what the campaign is for, when no purpose was chosen.
const RESPONSE_COPY = /\b(apply|book now|buy|shop now|sign up|subscribe|enquire|enquiry|get a quote|learn more|join (?:us|our)|call us|order now)\b/i;

export function validateRecommendation(rec: Recommendation, ctx: { assessment: Assessment; durationSeconds?: number | null; platforms?: string[]; objective?: string | null }): IntegrityIssue[] {
  const issues: IntegrityIssue[] = [];
  const add = (severity: IntegrityIssue["severity"], code: IntegrityIssue["code"], message: string) => issues.push({ severity, code, message, recId: rec.id });
  const gaps = new Set([...ctx.assessment.strategic.filter((r) => r.status === "weak" || r.status === "opportunity").map((r) => r.name), ...ctx.assessment.technical.filter((t) => t.status === "fail").map((t) => t.name)]);
  const texts = rec.actions.map((a) => a.text);

  if (rec.actions.length === 0) add(rec.kind === "category" ? "warning" : "error", "NO_ACTIONS", "The recommendation has no editing instructions.");

  // Every thing the title promises has an instruction. The title is the promise.
  if (rec.kind === "top" || rec.kind === "edit") {
    for (const clause of titleClauses(rec.title)) {
      if (!coversPhrase(texts, clause)) add("error", "TITLE_ACTION_UNCOVERED", `The title promises “${clause}” but no instruction covers it.`);
    }
  }

  // Criteria: distinct, a real gap, and something an action can actually fix.
  if (new Set(rec.criteriaRaw).size !== rec.criteriaRaw.length || rec.criteria.length !== rec.criteriaRaw.length) add("error", "CRITERIA_COUNT", "The criteria list and its count don't agree.");
  for (const name of rec.criteriaRaw) {
    if (!gaps.has(name)) add("error", "CRITERION_NOT_A_GAP", `“${name}” is not something this analysis found to improve.`);
    else if (!texts.some((t) => canAddress(t, name))) add("error", "CRITERION_UNSUPPORTED", `No instruction can address “${name}”.`);
    if (!rec.evidenceRefs.some((e) => e.criterion === name)) add("warning", "EVIDENCE_MISSING", `There is no recorded evidence for “${name}”.`);
  }

  // Times: inside the file, in order.
  const d = ctx.durationSeconds;
  const all = [...rec.timestamps, ...rec.actions.flatMap((a) => a.timestamps)];
  if (all.some((t) => !Number.isFinite(t) || t < 0 || (d ? t > d + 0.5 : false))) add("error", "TIMESTAMP_OUT_OF_RANGE", "A moment referred to falls outside the file.");
  if (rec.timestamps.some((t, i) => i > 0 && t < rec.timestamps[i - 1])) add("warning", "TIMESTAMP_ORDER", "The moments are not in order.");

  const conflict = contradictions(texts);
  if (conflict.length) add("error", "CONTRADICTORY_ACTIONS", `The instructions both add and remove the same thing (${conflict.join(", ")}).`);

  if (texts.some((t, i) => texts.findIndex((u) => PLAIN(u) === PLAIN(t)) !== i)) add("warning", "DUPLICATE_ACTIONS", "The same instruction appears twice.");

  const unknownObjective = !ctx.objective || ctx.objective === "general";
  if (unknownObjective && rec.actions.some((a) => RESPONSE_COPY.test(a.text) && !a.conditional)) add("warning", "OBJECTIVE_ASSUMED", "An instruction assumes what the campaign is for, which wasn't specified.");

  if (ctx.platforms && rec.placements.some((p) => !ctx.platforms!.includes(p))) add("error", "PLACEMENT_UNKNOWN", "It names a placement the creative wasn't assessed for.");
  return issues;
}

export type IntegrityReport = { issues: IntegrityIssue[]; errors: number; warnings: number };

// Checks every recommendation and the brief as a whole. A recommendation with an error is flagged
// for review (its `review` list says why); it is not deleted and nothing is regenerated, so one
// problem never discards an otherwise useful analysis.
export function validateRecommendations(recs: Recommendation[], ctx: { assessment: Assessment; durationSeconds?: number | null; platforms?: string[]; objective?: string | null }): { recs: Recommendation[]; report: IntegrityReport } {
  const issues: IntegrityIssue[] = [];
  const checked = recs.map((r) => {
    const found = validateRecommendation(r, ctx);
    issues.push(...found);
    const review = found.filter((i) => i.severity === "error").map((i) => i.message);
    return review.length ? { ...r, review } : r;
  });

  // Across the brief: no two recommendations ask for the same thing.
  const seen = new Map<string, string>();
  for (const r of checked) {
    for (const a of r.actions) {
      const key = PLAIN(a.text);
      const other = seen.get(key);
      if (other && other !== r.id) issues.push({ severity: "warning", code: "DUPLICATE_ACTIONS", message: `“${a.text.slice(0, 60)}” is asked for twice.`, recId: r.id });
      seen.set(key, r.id);
    }
  }
  // A criterion belongs to one recommendation.
  const owner = new Map<string, string>();
  for (const r of checked) {
    for (const n of r.criteriaRaw) {
      const other = owner.get(n);
      if (other && other !== r.id) issues.push({ severity: "error", code: "CRITERIA_COUNT", message: `“${n}” is counted under two recommendations.`, recId: r.id });
      owner.set(n, r.id);
    }
  }
  return { recs: checked, report: { issues, errors: issues.filter((i) => i.severity === "error").length, warnings: issues.filter((i) => i.severity === "warning").length } };
}

// The surfaces of one report must tell one story: the summary's highest-impact change, the
// highest-impact card and the first recommendation are the same recommendation, and the numbers
// quoted anywhere are the numbers the brief contains.
export function validateReportConsistency(args: { recs: Recommendation[]; summaryHighestImpact?: string | null; topCardTitle?: string | null; topCardClears?: number | null; counts?: { tasks: number } }): IntegrityIssue[] {
  const issues: IntegrityIssue[] = [];
  const top = args.recs.find((r) => r.kind === "top");
  const same = (a: string, b: string) => PLAIN(a) === PLAIN(b);
  if (top && args.summaryHighestImpact && !same(top.title, args.summaryHighestImpact)) issues.push({ severity: "error", code: "SUMMARY_MISMATCH", message: "The summary's highest-impact change differs from the top recommendation.", recId: top.id });
  if (top && args.topCardTitle && !same(top.title, args.topCardTitle)) issues.push({ severity: "error", code: "SUMMARY_MISMATCH", message: "The highest-impact card differs from the top recommendation.", recId: top.id });
  if (top && args.topCardClears != null && args.topCardClears !== top.criteriaRaw.length) issues.push({ severity: "error", code: "COUNT_MISMATCH", message: `The highest-impact card says it addresses ${args.topCardClears} checks; the recommendation addresses ${top.criteriaRaw.length}.`, recId: top.id });
  if (args.counts && args.counts.tasks !== args.recs.length) issues.push({ severity: "error", code: "COUNT_MISMATCH", message: "The task count differs from the recommendations in the brief." });
  return issues;
}
