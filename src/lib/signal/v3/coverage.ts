// Every material scored weakness is accounted for by an action (production, 17 Dec: a static for a sales objective scored its call to
// action 0/100, its summary named the missing call to action as the main issue, and the only place adding one appeared was a creative
// experiment; nothing tied a scored weakness to a recommended change).
//
// A material weakness is an assessed category at level 0 or 1 ("absent" or "weak"), or at level 2 in a category that carries at least
// 15% of its component for this objective (the weights are already the objective's: config.ts). It is accounted for, in order:
//   1. by a recommendation that addresses the category (the model's issue, or Signal's measured instruction);
//   2. by the model's own creative experiment on the same subject, made a recommended change (its idea, as an instruction);
//   3. by an action built from the category's own rationale (what the model said this creative needs).
// After the recommendations are refined, an optional refinement that is the only action for a material weakness is made a recommended
// change, and anything still not accounted for is recorded with the reason. Nothing here changes a score.

import type { Recommendation } from "@/app/signal/presentation";
import { baseOf } from "@/lib/signal/rec-heading";
import { categoryAction } from "@/lib/signal/rec-refine";
import { categoryDef, type CategoryId } from "./config";
import type { CategoryResult, V3Assessment } from "./types";

export type Weakness = { id: CategoryId; label: string; level: number; points: number; effectiveWeight: number; rationale: string; observation: string; evidenceIds: string[] };

export type CoverageEntry = {
  category: CategoryId;
  label: string;
  level: number;
  // covered: a recommended change already addressed it; promoted_experiment / from_rationale: an action was added; promoted_optional: an
  // optional refinement was made a recommended change; unaddressed: nothing could be shown (reason says why).
  status: "covered" | "promoted_experiment" | "from_rationale" | "promoted_optional" | "unaddressed";
  recId: string | null;
  reason?: string;
};

// What each category's actions are about, to find the model's experiment on the same subject. Word classes of the domain, not phrases.
const SUBJECT: Partial<Record<CategoryId, RegExp>> = {
  cta_objective: /\b(?:call[- ]to[- ]action|ctas?|shop now|buy|purchase|order now|link in bio|sign up|learn more|swipe up|tap to|visit|download|book now|get yours)\b/i,
  product_brand: /\b(?:brand|logo|wordmark|product|pack(?:aging|shot)?|bottle|box|label)\b/i,
  hook: /\b(?:hook|opening|open(?:s|ing)? (?:on|with)|first (?:second|frame|line|shot))\b/i,
  message_clarity: /\b(?:message|headline|takeaway|main claim|key claim)\b/i,
  value_proposition: /\b(?:benefit|value|reason to (?:buy|choose)|outcome)\b/i,
  credibility: /\b(?:proof|evidence|source|citation|testimonial|before[- ]and[- ]after|demonstrat\w*)\b/i,
  audience_relevance: /\b(?:audience|for (?:people|anyone|those) who)\b/i,
  narrative: /\b(?:story|structure|sequence|arc|order of)\b/i,
  sound_experience: /\b(?:captions?|subtitles?|sound[- ]off|muted|voice[- ]?over)\b/i,
  text_legibility: /\b(?:legib\w*|contrast|font|text size|larger text)\b/i,
  opening_window: /\b(?:opening seconds|first \d+ seconds?|earlier)\b/i,
  platform_native: /\b(?:native|platform[- ]style|feels? like an ad)\b/i,
};

const STRATEGY_SHARE = 1; // a strategy category's effectiveWeight is already its share of the strategy component

function worst(results: CategoryResult[]): CategoryResult | null {
  const assessed = results.filter((c) => c.status === "assessed" && c.level !== null && c.points !== null);
  return assessed.sort((a, b) => (a.level as number) - (b.level as number))[0] ?? null;
}

export function materialWeaknesses(a: V3Assessment): Weakness[] {
  const byId = new Map<CategoryId, CategoryResult[]>();
  for (const c of [...a.strategy, ...a.placements.flatMap((p) => p.platform)]) byId.set(c.id, [...(byId.get(c.id) ?? []), c]);
  const out: Weakness[] = [];
  for (const [id, results] of byId) {
    const c = worst(results);
    if (!c) continue;
    const level = c.level as number;
    if (level <= 1 || (level === 2 && c.weight >= 15)) out.push({ id, label: c.label, level, points: c.points as number, effectiveWeight: c.effectiveWeight, rationale: c.rationale ?? "", observation: c.observation ?? "", evidenceIds: c.evidenceIds ?? [] });
  }
  // The weakness that costs the most readiness first.
  return out.sort((x, y) => y.effectiveWeight * (100 - y.points) - x.effectiveWeight * (100 - x.points));
}

const sentence = (t: string) => {
  const s = t.trim().replace(/\s+/g, " ");
  return s ? `${s.charAt(0).toUpperCase()}${s.slice(1)}${/[.!?]$/.test(s) ? "" : "."}` : s;
};

// "Test adding a 'Shop now' label near the bottom" as the edit it proposes: "Add a 'Shop now' label near the bottom." A test of a whole
// other version ("Test a version where…") is not an edit to this creative and is never made one.
export function experimentAsInstruction(idea: string): string | null {
  let t = idea.trim().replace(/^test a separate version:\s*/i, "");
  t = t.replace(/^(?:test|try)\s+/i, "");
  if (/^(?:a|an|the|another|one)\s+(?:separate\s+|new\s+|different\s+|short\s+|shorter\s+|longer\s+|alternative\s+|animated\s+|video\s+)*(?:version|variant|cut|edit|concept|format)\b/i.test(t)) return null;
  const m = t.match(/^([A-Za-z-]+ing)\b/);
  if (!m) return null;
  const base = baseOf(m[1]);
  if (!base) return null;
  return sentence(`${base}${t.slice(m[1].length)}`);
}

const stake = (w: Weakness) => Math.round(((w.effectiveWeight * (100 - w.points)) / 100) * STRATEGY_SHARE * 10) / 10;

// The assessment with an action for every material weakness the findings do not already address. Returns which were added and how.
export function withWeaknessCoverage(a: V3Assessment, only?: CategoryId[]): { assessment: V3Assessment; added: CoverageEntry[] } {
  const weak = materialWeaknesses(a).filter((w) => !only || only.includes(w.id));
  const findings = [...a.findings];
  const added: CoverageEntry[] = [];
  const usedExperiments = new Set<string>();
  for (const w of weak) {
    const forced = !!only;
    if (!forced && findings.some((f) => f.class !== "alternative" && f.category === w.id)) continue;
    const label = categoryDef(w.id).label;
    const subject = SUBJECT[w.id];
    const experiment = !forced && subject ? findings.find((f) => f.class === "alternative" && !usedExperiments.has(f.id) && subject.test(f.edit) && experimentAsInstruction(f.edit)) : undefined;
    const base = { class: "strategic" as const, category: w.id, requirement: null, evidenceIds: w.evidenceIds, evidence: [], timestamps: [], placements: [], impact: stake(w), priority: w.level <= 1 ? ("high" as const) : ("medium" as const), source: "model" as const };
    if (experiment) {
      usedExperiments.add(experiment.id);
      const edit = experimentAsInstruction(experiment.edit) as string;
      findings.splice(findings.indexOf(experiment), 1);
      findings.push({ ...base, id: `cov-${w.id}`, title: edit.replace(/[.!?]$/, ""), edit, problem: sentence(w.observation || w.rationale), evidenceIds: experiment.evidenceIds.length ? experiment.evidenceIds : w.evidenceIds, evidence: experiment.evidence, timestamps: experiment.timestamps });
      added.push({ category: w.id, label, level: w.level, status: "promoted_experiment", recId: `v3-cov-${w.id}` });
      continue;
    }
    if (!w.rationale.trim()) {
      added.push({ category: w.id, label, level: w.level, status: "unaddressed", recId: null, reason: "The assessment gave no rationale or edit for this weakness." });
      continue;
    }
    const action = categoryAction(label);
    // The rationale explains the level; what it says about the scale ("which keeps this from the top level") is not an instruction.
    const reason = w.rationale.replace(/,?\s*(?:which|and this|this|that)\s+(?:keeps|holds|stops|prevents|limits|caps)[^.]*?\b(?:level|score|points?)\b[^.]*\./gi, ".").replace(/[^.]*\b(?:level [0-4]|top level|the score|scored)\b[^.]*\.\s*/gi, "").trim();
    const edit = sentence(`${action}: ${(reason || w.rationale).charAt(0).toLowerCase()}${(reason || w.rationale).slice(1)}`);
    const id = forced ? `cov-${w.id}-r` : `cov-${w.id}`;
    findings.push({ ...base, id, title: action, edit, problem: sentence(w.observation || w.rationale) });
    added.push({ category: w.id, label, level: w.level, status: "from_rationale", recId: `v3-${id}` });
  }
  return { assessment: { ...a, findings }, added };
}

// After refining: every material weakness has a recommended change. An optional refinement that is its only action becomes a
// recommended change; anything still missing is reported (the caller may add an action from the rationale and refine again).
export function accountForWeaknesses(recs: Recommendation[], a: V3Assessment): { recs: Recommendation[]; entries: CoverageEntry[] } {
  const entries: CoverageEntry[] = [];
  let out = recs;
  for (const w of materialWeaknesses(a)) {
    const label = categoryDef(w.id).label.toLowerCase();
    const about = (r: Recommendation) => [...r.criteria, ...r.criteriaRaw].some((c) => c.toLowerCase() === label);
    const done = out.find((r) => about(r) && !r.optional);
    if (done) {
      entries.push({ category: w.id, label: categoryDef(w.id).label, level: w.level, status: "covered", recId: done.id });
      continue;
    }
    const optional = out.find((r) => about(r) && r.optional);
    if (optional) {
      out = out.map((r) => (r === optional ? { ...r, optional: false, notes: [...(r.notes ?? []), `Made a recommended change: it is the only action for a material weakness (${categoryDef(w.id).label}, level ${w.level} of 4).`] } : r));
      entries.push({ category: w.id, label: categoryDef(w.id).label, level: w.level, status: "promoted_optional", recId: optional.id });
      continue;
    }
    entries.push({ category: w.id, label: categoryDef(w.id).label, level: w.level, status: "unaddressed", recId: null, reason: "No recommendation for this weakness survived the output checks." });
  }
  return { recs: out, entries };
}
