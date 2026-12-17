// Methodology 3.0.0: prioritised findings in four classes.
//
//   Mandatory publishing issues  a verified technical requirement fails for a chosen placement
//   Strategic improvements       issues in creative strategy categories that are below Good, or that the model marks major
//   Execution refinements        issues in platform suitability categories, and minor strategy issues on categories already Good
//   Alternative creative tests   different concepts worth testing as separate versions, never a correction to this creative
//
// Every scored finding names its category and the evidence it rests on. Measured categories (safe zones, timing, length) get Signal's
// own instruction built from the measurement, so the model cannot over- or under-state them. A model edit that would replace the
// creative's approach (a presenter for an animation, UGC styling for a produced film) is moved to Alternative tests. Ordered by class,
// then by the readiness points the category leaves on the table under this methodology (an estimate from Signal's own scoring, never a
// prediction of performance).
//
// Pure: no I/O.

import { durationAdvice } from "./duration-advice";
import type { Platform } from "@/app/signal/data";
import { formatClock } from "@/app/signal/format";
import { isConceptShift } from "@/app/signal/presentation";
import { COMPONENT_WEIGHTS, FINDING_CLASS_ORDER, categoryDef, type CategoryId, type FindingClass } from "./config";
import { MOMENT_LABEL, momentAt, timeOfEvidence, type AssetEvidence } from "./evidence";
import type { Issue, Judgements } from "./judgements";
import type { Scored } from "./score";
import type { CategoryResult, FindingV3 } from "./types";
import { humaniseRefs, shortTitle } from "../rec-refine";

const TECH_EDIT: Record<string, string> = {
  "Aspect ratio": "Re-export in an aspect ratio this placement accepts",
  "Minimum resolution": "Re-export at or above this placement's minimum resolution",
  "Video length limits": "Trim the video to within this placement's length limit",
  "File size": "Re-encode the file below this placement's size limit",
  Bitrate: "Re-encode at or above this placement's minimum bitrate",
};

// Owner precedence when two categories raise the same problem: the more specific, measured owner keeps it.
const PRECEDENCE: CategoryId[] = ["framing_safe_zones", "opening_window", "pacing_duration", "text_legibility", "sound_experience", "platform_native", "message_clarity", "hook", "value_proposition", "product_brand", "cta_objective", "credibility", "audience_relevance", "narrative"];

const STOP = new Set(["the", "and", "into", "with", "that", "this", "for", "from", "your", "its", "are", "can", "not", "all", "one", "any", "than", "then", "when", "have", "has", "was", "will", "each", "more", "less", "make", "sure"]);
function words(t: string): Set<string> {
  return new Set(t.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)).map((w) => (w.length > 3 && w.endsWith("s") ? w.slice(0, -1) : w)));
}
// An instruction to shorten the whole ad ("cut the ad to 30 seconds", "reduce the overall length"), as opposed to tightening a moment.
export const WHOLE_LENGTH = /\b(?:shorten|cut|trim|reduce|bring)\b[^.;]{0,50}\b(?:(?:the )?(?:whole|overall|entire|total) (?:ad|video|creative|edit|piece|length|runtime|duration)|(?:the )?(?:ad|video|creative)(?:'s)? (?:length|runtime|duration)|to (?:about |around |under |roughly |at most )?\d{1,3}\s*(?:s|sec|secs|seconds)\b|a (?:shorter|\d{1,3}[- ]second) (?:version|cut|edit))/i;

export function similar(a: string, b: string): boolean {
  const A = words(a);
  const B = words(b);
  if (A.size === 0 || B.size === 0) return false;
  let shared = 0;
  for (const w of A) if (B.has(w)) shared++;
  return shared / Math.min(A.size, B.size) >= 0.6;
}

const sentence = (t: string) => {
  const s = t.trim().replace(/[.\s]+$/, "");
  return s ? `${s.charAt(0).toUpperCase()}${s.slice(1)}.` : "";
};
// A short editorial title (under 70 characters, never cut mid-phrase, no placement list): rec-refine.ts shortTitle.
const titleOf = (edit: string) => shortTitle(humaniseRefs(edit));

// Readiness points at stake in a category (if it were fully met), averaged over the placements it was assessed for.
function stakeOf(id: CategoryId, scored: Scored): number {
  const def = categoryDef(id);
  const cats: CategoryResult[] = def.component === "strategy" ? scored.strategy.filter((k) => k.id === id) : scored.placements.flatMap((p) => p.platform.filter((k) => k.id === id));
  const vals = cats.filter((k) => k.status === "assessed" && k.points !== null).map((k) => (k.effectiveWeight * (100 - (k.points as number))) / 100);
  if (vals.length === 0) return 0;
  return Math.round((vals.reduce((a, b) => a + b, 0) / (def.component === "strategy" ? vals.length : scored.placements.length)) * 10) / 10;
}

function placementsWhere(id: CategoryId, scored: Scored, below = 100): Platform[] {
  return scored.placements.filter((p) => p.platform.some((k) => k.id === id && k.status === "assessed" && (k.points ?? 100) < below)).map((p) => p.placement);
}

function evidenceText(ids: string[], e: AssetEvidence): string[] {
  return ids.slice(0, 4).map((id) => {
    const f = id.match(/^F@(\d+)$/);
    if (f) return `${e.format === "carousel" ? `Card ${f[1]}` : `Frame at ${formatClock(Number(f[1]))}`}: ${e.frames.find((x) => x.t === Number(f[1]))?.description ?? ""}`.trim();
    const t = id.match(/^T@(\d+)#(\d+)$/);
    if (t) {
      const block = e.frames.find((x) => x.t === Number(t[1]))?.text[Number(t[2]) - 1];
      return block ? `On-screen text${e.format === "video" ? ` at ${formatClock(Number(t[1]))}` : ""}: “${block.text}”` : humaniseRefs(id);
    }
    const s = id.match(/^S(\d+)$/);
    if (s && e.speech.status === "transcribed") {
      const seg = e.speech.segments[Number(s[1]) - 1];
      return seg ? `Said at ${formatClock(seg.start)}: “${seg.text}”` : "The transcript";
    }
    const m = id.match(/^M:(\w+)$/);
    if (m) {
      const at = timeOfEvidence(id, e);
      const label = (MOMENT_LABEL as Record<string, string>)[m[1]] ?? m[1];
      return `${label}${at != null ? ` at ${e.format === "carousel" ? `card ${at}` : formatClock(at)}` : ": not observed"}`;
    }
    return humaniseRefs(id);
  });
}

// In the order the evidence lists them (the safe-zone check lists the most important element first).
function timesInOrder(ids: string[], e: AssetEvidence): number[] {
  if (e.format !== "video") return [];
  return [...new Set(ids.map((id) => timeOfEvidence(id, e)).filter((t): t is number => t != null).map((t) => Math.floor(t)))].slice(0, 6);
}
function timesOf(ids: string[], e: AssetEvidence): number[] {
  if (e.format !== "video") return [];
  return [...new Set(ids.map((id) => timeOfEvidence(id, e)).filter((t): t is number => t != null).map((t) => Math.floor(t)))].sort((a, b) => a - b).slice(0, 6);
}

// Signal's own instruction for a measured category, built from the measurement that lowered it.
function measuredFindings(scored: Scored, e: AssetEvidence): FindingV3[] {
  const out: FindingV3[] = [];
  for (const id of ["framing_safe_zones", "opening_window", "pacing_duration"] as CategoryId[]) {
    // Each measured check is read per placement, so a finding names only the placements where THAT check fell short.
    const byCheck = new Map<string, { placement: Platform; check: CategoryResult["checks"][number] }[]>();
    for (const p of scored.placements) {
      const cat = p.platform.find((k) => k.id === id);
      for (const c of cat?.checks ?? []) {
        if (c.status !== "assessed" || c.source === "rubric" || (c.level ?? 4) > 2) continue;
        // A shape a placement does not accept is already a mandatory publishing issue; it is not raised twice.
        if (c.id === "shape_fit" && p.technical.some((t) => t.name === "Aspect ratio" && t.status === "fail")) continue;
        byCheck.set(c.id, [...(byCheck.get(c.id) ?? []), { placement: p.placement, check: c }]);
      }
    }
    for (const [checkId, hits] of byCheck) {
      const c = [...hits].sort((a, b) => (a.check.level ?? 4) - (b.check.level ?? 4))[0].check;
      const where = hits.map((h) => h.placement);
      const edit =
        checkId === "safe_zone" ? "Move the affected text, logo or product inward so it sits inside the placement's safe zone; the evidence names the tightest moment and edge."
        : checkId === "shape_fit" ? "Export a version in the recommended shape rather than relying on bars or an accepted-but-not-recommended ratio."
        : checkId === "hook_timing" ? "Bring the first meaningful hook forward so it lands inside the opening window: open on the moment that currently arrives later."
        : checkId === "message_timing" ? "State the primary message earlier, on screen or in the first spoken line, so it is established inside the opening seconds."
        : checkId === "duration" ? "Cut a shorter version, keeping the hook, the core message and the close."
        : null;
      if (!edit) continue;
      // Length (SIG-033): each placement's own target, grouped, never one placement's figure for all (duration-advice.ts).
      if (checkId === "duration" && e.file.durationSeconds) {
        // What this creative's cut must keep, from its own evidence (17 Dec audit: the same generic instruction on 14 of 15 videos).
        const when = (k: "firstHook" | "firstProduct" | "primaryMessage" | "cta") => momentAt(e.moments?.[k]).at;
        const advice = durationAdvice(where, e.file.durationSeconds, { hook: when("firstHook"), product: when("firstProduct"), message: when("primaryMessage"), cta: when("cta") });
        if (!advice) continue;
        out.push({ id: `m-${id}-${checkId}`, class: "execution", title: advice.title, edit: advice.edit, problem: advice.problem, category: id, requirement: null, evidenceIds: c.evidenceIds, evidence: evidenceText(c.evidenceIds, e), timestamps: timesOf(c.evidenceIds, e), placements: advice.placements, impact: stakeOf(id, scored), priority: (c.level ?? 4) <= 1 ? "high" : "medium", source: "measured", durationAdvice: true });
        continue;
      }
      // A disclosure or the headline under the interface outranks a product shot there (SIG-020): the recommendation's priority, not the score.
      const critical = checkId === "safe_zone" && /(?:^|most important first: )the (?:disclaimer|headline)\b/i.test(c.evidence);
      out.push({ id: `m-${id}-${checkId}`, class: "execution", title: titleOf(edit), edit, problem: sentence(c.evidence), category: id, requirement: null, evidenceIds: c.evidenceIds, evidence: evidenceText(c.evidenceIds, e), timestamps: id === "framing_safe_zones" ? timesInOrder(c.evidenceIds, e).slice(0, 1) : timesOf(c.evidenceIds, e), placements: where, impact: stakeOf(id, scored), priority: (c.level ?? 4) <= 1 || critical ? "high" : "medium", source: "measured" });
    }
  }
  return out;
}

export function buildFindings(scored: Scored, judgements: Judgements, e: AssetEvidence): FindingV3[] {
  const findings: FindingV3[] = [];

  // Mandatory: each failing requirement once, with every placement it fails for.
  const fails = new Map<string, FindingV3>();
  for (const p of scored.placements) {
    for (const t of p.technical.filter((x) => x.status === "fail")) {
      const key = `${t.name}|${t.evidence.split(".")[0]}`;
      const existing = fails.get(key);
      if (existing) {
        existing.placements.push(p.placement);
        continue;
      }
      const edit = `${TECH_EDIT[t.name] ?? "Correct the file to meet this placement's requirement"} (${t.evidence.replace(/\.$/, "")}).`;
      fails.set(key, { id: `t-${t.name.toLowerCase().replace(/\s+/g, "-")}-${p.placement.toLowerCase().replace(/[^a-z]+/g, "-")}`, class: "mandatory", title: `${t.name} does not meet the requirement`, edit, problem: sentence(t.evidence), category: null, requirement: t.name, evidenceIds: ["X:file"], evidence: [t.evidence], timestamps: [], placements: [p.placement], impact: null, priority: "high", source: "requirement" });
    }
  }
  findings.push(...fails.values());

  // Model issues, owned by their category.
  const levelOf = (id: CategoryId): number | null => {
    const def = categoryDef(id);
    if (def.component === "strategy") return scored.strategy.find((k) => k.id === id)?.level ?? null;
    const ls = scored.placements.map((p) => p.platform.find((k) => k.id === id)?.level).filter((l): l is NonNullable<typeof l> => l != null);
    return ls.length ? Math.min(...ls) : null;
  };
  const owner: Record<string, CategoryId> = { sound_off: "sound_experience", sound_on: "sound_experience", pacing: "pacing_duration" };
  const raw: { id: CategoryId; issue: Issue; placement: Platform | null }[] = [];
  // Length is Signal's to judge, per placement (duration-advice.ts): a model issue that only says to make the whole ad shorter repeats it
  // and is left out when Signal's own length check fell short; one about pace within the ad (a pause, a repeated shot) stays (SIG-033).
  const lengthMeasured = scored.placements.some((p) => p.platform.find((k) => k.id === "pacing_duration")?.checks.some((c) => c.id === "duration" && c.status === "assessed" && (c.level ?? 4) <= 2));
  for (const j of judgements.items) {
    const id = (owner[j.key] ?? j.key) as CategoryId;
    for (const issue of j.issues) {
      if (lengthMeasured && id === "pacing_duration" && WHOLE_LENGTH.test(issue.edit)) continue;
      raw.push({ id, issue, placement: j.placement });
    }
  }
  raw.sort((a, b) => PRECEDENCE.indexOf(a.id) - PRECEDENCE.indexOf(b.id));
  const kept: typeof raw = [];
  for (const r of raw) {
    if (kept.some((k) => similar(k.issue.edit, r.issue.edit) || similar(k.issue.problem, r.issue.problem))) continue;
    kept.push(r);
  }
  const context = e.context;
  const alternatives: string[] = [];
  kept.forEach((r, i) => {
    const level = levelOf(r.id);
    // A category that is set aside, or could not be verified, has nothing to improve under this methodology.
    if (level === null) return;
    if (isConceptShift(r.issue.edit, context)) {
      alternatives.push(r.issue.edit);
      return;
    }
    const def = categoryDef(r.id);
    const cls: FindingClass = def.component === "strategy" ? (level <= 2 || r.issue.severity === "major" ? "strategic" : "execution") : "execution";
    const ids = r.issue.evidenceIds.length ? r.issue.evidenceIds : [];
    if (ids.length === 0) return; // an issue with no evidence is not published as a finding
    // Pace is judged once for the whole creative: its issues are the creative's, not each placement's that fell short only on length.
    const placements = r.id === "pacing_duration" && !r.placement ? [] : def.perPlacement ? (r.placement ? [r.placement] : placementsWhere(r.id, scored)) : [];
    const stake = stakeOf(r.id, scored);
    findings.push({
      id: `j-${r.id}-${i}`,
      class: cls,
      title: titleOf(r.issue.edit),
      ...(r.issue.heading ? { modelHeading: r.issue.heading } : {}),
      ...(r.issue.preserve ? { preserve: r.issue.preserve } : {}),
      edit: sentence(r.issue.edit),
      problem: sentence(r.issue.problem),
      category: r.id,
      requirement: null,
      evidenceIds: ids,
      evidence: evidenceText(ids, e),
      timestamps: timesOf(ids, e),
      placements,
      impact: stake,
      priority: level <= 1 || (r.issue.severity === "major" && stake >= 3) ? "high" : level <= 2 || stake >= 2 ? "medium" : "low",
      source: "model",
    });
  });

  // Measured categories: Signal's own instruction, unless a model issue for the same category already says the same.
  for (const m of measuredFindings(scored, e)) if (!findings.some((f) => f.category === m.category && similar(f.edit, m.edit))) findings.push(m);

  // Alternative creative tests: the model's ideas, plus any edit that would replace the approach.
  const tests = [...judgements.alternativeTests.map((a) => ({ idea: a.idea, rationale: a.rationale, ids: a.evidenceIds })), ...alternatives.map((idea) => ({ idea, rationale: "This would change the creative's approach, so it is a separate version to test rather than a correction.", ids: [] as string[] }))];
  const seen: string[] = [];
  tests.forEach((t, i) => {
    if (seen.some((s) => similar(s, t.idea))) return;
    seen.push(t.idea);
    const idea = /^test\b/i.test(t.idea) ? sentence(t.idea) : `Test a separate version: ${t.idea.charAt(0).toLowerCase()}${sentence(t.idea).slice(1)}`;
    findings.push({ id: `a-${i}`, class: "alternative", title: titleOf(idea), edit: idea, problem: sentence(t.rationale), category: null, requirement: null, evidenceIds: t.ids, evidence: evidenceText(t.ids, e), timestamps: timesOf(t.ids, e), placements: [], impact: null, priority: "low", source: "model" });
  });

  const rank = (f: FindingV3) => FINDING_CLASS_ORDER.indexOf(f.class) * 1000 - (f.impact ?? 0) * 10 + (f.priority === "high" ? 0 : f.priority === "medium" ? 1 : 2);
  return findings.sort((a, b) => rank(a) - rank(b)).slice(0, 14);
}

export { COMPONENT_WEIGHTS };
