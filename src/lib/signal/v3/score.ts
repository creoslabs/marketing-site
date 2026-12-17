// Methodology 3.0.0: the deterministic scorer.
//
// Inputs: the asset's evidence, the validated rubric judgements, the chosen placements, the objective and whether verified audience
// context exists. Output: every category's result, each component's score, each placement's readiness and technical status, and the
// overall readiness. The model never produces a number here: levels become points by LEVEL_POINTS, categories combine by the weights
// in config.ts, and the same inputs always give the same output.

import { CUT_PACE_THRESHOLDS, DURATION_THRESHOLDS, HOOK_WINDOW_SECONDS, PLATFORM_LABEL, SAFE_ZONE_SIDES, SAFE_ZONE_THRESHOLDS, ASPECT_TARGETS, type Platform } from "@/app/signal/data";
import { clearanceInPlacement, fitInPlacement, placementDef } from "@/app/signal/placements";
import { GUIDE_H, GUIDE_W, guideForPlatform, guideSentence, SAFE_ZONE_GUIDES, type SafeZoneGuide } from "@/app/signal/safe-zone-guides";
import { specFor, ASPECT_TOLERANCE } from "@/app/signal/specs";
import { formatClock } from "@/app/signal/format";
import type { Objective } from "@/app/signal/methodology";
import { hookWindowMaxGap, resolveHookMoment } from "../hook-evidence";
import {
  CATEGORIES, COMPONENT_WEIGHTS, LEVEL_POINTS, LEVEL_LABEL, MESSAGE_WINDOW_MIN_SECONDS, PROVISIONAL, V3_VERSION,
  categoryDef, durationLevel, profileOf, safeZoneLevel, timingLevel,
  type CategoryId, type Component, type Level,
} from "./config";
import { clearanceOf, meaningfulBoxes, hasOnScreenText, isSilentFile, momentAt, MOMENT_KEYS, MOMENT_LABEL, type AssetEvidence, type MomentKey } from "./evidence";
import type { Judgement, JudgementKey, Judgements } from "./judgements";
import { technicalCompliance, technicalStatusOf } from "./technical";
import type { CategoryResult, CategoryStatus, CheckResult, PlacementResultV3, TimelineEntry } from "./types";

export type ScoreContext = {
  evidence: AssetEvidence;
  judgements: Judgements;
  placements: Platform[];
  objective: Objective;
  // Verified audience context from the workspace's approved brand profile (null when there is none).
  brand: { profileVersion: number; audiences: string[] } | null;
  // The 3.x version the analysis is scored under; a stored analysis is re-derived under its own. Defaults to the current one.
  methodologyVersion?: string;
};

const round = (n: number) => Math.round(n);
const pointsOfLevel = (l: Level | null) => (l === null ? null : LEVEL_POINTS[l]);

function blank(id: CategoryId, status: CategoryStatus, reason: string | null): CategoryResult {
  const d = categoryDef(id);
  return { id, label: d.label, component: d.component, weight: d.weight, effectiveWeight: 0, status, points: null, level: null, checks: [], observation: "", rationale: "", evidenceIds: [], reason, source: d.source, adjustments: [] };
}

// A measured or mixed category from its checks: the weighted mean of the checks that were assessed (fixed shares in config).
function fromChecks(id: CategoryId, checks: CheckResult[], extra: Partial<CategoryResult> = {}, sharesOverride?: Record<string, number>): CategoryResult {
  const d = categoryDef(id);
  const shares = sharesOverride ?? d.checks ?? {};
  const scored = checks.filter((c) => c.status === "assessed" && c.level !== null);
  if (scored.length === 0) {
    const allNa = checks.length > 0 && checks.every((c) => c.status === "not_applicable");
    return { ...blank(id, allNa ? "not_applicable" : "unverified", checks.map((c) => c.evidence).filter(Boolean).join(" ") || null), checks, ...extra };
  }
  const total = scored.reduce((a, c) => a + (shares[c.id] ?? 1), 0);
  const points = scored.reduce((a, c) => a + (shares[c.id] ?? 1) * LEVEL_POINTS[c.level as Level], 0) / total;
  const level = Math.round(points / 25) as Level;
  return {
    ...blank(id, "assessed", null),
    points: round(points),
    level,
    checks,
    observation: scored.map((c) => c.evidence).join(" "),
    rationale: scored.map((c) => `${c.label}: ${LEVEL_LABEL[c.level as Level]}.`).join(" "),
    evidenceIds: [...new Set(checks.flatMap((c) => c.evidenceIds))],
    ...extra,
  };
}

function fromJudgement(id: CategoryId, j: Judgement | undefined, missing: string): CategoryResult {
  if (!j) return blank(id, "unverified", missing);
  if (j.status === "not_applicable") return { ...blank(id, "unverified", j.rationale || missing), adjustments: [...j.adjustments, "The model judged this not applicable; only Signal's rules can set a check aside, so it is reported as unable to verify."] };
  if (j.status === "insufficient_evidence" || j.level === null) return { ...blank(id, "unverified", j.rationale || j.adjustments[0] || missing), observation: j.observation, evidenceIds: j.evidenceIds, adjustments: j.adjustments };
  return { ...blank(id, "assessed", null), points: LEVEL_POINTS[j.level], level: j.level, observation: j.observation, rationale: j.rationale, evidenceIds: j.evidenceIds, adjustments: j.adjustments };
}

function rubricCheck(id: string, label: string, j: Judgement | undefined, fallback: string): CheckResult {
  if (!j || j.status !== "assessed" || j.level === null) return { id, label, status: "unverified", level: null, evidence: j?.rationale || j?.adjustments[0] || fallback, evidenceIds: j?.evidenceIds ?? [], source: "rubric" };
  return { id, label, status: "assessed", level: j.level, evidence: [j.observation, j.rationale].filter(Boolean).join(" "), evidenceIds: j.evidenceIds, source: "rubric" };
}

// ---------------------------------------------------------------------
// Measured checks
// ---------------------------------------------------------------------

function timingCheck(e: AssetEvidence, key: MomentKey, windowSeconds: number, label: string, placement: Platform): CheckResult {
  const id = key === "firstHook" ? "hook_timing" : "message_timing";
  const where = PLATFORM_LABEL[placement];
  const m = momentAt(e.moments[key]);
  const frameTimes = e.frames.map((f) => f.t);
  if (m.at === null) {
    // Absent only if the frames covered THIS placement's window finely enough to show it (no gap over a second).
    const dense = hookWindowMaxGap(frameTimes, windowSeconds) <= 1;
    if (key === "firstHook" && e.understanding?.hookType !== "none") return { id, label, status: "unverified", level: null, evidence: `No first meaningful hook was placed in the evidence for ${where}, so its timing could not be measured.`, evidenceIds: ["M:firstHook"], source: "measured" };
    if (!dense) return { id, label, status: "unverified", level: null, evidence: `${label} was not observed, but the sampled frames are too far apart in the opening to show it was absent.`, evidenceIds: [`M:${key}`], source: "measured" };
    return { id, label, status: "assessed", level: 0, evidence: `${label} was not observed in the sampled frames or the transcript.`, evidenceIds: [`M:${key}`], source: "measured" };
  }
  if (m.basis === "frames") {
    const moment = resolveHookMoment(m.at, frameTimes, windowSeconds);
    if (moment.status === "ambiguous") {
      const [a, b] = moment.between;
      return { id, label, status: "unverified", level: null, evidence: `${label} first observed in the frame at ${formatClock(b)}; the frame at ${formatClock(a)} did not show it, so the sampled frames cannot place it either side of the ${windowSeconds}s window on ${where}.`, evidenceIds: [`M:${key}`, `F@${b}`], source: "measured" };
    }
  }
  const level = timingLevel(m.at, windowSeconds);
  // Written as moments, as everywhere else ("first said at 0:36", not "said at 36.0s"). Wording only: the level is unchanged.
  const how = m.basis === "speech" ? `first said at ${formatClock(m.at)} (transcript)` : `first observed in the frame at ${formatClock(m.at)}`;
  return { id, label, status: "assessed", level, evidence: `${label} ${how}; the ${where} opening window is ${windowSeconds} seconds.`, evidenceIds: [`M:${key}`], source: "measured" };
}

function openingWindow(e: AssetEvidence, p: Platform): CategoryResult {
  if (e.format !== "video") return blank("opening_window", "not_applicable", e.format === "static" ? "A still image has no timeline; its first-glance impact is assessed under Hook effectiveness." : "A carousel has no timeline; its first card is assessed under Hook effectiveness.");
  const window = HOOK_WINDOW_SECONDS[p];
  return fromChecks("opening_window", [timingCheck(e, "firstHook", window, "The first meaningful hook", p), timingCheck(e, "primaryMessage", Math.max(MESSAGE_WINDOW_MIN_SECONDS, window), "The primary message", p)]);
}

// 3.0.1: only meaningful content counts (evidence.ts meaningfulBoxes), and a shortfall seen in a single sampled frame does not decide the
// level when other frames with the same content are clear: the level comes from the worst shortfall that recurs in at least two frames
// (or the only frame measured). The evidence names the element, the edge, the moment and the placement.
export function safeZoneCheck(e: AssetEvidence, p: Platform, version: string = V3_VERSION): CheckResult {
  if (version === "3.0.0") return safeZoneCheck300(e, p);
  // 3.0.2: Meta's Reels and Stories and TikTok are measured against their safe-zone layouts (app/signal/safe-zone-guides.ts), the same
  // shape the report draws. Other placements keep their margins. Analyses made under 3.0.0 and 3.0.1 keep their own rules.
  const layout = guideForPlatform(p);
  if (layout && !versionBefore(version, "3.0.2")) return safeZoneCheckGuided(e, p, SAFE_ZONE_GUIDES[layout]);
  const { topPct, bottomPct } = SAFE_ZONE_THRESHOLDS[p];
  const side = SAFE_ZONE_SIDES[p];
  const fit = fitInPlacement(p, e.file.width, e.file.height);
  type Hit = { short: number; edge: string; t: number; clear: number; need: number; what: string };
  const hits: Hit[] = [];
  let measuredFrames = 0;
  for (const f of e.frames) {
    const boxes = meaningfulBoxes(f);
    if (boxes.length === 0) continue;
    measuredFrames++;
    for (const k of boxes) {
      const inFrame = clearanceInPlacement(fit, k.box.y, 100 - (k.box.y + k.box.h));
      const edges: [string, number, number][] = [["top", inFrame.topPct, topPct], ["bottom", inFrame.bottomPct, bottomPct]];
      if (side != null) edges.push(["left", k.box.x, side], ["right", 100 - (k.box.x + k.box.w), side]);
      for (const [edge, clear, need] of edges) if (need - clear > 0) hits.push({ short: need - clear, edge, t: f.t, clear: Math.max(0, Math.round(clear * 10) / 10), need, what: k.what });
    }
  }
  const guide = `Signal's guideline for ${PLATFORM_LABEL[p]} is ${topPct}% top, ${bottomPct}% bottom${side != null ? `, ${side}% each side` : ""} clear.`;
  if (measuredFrames === 0) return { id: "safe_zone", label: "Safe zones", status: "assessed", level: 4, evidence: `No text, product or logo a viewer would need was observed in any sampled frame, so nothing meaningful sits under the interface. ${guide}`, evidenceIds: e.frames.slice(0, 1).map((f) => `F@${f.t}`), source: "guideline" };
  if (hits.length === 0) return { id: "safe_zone", label: "Safe zones", status: "assessed", level: 4, evidence: `Meaningful text, products and logos stay clear of every margin in all ${measuredFrames} sampled frames that show them. ${guide}`, evidenceIds: e.frames.slice(0, 1).map((f) => `F@${f.t}`), source: "guideline" };
  const framesAt = (edge: string) => new Set(hits.filter((h) => h.edge === edge).map((h) => h.t)).size;
  const recurring = hits.filter((h) => framesAt(h.edge) >= 2 || measuredFrames === 1);
  const decide = (recurring.length ? recurring : hits).reduce((a, b) => (b.short > a.short ? b : a));
  const worst = hits.reduce((a, b) => (b.short > a.short ? b : a));
  const level = recurring.length ? safeZoneLevel(decide.short) : Math.max(3, safeZoneLevel(decide.short)) as Level;
  const at = (t: number) => (e.format === "video" ? ` at ${formatClock(t)}` : e.format === "carousel" ? ` on card ${t}` : "");
  const frames = framesAt(decide.edge);
  const what = decide.what.charAt(0).toUpperCase() + decide.what.slice(1);
  const evidence = `${what} sits ${decide.clear}% from the ${decide.edge}${at(decide.t)}, ${Math.round(decide.short * 10) / 10} points inside ${PLATFORM_LABEL[p]}'s ${decide.need}% margin${frames > 1 ? ` (${frames} of ${measuredFrames} sampled frames are affected)` : ""}.${!recurring.length ? " It appears in a single sampled frame only, so it is treated as a minor risk." : ""}${worst !== decide ? ` A larger single-frame shortfall${at(worst.t)} is not repeated in other frames.` : ""} Positions are estimated from sampled frames. ${guide}`;
  return { id: "safe_zone", label: "Safe zones", status: "assessed", level, evidence, evidenceIds: [`F@${decide.t}`], source: "guideline" };
}

// "3.0.1" is before "3.0.2"; "3.1.0" is not. Unknown or missing versions count as the current one.
function versionBefore(version: string, than: string): boolean {
  const a = version.split(".").map((n) => parseInt(n, 10));
  const b = than.split(".").map((n) => parseInt(n, 10));
  if (a.some((n) => !Number.isFinite(n))) return false;
  for (let i = 0; i < 3; i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) < (b[i] ?? 0);
  return false;
}

// The safe zone as the placement's own layout on a 1080 x 1920 screen: clear of the top and bottom, of each side, and of the wider
// right-hand margin beside the button column for content that reaches below the step. The same counting rules as 3.0.1 (meaningful
// content only; a shortfall in a single frame does not decide the level). Shortfalls are compared in percent of the screen, as before;
// the evidence gives them in pixels, as the layout does.
function safeZoneCheckGuided(e: AssetEvidence, p: Platform, g: SafeZoneGuide): CheckResult {
  const fit = fitInPlacement(p, e.file.width, e.file.height);
  const pctH = (px: number) => (px / GUIDE_H) * 100;
  const pctW = (px: number) => (px / GUIDE_W) * 100;
  const stepPct = pctH(g.step.y);
  type Hit = { short: number; edge: string; t: number; clearPx: number; needPx: number; what: string; name: string; priority: number };
  const hits: Hit[] = [];
  let measuredFrames = 0;
  for (const f of e.frames) {
    const boxes = meaningfulBoxes(f);
    if (boxes.length === 0) continue;
    measuredFrames++;
    for (const k of boxes) {
      const inFrame = clearanceInPlacement(fit, k.box.y, 100 - (k.box.y + k.box.h));
      const reachesStep = 100 - inFrame.bottomPct > stepPct;
      const right = 100 - (k.box.x + k.box.w);
      const edges: [string, number, number, number][] = [
        ["top", inFrame.topPct, pctH(g.top), GUIDE_H],
        ["bottom", inFrame.bottomPct, pctH(g.bottom), GUIDE_H],
        ["left", k.box.x, pctW(g.left), GUIDE_W],
        [reachesStep ? "right, beside the buttons" : "right", right, pctW(reachesStep ? g.step.right : g.right), GUIDE_W],
      ];
      for (const [edge, clear, need, span] of edges) {
        // Content exactly on the drawn edge is inside it: a shortfall of a billionth of a point is floating-point subtraction, not a
        // position (SIG-009; the overlay draws the same edge from the same numbers).
        if (need - clear > 1e-9) hits.push({ short: need - clear, edge, t: f.t, clearPx: Math.max(0, Math.round((clear / 100) * span)), needPx: Math.round((need / 100) * span), what: k.what, name: k.name, priority: k.priority });
      }
    }
  }
  const guide = guideSentence(g, PLATFORM_LABEL[p]);
  if (measuredFrames === 0) return { id: "safe_zone", label: "Safe zones", status: "assessed", level: 4, evidence: `No text, product or logo a viewer would need was observed in any sampled frame, so nothing meaningful sits under the interface. ${guide}`, evidenceIds: e.frames.slice(0, 1).map((f) => `F@${f.t}`), source: "guideline" };
  if (hits.length === 0) return { id: "safe_zone", label: "Safe zones", status: "assessed", level: 4, evidence: `Meaningful text, products and logos stay inside the safe zone in all ${measuredFrames} sampled frames that show them. ${guide}`, evidenceIds: e.frames.slice(0, 1).map((f) => `F@${f.t}`), source: "guideline" };
  const framesAt = (edge: string) => new Set(hits.filter((h) => h.edge === edge).map((h) => h.t)).size;
  const recurring = hits.filter((h) => framesAt(h.edge) >= 2 || measuredFrames === 1);
  const decide = (recurring.length ? recurring : hits).reduce((a, b) => (b.short > a.short ? b : a));
  const worst = hits.reduce((a, b) => (b.short > a.short ? b : a));
  const level = recurring.length ? safeZoneLevel(decide.short) : Math.max(3, safeZoneLevel(decide.short)) as Level;
  const at = (t: number) => (e.format === "video" ? ` at ${formatClock(t)}` : e.format === "carousel" ? ` on card ${t}` : "");
  const frames = framesAt(decide.edge);
  const what = decide.what.charAt(0).toUpperCase() + decide.what.slice(1);
  // Every element under the interface, most important first (SIG-020): a disclosure before a claim before a call to action before the
  // product, then captions. The level above is unchanged (the deciding shortfall); this decides what the recommendation names.
  const pool = recurring.length ? recurring : hits;
  const seen = new Map<string, Hit>();
  for (const h of [...pool].sort((a, b) => a.priority - b.priority || b.short - a.short)) if (!seen.has(h.what)) seen.set(h.what, h);
  const ranked = [...seen.values()].slice(0, 4);
  const affected = ranked.length > 1 || ranked[0]?.what !== decide.what ? ` Under the interface, most important first: ${ranked.map((h) => `${h.what} (${h.edge}${at(h.t)})`).join("; ")}.` : "";
  const evidence = `${what} sits ${decide.clearPx}px from the ${decide.edge}${at(decide.t)}, inside the ${decide.needPx}px ${PLATFORM_LABEL[p]} keeps clear there${frames > 1 ? ` (${frames} of ${measuredFrames} sampled frames are affected)` : ""}.${!recurring.length ? " It appears in a single sampled frame only, so it is treated as a minor risk." : ""}${worst !== decide ? ` A larger single-frame shortfall${at(worst.t)} is not repeated in other frames.` : ""}${affected} The safe-zone edges are exact; the positions of the elements are estimated from sampled frames. ${guide}`;
  // The frames of the elements named, most important first, then the deciding shortfall's: a recommendation about a disclaimer at 0:37
  // opens at 0:37, not at the deepest shortfall elsewhere (17 Dec audit). The level is still the deciding shortfall's.
  const evidenceIds = [...new Set([...ranked.map((h) => `F@${h.t}`), `F@${decide.t}`])];
  return { id: "safe_zone", label: "Safe zones", status: "assessed", level, evidence, evidenceIds, source: "guideline" };
}

function safeZoneCheck300(e: AssetEvidence, p: Platform): CheckResult {
  const { topPct, bottomPct } = SAFE_ZONE_THRESHOLDS[p];
  const side = SAFE_ZONE_SIDES[p];
  const fit = fitInPlacement(p, e.file.width, e.file.height);
  let worst = { short: -Infinity, edge: "", t: 0, clear: 0, need: 0 };
  let measuredFrames = 0;
  for (const f of e.frames) {
    const c = clearanceOf(f);
    if (!c) continue;
    measuredFrames++;
    const inFrame = clearanceInPlacement(fit, c.top, c.bottom);
    const edges: [string, number, number][] = [["top", inFrame.topPct, topPct], ["bottom", inFrame.bottomPct, bottomPct]];
    if (side != null) edges.push(["left", c.left, side], ["right", c.right, side]);
    for (const [edge, clear, need] of edges) if (need - clear > worst.short) worst = { short: need - clear, edge, t: f.t, clear, need };
  }
  const guide = `Signal's guideline for ${PLATFORM_LABEL[p]} is ${topPct}% top, ${bottomPct}% bottom${side != null ? `, ${side}% each side` : ""} clear.`;
  if (measuredFrames === 0) return { id: "safe_zone", label: "Safe zones", status: "assessed", level: 4, evidence: `No key content (text, logo, product, face) was observed in any sampled frame, so nothing sits under the interface. ${guide}`, evidenceIds: e.frames.slice(0, 1).map((f) => `F@${f.t}`), source: "guideline" };
  const level = safeZoneLevel(worst.short);
  const at = e.format === "video" ? ` (frame at ${formatClock(worst.t)})` : e.format === "carousel" ? ` (card ${worst.t})` : "";
  const evidence = worst.short <= 0 ? `Key content stays clear of every margin in all ${measuredFrames} frames with key content. ${guide}` : `Closest key content is ${worst.clear}% from the ${worst.edge}${at}, ${Math.round(worst.short * 10) / 10} points inside the ${worst.need}% margin. Positions are estimated from sampled frames. ${guide}`;
  return { id: "safe_zone", label: "Safe zones", status: "assessed", level, evidence, evidenceIds: [`F@${worst.t}`], source: "guideline" };
}

function shapeCheck(e: AssetEvidence, p: Platform): CheckResult {
  const fmt = e.format === "video" ? "video" : "static";
  const shapes = e.format === "carousel" && e.cards?.length ? e.cards : [{ width: e.file.width, height: e.file.height }];
  const targets = ASPECT_TARGETS[p][fmt];
  const label = PLATFORM_LABEL[p];
  if (!shapes[0].width || !shapes[0].height || targets.length === 0) return { id: "shape_fit", label: "Shape for the placement", status: "unverified", level: null, evidence: "The creative's shape could not be read.", evidenceIds: ["X:file"], source: "guideline" };
  const ratio = shapes[0].width / shapes[0].height;
  const recommended = targets.find((t) => Math.abs(ratio - t.ratio) < 0.03);
  const fit = fitInPlacement(p, shapes[0].width, shapes[0].height);
  const spec = specFor(p);
  const acc = fmt === "static" && spec.acceptedAspectStatic !== undefined ? spec.acceptedAspectStatic : spec.acceptedAspect;
  const accepted = acc ? ("ratios" in acc ? acc.ratios.some((r) => Math.abs(ratio - r.ratio) / r.ratio <= ASPECT_TOLERANCE) : ratio >= acc.between[0] * (1 - ASPECT_TOLERANCE) && ratio <= acc.between[1] * (1 + ASPECT_TOLERANCE)) : null;
  const wants = targets.map((t) => t.label).join(" or ");
  if (recommended) return { id: "shape_fit", label: "Shape for the placement", status: "assessed", level: 4, evidence: `${recommended.label} is a recommended shape for ${label}.`, evidenceIds: ["X:file"], source: "guideline" };
  if (accepted === false) return { id: "shape_fit", label: "Shape for the placement", status: "assessed", level: 1, evidence: `This shape is not one ${label} accepts; it recommends ${wants}.`, evidenceIds: ["X:file"], source: "guideline" };
  if (fit.mode !== "native" && fit.basis === "official") return { id: "shape_fit", label: "Shape for the placement", status: "assessed", level: 2, evidence: `${fit.note ?? `${label} shows this shape with bars.`} The creative fills only part of the screen; ${label} recommends ${wants}.`, evidenceIds: ["X:file"], source: "guideline" };
  return { id: "shape_fit", label: "Shape for the placement", status: "assessed", level: 2, evidence: `Accepted, but not the shape ${label} recommends (${wants}).`, evidenceIds: ["X:file"], source: "guideline" };
}

function durationCheck(e: AssetEvidence, p: Platform): CheckResult {
  const d = e.file.durationSeconds;
  if (d == null || d <= 0) return { id: "duration", label: "Length for the placement", status: "unverified", level: null, evidence: "The length was not recorded.", evidenceIds: ["X:file"], source: "guideline" };
  const { passSeconds, partialSeconds } = DURATION_THRESHOLDS[p];
  const plays = placementDef(p)?.playsUpTo;
  if (plays && d > plays) return { id: "duration", label: "Length for the placement", status: "assessed", level: 1, evidence: `${formatClock(d)}; only the first ${plays} seconds play in ${PLATFORM_LABEL[p]}.`, evidenceIds: ["X:file"], source: "guideline" };
  const level = durationLevel(d, passSeconds, partialSeconds);
  return { id: "duration", label: "Length for the placement", status: "assessed", level, evidence: `${formatClock(d)}; Signal's guideline for ${PLATFORM_LABEL[p]} is ${passSeconds}s or less, and up to ${partialSeconds}s is workable.`, evidenceIds: ["X:file"], source: "guideline" };
}

// ---------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------

const find = (js: Judgement[], key: JudgementKey, placement: Platform | null = null) => js.find((j) => j.key === key && (placement === null || j.placement === placement));

function platformCategories(c: ScoreContext, p: Platform): CategoryResult[] {
  const e = c.evidence;
  const js = c.judgements.items;
  const silent = isSilentFile(e);
  const still = e.format !== "video";

  const text = hasOnScreenText(e) ? fromJudgement("text_legibility", find(js, "text_legibility"), "Text legibility was not judged.") : blank("text_legibility", "not_applicable", "No on-screen text was observed, so there is nothing to read. Whether the creative works without words is assessed under Message clarity.");

  let sound: CategoryResult;
  if (still) sound = blank("sound_experience", "not_applicable", "A still image has no sound.");
  else if (silent) sound = blank("sound_experience", "not_applicable", e.audio?.status === "no_track" ? "The file has no audio track: it is silent by design, and how well it communicates is assessed under Message clarity." : "The audio is silent throughout: the creative is visual by design, and how well it communicates is assessed under Message clarity.");
  else {
    const share = profileOf(p).soundOffShare;
    const off = rubricCheck("sound_off", "Sound off", find(js, "sound_off"), "The muted experience was not judged.");
    const on = rubricCheck("sound_on", "Sound on", find(js, "sound_on"), "The audio experience was not judged.");
    sound = fromChecks("sound_experience", [off, on], {}, { sound_off: share, sound_on: 1 - share });
    sound.rationale = `${sound.rationale} ${PLATFORM_LABEL[p]}: ${profileOf(p).consumption} (Signal's guideline: sound off counts for ${Math.round(share * 100)}% of this category here.)`.trim();
  }

  const pacing = still
    ? blank("pacing_duration", "not_applicable", "A still image has no length or pace.")
    : fromChecks("pacing_duration", [durationCheck(e, p), rubricCheck("pacing", "Pace", find(js, "pacing"), "The pace was not judged.")]);
  if (!still && e.cuts) pacing.observation = `${pacing.observation} At least ${e.cuts.times.length} cut${e.cuts.times.length === 1 ? "" : "s"} counted (a minimum: some changes can be missed). Signal's pace guideline for ${PLATFORM_LABEL[p]} is a shot every ${CUT_PACE_THRESHOLDS[p].fastSeconds}s or faster for fast-paced work; a slower, deliberate pace is not penalised.`.trim();

  return [
    openingWindow(e, p),
    fromChecks("framing_safe_zones", [safeZoneCheck(e, p, c.methodologyVersion), shapeCheck(e, p)]),
    text,
    sound,
    pacing,
    fromJudgement("platform_native", find(js, "platform_native", p), `Platform-native execution for ${PLATFORM_LABEL[p]} was not judged.`),
  ];
}

function strategyCategories(c: ScoreContext): CategoryResult[] {
  const e = c.evidence;
  const js = c.judgements.items;
  const claims = e.understanding?.claims ?? [];
  const out: CategoryResult[] = [];
  for (const id of ["hook", "message_clarity", "value_proposition", "product_brand", "audience_relevance", "credibility", "cta_objective", "narrative"] as CategoryId[]) {
    if (id === "audience_relevance" && (!c.brand || c.brand.audiences.length === 0)) {
      const inferred = e.understanding?.inferredAudience;
      out.push({ ...blank(id, "unverified", `No approved brand profile names an audience for this workspace, so audience relevance is not scored.${inferred ? ` The creative appears to be aimed at ${inferred.description.replace(/\.$/, "")} (inferred from the creative, not verified).` : ""}`), contextBasis: "unavailable" });
      continue;
    }
    if (id === "credibility" && claims.length === 0 && c.objective !== "leads" && c.objective !== "sales") {
      out.push(blank(id, "not_applicable", "The creative makes no claims that need support, and the objective does not call for proof. The absence of social proof is not a weakness."));
      continue;
    }
    if (id === "narrative" && e.format === "static") {
      out.push(blank(id, "not_applicable", "A single image has no sequence; its visual hierarchy is assessed under Hook effectiveness and Message clarity."));
      continue;
    }
    const r = fromJudgement(id, find(js, id as JudgementKey), `${categoryDef(id).label} was not judged.`);
    if (id === "audience_relevance") r.contextBasis = "verified";
    out.push(r);
  }
  return out;
}

// Weighted mean of a component's assessed categories; sets each category's effective weight (its share of readiness, in percent).
function componentScore(cats: CategoryResult[], component: Component): number | null {
  const scored = cats.filter((k) => k.status === "assessed" && k.points !== null);
  const total = scored.reduce((a, k) => a + k.weight, 0);
  for (const k of cats) k.effectiveWeight = k.status === "assessed" && total > 0 ? Math.round(((k.weight / total) * COMPONENT_WEIGHTS[component] * 100) * 10) / 10 : 0;
  if (total === 0) return null;
  return round(scored.reduce((a, k) => a + k.weight * (k.points as number), 0) / total);
}

// Share of the readiness weight that applies (assessed or unable to verify) which was actually assessed.
function coverageOf(cats: CategoryResult[]): number | null {
  const w = (k: CategoryResult) => (k.weight / 100) * COMPONENT_WEIGHTS[k.component];
  const applicable = cats.filter((k) => k.status !== "not_applicable");
  const total = applicable.reduce((a, k) => a + w(k), 0);
  if (total === 0) return null;
  return Math.round((applicable.filter((k) => k.status === "assessed").reduce((a, k) => a + w(k), 0) / total) * 100) / 100;
}

export type Scored = {
  strategy: CategoryResult[];
  strategyScore: number | null;
  placements: PlacementResultV3[];
  platformScore: number | null;
  readiness: number;
  range: { min: number; max: number; lowest: Platform; highest: Platform } | null;
  technical: { ready: Platform[]; notReady: Platform[]; unverified: Platform[] };
  coverage: number | null;
  provisional: boolean;
  reasons: string[];
  timeline: TimelineEntry[];
};

export function readinessFrom(platformScore: number | null, strategyScore: number | null): number | null {
  if (platformScore === null && strategyScore === null) return null;
  if (platformScore === null) return strategyScore;
  if (strategyScore === null) return platformScore;
  return round(platformScore * COMPONENT_WEIGHTS.platform + strategyScore * COMPONENT_WEIGHTS.strategy);
}

export function scoreV3(c: ScoreContext): Scored {
  const strategy = strategyCategories(c);
  const strategyScore = componentScore(strategy, "strategy");
  const strategyAssessed = strategy.filter((k) => k.status === "assessed").length;
  const placements: PlacementResultV3[] = c.placements.map((p) => {
    const platform = platformCategories(c, p);
    const platformScore = componentScore(platform, "platform");
    const technical = technicalCompliance(p, c.evidence.format, c.evidence.file, c.evidence.cards);
    const coverage = coverageOf([...platform, ...strategy]);
    const reasons: string[] = [];
    if (coverage !== null && coverage < PROVISIONAL.minCoverage) reasons.push(`only ${Math.round(coverage * 100)}% of the readiness weight that applies could be assessed`);
    const platformAssessed = platform.filter((k) => k.status === "assessed").length;
    if (platformAssessed < PROVISIONAL.minPlatformCategories) reasons.push(`only ${platformAssessed} platform suitability ${platformAssessed === 1 ? "category" : "categories"} could be assessed for ${PLATFORM_LABEL[p]}`);
    return { placement: p, technical, technicalStatus: technicalStatusOf(technical), platform, platformScore, readiness: readinessFrom(platformScore, strategyScore), coverage, provisional: reasons.length > 0, reasons };
  });
  const ready = placements.filter((x) => x.readiness !== null);
  const mean = (xs: number[]) => (xs.length ? round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);
  const readiness = mean(ready.map((x) => x.readiness as number)) ?? 0;
  const platformScore = mean(placements.map((x) => x.platformScore).filter((x): x is number => x !== null));
  const sorted = [...ready].sort((a, b) => (a.readiness as number) - (b.readiness as number));
  const range = sorted.length > 1 ? { min: sorted[0].readiness as number, max: sorted[sorted.length - 1].readiness as number, lowest: sorted[0].placement, highest: sorted[sorted.length - 1].placement } : null;
  const reasons = [...new Set(placements.flatMap((x) => x.reasons))];
  if (strategyAssessed < PROVISIONAL.minStrategyCategories) reasons.push(`only ${strategyAssessed} creative strategy categories could be assessed`);
  if (!c.evidence.understanding) reasons.push("Signal could not establish what the creative is from the evidence");
  const coverages = placements.map((x) => x.coverage).filter((x): x is number => x !== null);
  const timeline: TimelineEntry[] = MOMENT_KEYS.map((key) => {
    const m = momentAt(c.evidence.moments[key]);
    return { key, label: MOMENT_LABEL[key], at: m.at, basis: m.basis, what: c.evidence.moments[key]?.what ?? "" };
  });
  return {
    strategy,
    strategyScore,
    placements,
    platformScore,
    readiness,
    range,
    technical: { ready: placements.filter((x) => x.technicalStatus === "ready").map((x) => x.placement), notReady: placements.filter((x) => x.technicalStatus === "not_ready").map((x) => x.placement), unverified: placements.filter((x) => x.technicalStatus === "unverified").map((x) => x.placement) },
    coverage: coverages.length ? Math.min(...coverages) : null,
    provisional: reasons.length > 0,
    reasons,
    timeline,
  };
}

export { V3_VERSION, CATEGORIES, pointsOfLevel };
