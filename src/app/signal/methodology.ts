// Signal's scoring methodology, version 2.
//
// The original score mixed two different kinds of statement into one number:
// facts ("this file is 720p") and advice ("hooks usually land inside three
// seconds"). Version 2 keeps them apart.
//
//   Technical requirements  Objective, measured from the file and checked
//                           against a platform's published spec. Pass, Fail,
//                           Not applicable, or Unable to verify. An ad only
//                           fails one when the requirement is objectively not
//                           met, and only against a requirement we could
//                           confirm on an official page (see specs.ts).
//   Strategic best practice Judgement about how likely the creative is to do
//                           its job. Strong, Opportunity, Weak, Not
//                           applicable, or Unable to verify. Never a
//                           definitive failure: a 61-second TikTok is an
//                           opportunity to tighten, not a broken file.
//
// Readiness score = 75% strategic (re-weighted by campaign objective) +
// 25% technical pass rate. The weights are below, in one place, so a score
// can always be explained and a change to them is a version bump.
//
// Everything here is pure and deterministic: the same inputs give the same
// output, which is what makes repeat analyses comparable. Pure also means it
// runs on both the server and the client, and re-derives results for assets
// analysed before this version existed.

import { boundText, finishedOr, repairedText } from "@/lib/signal/editorial";
import { unverifiedAudioText, type AudioStatus } from "@/lib/signal/audio-evidence";
import { applicabilityOf, type CreativeContext } from "@/lib/signal/applicability";
import {
  ASPECT_TARGETS,
  PLATFORM_LABEL,
  type Criterion,
  type Format,
  type Platform,
} from "./data";
import { ASPECT_TOLERANCE, specFor, specsVerifiedOn, type SpecSource } from "./specs";
import { dimensionsLabel, formatClock, orientationOf, ratioLabel } from "./format";
import { displayName } from "./labels";
import { withoutUnsupportedSpeakerNote } from "@/lib/signal/audio-evidence";

export const METHODOLOGY_VERSION = "2.5.0";
// 2.5.0 offers Meta as three placements, Feed, Stories and Reels, each covering Facebook and Instagram, instead of six per-app ones.
// Where the two apps state different limits the stricter applies (specs.ts), so a creative can be scored differently from a 2.4.0
// analysis of the same file (for example a 9:16 video for Feed, which Facebook Feed does not accept). Analyses made under 2.4.0 and
// earlier keep their placements and scores. Documented in docs/signal-methodology-2.5.md.
export const COMBINED_META_SINCE = "2.5.0";
// 2.4.0 checks Meta's side margins: on Facebook and Instagram Stories and Reels key content must also stay about 6% clear of the
// left and right edges (data.ts SAFE_ZONE_SIDES), measured from the same frames as the top and bottom. Nothing else changes; an
// analysis made under 2.3.0 keeps its score and its top-and-bottom safe-zone result. Documented in docs/signal-methodology-2.4.md.
export const SIDE_MARGINS_SINCE = "2.4.0";
// 2.3.0 assesses only the placements a person chose (placements.ts), adds Facebook and Instagram Feed, Stories and Reels and YouTube
// In-Feed as placements of their own, reads each placement's requirements from the official pages as re-read on 2026-12-13
// (specs.ts; earlier analyses keep the requirements they were assessed against), measures the safe zone in the placement's own frame
// where the platform states how it shows a creative of another shape, and makes the overall readiness the average of the chosen
// placements' readiness (one placement: that placement's readiness, as before). Documented in docs/signal-methodology-2.3.md.
export const PLACEMENTS_SINCE = "2.3.0";
// 2.2.0 reads the creative's context (what it is and how it is made) before deciding which techniques are expected: optional
// techniques and alternative ways of capturing attention carry no penalty, silent creative is not asked for opening audio, and a
// deliberate style (animation, a measured edit) is not scored as a lack of the expected one. Analyses made under 2.1.0 and
// earlier keep being read exactly as before. Documented in docs/signal-methodology-2.2.md.
export const CONTEXTUAL_SINCE = "2.2.0";
// The version before criterion applicability, weighting groups and evidence-aware hook checks. Analyses made under it
// (and under 1.0.0) keep being read under its rules: nothing stored is reinterpreted.
export const PREVIOUS_METHODOLOGY_VERSION = "2.0.0";

// True when `version` is `min` or later. A missing version means the current one.
export function versionAtLeast(version: string | null | undefined, min: string): boolean {
  const parse = (v: string) => v.split(".").map((n) => parseInt(n, 10) || 0);
  const a = parse(version ?? METHODOLOGY_VERSION);
  const b = parse(min);
  for (let i = 0; i < 3; i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0);
  return true;
}
// Assets analysed before objectives and the technical/strategic split existed.
export const LEGACY_METHODOLOGY_VERSION = "1.0.0";

// Share of the readiness score that comes from strategic best practice.
export const STRATEGIC_WEIGHT = 0.75;
export const TECHNICAL_WEIGHT = 0.25;

// ---------------------------------------------------------------------
// Objectives
// ---------------------------------------------------------------------

export type Objective = "general" | "awareness" | "engagement" | "traffic" | "leads" | "sales" | "retargeting";

export const OBJECTIVES: { id: Objective; label: string; blurb: string }[] = [
  { id: "general", label: "General best practices", blurb: "No specific goal. Every area counts equally." },
  { id: "awareness", label: "Awareness", blurb: "Stop the scroll and be remembered. Hook, pacing and craft count for more." },
  { id: "engagement", label: "Engagement", blurb: "Earn watch time, likes and shares. Hook, pacing and a native feel count for more." },
  { id: "traffic", label: "Traffic", blurb: "Get the click. A clear message and a clear ask count for more." },
  { id: "leads", label: "Lead generation", blurb: "Earn enough trust to hand over details. Message clarity counts for more." },
  { id: "sales", label: "Sales and conversions", blurb: "Show the product and the offer. Product and message count for more." },
  { id: "retargeting", label: "Retargeting", blurb: "The viewer already knows you. Product and the ask count for more; the hook matters less." },
];

export function isObjective(value: unknown): value is Objective {
  return typeof value === "string" && OBJECTIVES.some((o) => o.id === value);
}

export function objectiveLabel(o: Objective | null | undefined): string {
  return OBJECTIVES.find((x) => x.id === (o ?? "general"))?.label ?? "General best practices";
}

// ---------------------------------------------------------------------
// Categories and how much each counts, per objective
// ---------------------------------------------------------------------

export type Category = "Hook" | "Message" | "Product" | "Pacing" | "Sound-off" | "Craft" | "Platform fit";
export const CATEGORIES: Category[] = ["Hook", "Message", "Product", "Pacing", "Sound-off", "Craft", "Platform fit"];

// 1 is the baseline. Technical checks are never re-weighted by objective: a
// file either meets the platform's spec or it doesn't.
export const OBJECTIVE_WEIGHTS: Record<Objective, Record<Category, number>> = {
  general: { Hook: 1, Message: 1, Product: 1, Pacing: 1, "Sound-off": 1, Craft: 1, "Platform fit": 1 },
  awareness: { Hook: 1.5, Message: 1, Product: 0.75, Pacing: 1.25, "Sound-off": 1, Craft: 1.25, "Platform fit": 1 },
  engagement: { Hook: 1.5, Message: 0.75, Product: 0.5, Pacing: 1.5, "Sound-off": 1, Craft: 1.5, "Platform fit": 1 },
  traffic: { Hook: 1.25, Message: 1.5, Product: 1, Pacing: 1, "Sound-off": 1, Craft: 0.75, "Platform fit": 1 },
  leads: { Hook: 1, Message: 1.75, Product: 1, Pacing: 0.75, "Sound-off": 1, Craft: 1, "Platform fit": 1 },
  sales: { Hook: 1.25, Message: 1.5, Product: 1.75, Pacing: 1, "Sound-off": 1, Craft: 0.75, "Platform fit": 1 },
  retargeting: { Hook: 0.75, Message: 1.5, Product: 1.5, Pacing: 0.75, "Sound-off": 1, Craft: 0.75, "Platform fit": 1 },
};

// ---------------------------------------------------------------------
// Result types
// ---------------------------------------------------------------------

export type TechnicalStatus = "pass" | "fail" | "na" | "unverified";
export type StrategicStatus = "strong" | "opportunity" | "weak" | "na" | "unverified";

// Where a result's number or judgement came from:
//   measured   read from the file by code (dimensions, duration, audio, cuts)
//   sampled    the AI looked at the sampled frames and counted or timed something
//   ai         the AI's judgement of the creative
//   guideline  measured against a Signal guideline that is advice, not a platform rule
export type Provenance = "measured" | "sampled" | "ai" | "guideline";

export type TechnicalResult = {
  kind: "technical";
  name: string;
  status: TechnicalStatus;
  evidence: string;
  source: "measured";
  // The official page the requirement came from, when there is one.
  references: SpecSource[];
  verifiedOn: string | null;
};

export type StrategicResult = {
  kind: "strategic";
  name: string;
  status: StrategicStatus;
  category: Category;
  evidence: string;
  source: Provenance;
  tier: 1 | 2;
  weight: number;
  // The weighting group it shares a bounded weight with, from 2.1.0.
  group?: WeightGroup;
  // Set when the check is set aside because it is one technique among several for the same outcome (from 2.2.0). Scored like
  // "not applicable" (no weight, no required change) but named for what it is.
  applicability?: "optional";
};

export type Assessment = {
  platform: Platform;
  objective: Objective;
  methodologyVersion: string;
  technical: TechnicalResult[];
  strategic: StrategicResult[];
  // 0-100. Weighted strategic score, and the technical pass rate (null when
  // nothing could be verified), blended into the readiness score.
  strategicScore: number;
  technicalPassRate: number | null;
  readiness: number;
  // Set when `readiness` is a stored score that differs from what today's reading of the same stored evidence gives. The stored score is
  // what is shown (scores are never silently recalculated); this is kept so the difference can be explained.
  derivedReadiness?: number;
  // How much of the picture the score rests on. The score says how the assessed checks went; this says how
  // many were assessed. Never folded into the score itself.
  evidence: EvidenceCompleteness;
};

// The score is only meaningful when enough was actually assessed. Below this many assessed strategic checks, the
// number is shown with a plain statement that it rests on too little evidence, not as a precise result.
export const MIN_ASSESSED_STRATEGIC = 4;

export type EvidenceCompleteness = {
  assessed: number;
  unverified: number;
  notApplicable: number;
  // Assessed share of the checks that apply (assessed + unable to verify). Null when none apply.
  completeness: number | null;
  insufficient: boolean;
  // From 2.1.0: the score is shown as provisional when it rests on too little. `reasons` says why, in words.
  provisional: boolean;
  reasons: string[];
};

// A score is provisional when fewer than this share of the standard checks were assessed, or when this share or fewer of
// the standard checks apply at all (so a few remaining checks cannot make a creative look better than it is).
export const MIN_COVERAGE = 0.6;
export const MIN_APPLICABLE_SHARE = 0.7;

// The checks a standard analysis of each format contains, by name.
const STANDARD_CHECKS: Record<Format, string[]> = {
  video: [
    "On-screen text coverage", "Product first appearance", "Product visible duration", "Native feel vs polished ad", "Text legibility & hold time", "Sound-off redundancy",
    "Message clarity in hook window", "Hook window motion detected", "Hook window face detected", "Hook window text on screen", "Hook window audio onset",
    "Cut frequency vs platform pacing", "Duration", "Safe-zone overlap across full runtime", "Aspect ratio fit", "Resolution quality",
  ],
  static: ["On-screen text legibility", "Product framing & legibility", "Scroll-stopping composition", "Message clarity at a glance", "Safe-zone overlap", "Aspect ratio fit", "Resolution quality"],
};

export function evidenceOf(strategic: StrategicResult[], format: Format = "video", modern = false, standardChecks?: string[]): EvidenceCompleteness {
  const assessed = strategic.filter((r) => STRATEGIC_POINTS[r.status] !== null).length;
  const unverified = strategic.filter((r) => r.status === "unverified").length;
  const notApplicable = strategic.filter((r) => r.status === "na").length;
  const applicable = assessed + unverified;
  const insufficient = assessed < MIN_ASSESSED_STRATEGIC;
  const reasons: string[] = [];
  if (modern) {
    const standard = (standardChecks ?? STANDARD_CHECKS[format]).length;
    if (insufficient) reasons.push(`only ${assessed} of ${standard} standard checks could be assessed`);
    else if (assessed / (standard - notApplicable) < MIN_COVERAGE) reasons.push(`only ${assessed} of the ${standard - notApplicable} checks that apply could be assessed (${unverified} could not be verified)`);
    if ((standard - notApplicable) / standard < MIN_APPLICABLE_SHARE) reasons.push(`${notApplicable} of ${standard} standard checks do not apply to this creative, so the score rests on few`);
  } else if (insufficient) reasons.push(`only ${assessed} strategic check${assessed === 1 ? " was" : "s were"} assessed`);
  return { assessed, unverified, notApplicable, completeness: applicable === 0 ? null : Math.round((assessed / applicable) * 100) / 100, insufficient, provisional: reasons.length > 0, reasons };
}

// ---------------------------------------------------------------------
// Technical requirements
// ---------------------------------------------------------------------

// `unverified`: checks the analysis could not settle from its evidence (for example an opening element seen in sampled frames that straddle the hook window's edge). Each is shown as unable to verify and carries no weight.
export type UnverifiedCheck = { name: string; evidence: string };
type Measured = { width?: number | null; height?: number | null; durationSeconds?: number | null; audio?: AudioStatus | null; audioReason?: string | null; audioPeakDb?: number | null; unverified?: UnverifiedCheck[] | null };

function techResult(name: string, status: TechnicalStatus, evidence: string, platform: Platform, version?: string | null): TechnicalResult {
  const spec = specFor(platform, version);
  return {
    kind: "technical",
    name,
    status,
    evidence,
    source: "measured",
    references: status === "unverified" || status === "na" ? [] : spec.sources,
    verifiedOn: status === "unverified" || status === "na" ? null : specsVerifiedOn(platform, version),
  };
}

// `version`: the methodology the analysis was made under. An analysis is always read against the requirements it was assessed
// against (specs.ts keeps the earlier values), so a platform revising its page never changes an old result.
export function assessTechnical(platform: Platform, format: Format, m: Measured, version?: string | null): TechnicalResult[] {
  const label = PLATFORM_LABEL[platform];
  const full = specFor(platform, version);
  // A spec read from a video page says nothing about still images.
  const covered = full.formats.includes(format);
  const spec = covered
    ? full
    : { ...full, acceptedAspect: null, acceptedAspectStatic: undefined, minWidth: undefined, minResolution: null, minWidthByLength: undefined, duration: null, minResolutionStatic: undefined, note: `${label}'s official ${format === "static" ? "image" : "video"} requirements could not be confirmed.` };
  const out: TechnicalResult[] = [];
  const w = m.width ?? 0;
  const h = m.height ?? 0;
  const haveSize = w > 0 && h > 0;
  const unverified = (what: string) =>
    `${what} could not be checked: ${spec.note ?? `${label} has no officially confirmed requirement`}`;

  // Aspect ratio
  if (!haveSize) {
    out.push(techResult("Aspect ratio", "unverified", "Dimensions were not recorded for this asset.", platform, version));
  } else if (format === "static" && spec.acceptedAspectStatic !== undefined ? spec.acceptedAspectStatic : spec.acceptedAspect) {
    const ratio = w / h;
    const acc = (format === "static" && spec.acceptedAspectStatic !== undefined ? spec.acceptedAspectStatic : spec.acceptedAspect)!;
    const ok =
      "ratios" in acc
        ? acc.ratios.some((r) => Math.abs(ratio - r.ratio) / r.ratio <= ASPECT_TOLERANCE)
        : ratio >= acc.between[0] * (1 - ASPECT_TOLERANCE) && ratio <= acc.between[1] * (1 + ASPECT_TOLERANCE);
    const accepted = "ratios" in acc ? acc.ratios.map((r) => r.label).join(", ") : acc.label;
    out.push(techResult("Aspect ratio", ok ? "pass" : "fail", `${dimensionsLabel(w, h)}. ${label} accepts ${accepted}.`, platform, version));
  } else if (spec.consensusAspect && versionAtLeast(version ?? METHODOLOGY_VERSION, "2.5.0") && spec.consensusAspect.some((r) => Math.abs(w / h - r.ratio) / r.ratio <= ASPECT_TOLERANCE)) {
    // The pages disagree about which other ratios are accepted, but every one of them accepts this one.
    const agreed = spec.consensusAspect.map((r) => r.label).join(", ");
    out.push(techResult("Aspect ratio", "pass", `${dimensionsLabel(w, h)}. Every official ${label} page Signal has read accepts ${agreed}; they differ only on which other ratios are accepted.`, platform, version));
  } else {
    out.push(techResult("Aspect ratio", "unverified", `${dimensionsLabel(w, h)}. ${unverified("The accepted ratios")}`, platform, version));
  }

  // Minimum resolution
  if (!haveSize) {
    out.push(techResult("Minimum resolution", "unverified", "Dimensions were not recorded for this asset.", platform, version));
  } else if (spec.minWidthByLength && format !== "static") {
    const rule = spec.minWidthByLength;
    const d = m.durationSeconds;
    if (d == null || d <= 0) {
      out.push(techResult("Minimum resolution", "unverified", `${w}×${h}. The minimum width depends on the video's length, which was not recorded for this asset.`, platform, version));
    } else {
      const min = d < rule.underSeconds ? rule.shortMin : rule.longMin;
      const when = d < rule.underSeconds ? `ads under ${rule.underSeconds} seconds` : `ads of ${rule.underSeconds} seconds or longer`;
      out.push(techResult("Minimum resolution", w >= min ? "pass" : "fail", `${w}×${h}. ${label} needs a width of at least ${min}px for ${when}.`, platform, version));
    }
  } else if (format === "static" && spec.minResolutionStatic && !spec.minResolution) {
    const min = spec.minResolutionStatic;
    out.push(techResult("Minimum resolution", w >= min[0] && h >= min[1] ? "pass" : "fail", `${w}×${h}. ${label} needs at least ${min[0]}×${min[1]}.`, platform, version));
  } else if (spec.minWidth?.[format] != null) {
    const min = spec.minWidth[format]!;
    out.push(techResult("Minimum resolution", w >= min ? "pass" : "fail", `${w}×${h}. ${label} needs a width of at least ${min}px${format === "static" ? " for an image" : ""}.`, platform, version));
  } else if (spec.minResolution) {
    const mr = spec.minResolution;
    const min = (format === "static" ? spec.minResolutionStatic : undefined) ?? mr.any ?? mr[orientationOf(w, h)];
    if (min) {
      const ok = w >= min[0] && h >= min[1];
      out.push(techResult("Minimum resolution", ok ? "pass" : "fail", `${w}×${h}. ${label} needs at least ${min[0]}×${min[1]}.`, platform, version));
    } else {
      out.push(techResult("Minimum resolution", "unverified", `${w}×${h}. ${unverified("The minimum for this orientation")}`, platform, version));
    }
  } else {
    out.push(techResult("Minimum resolution", "unverified", `${w}×${h}. ${unverified("The minimum resolution")}`, platform, version));
  }

  // Duration limits (video only)
  if (format === "static") {
    out.push(techResult("Video length limits", "na", "Not applicable to a static image.", platform, version));
  } else if (m.durationSeconds == null || m.durationSeconds <= 0) {
    out.push(techResult("Video length limits", "unverified", "Duration was not recorded for this asset.", platform, version));
  } else if (spec.duration && (spec.duration.minSeconds != null || spec.duration.maxSeconds != null)) {
    const d = m.durationSeconds;
    const { minSeconds, maxSeconds } = spec.duration;
    const tooShort = minSeconds != null && d < minSeconds;
    const tooLong = maxSeconds != null && d > maxSeconds;
    const range =
      minSeconds != null && maxSeconds != null
        ? `${formatClock(minSeconds)} to ${formatClock(maxSeconds)}`
        : maxSeconds != null
          ? `up to ${formatClock(maxSeconds)}`
          : `at least ${formatClock(minSeconds ?? 0)}`;
    out.push(techResult("Video length limits", tooShort || tooLong ? "fail" : "pass", `${formatClock(d)}. ${label} accepts ${range}.`, platform, version));
  } else {
    out.push(techResult("Video length limits", "unverified", `${formatClock(m.durationSeconds)}. ${unverified("The length limits")}`, platform, version));
  }

  return out;
}

// ---------------------------------------------------------------------
// Strategic best practices
// ---------------------------------------------------------------------

// `group`: criteria that largely measure the same visible thing share a bounded weight (see WEIGHT_GROUPS).
// `capSince`: from that methodology version the criterion can only reach Opportunity, never Weak.
// `legacySource`: how analyses made before 2.1.0 obtained it.
type CatalogEntry = { category: Category; source: Provenance; tier: 1 | 2; capAtOpportunity?: boolean; capSince?: string; group?: WeightGroup; legacySource?: Provenance; groupSince?: { group: WeightGroup; since: string } };

// Every criterion Signal produces, with what it measures and where the answer
// comes from. Names are stable identifiers: stored analyses refer to them.
// Criteria that measure closely related things share one bounded weight so a single creative decision (no captions) is not
// penalised several times over. Each stays a separate diagnostic finding with its own status. The shared weight follows
// from how much independent information n related checks carry when each pair is correlated by `ρ`:
//   effective checks = n / (1 + (n - 1) ρ), so each member's weight is multiplied by 1 / (1 + (n - 1) ρ),
// where n is the number of members actually assessed. ρ = 0.6 is a stated assumption (the members largely track one
// property: is the content readable without sound), set between the plausible 0.4 and 0.8 and shown with its
// sensitivity in docs/signal-methodology.md. It should be re-estimated from human-rated data.
export type WeightGroup = "communication" | "attention";
export const GROUP_CORRELATION = 0.6;
export function groupScale(assessedMembers: number, rho: number = GROUP_CORRELATION): number {
  return assessedMembers <= 1 ? 1 : 1 / (1 + (assessedMembers - 1) * rho);
}

const CATALOG: Record<string, CatalogEntry> = {
  // Judged from the sampled frames by the AI
  "On-screen text coverage": { category: "Sound-off", source: "sampled", tier: 1, group: "communication" },
  "Product first appearance": { category: "Product", source: "sampled", tier: 2 },
  "Product visible duration": { category: "Product", source: "sampled", tier: 2 },
  "Native feel vs polished ad": { category: "Craft", source: "ai", tier: 2 },
  "Text legibility & hold time": { category: "Craft", source: "sampled", tier: 2, group: "communication" },
  "Sound-off redundancy": { category: "Sound-off", source: "ai", tier: 2, group: "communication" },
  "Message clarity in hook window": { category: "Message", source: "sampled", tier: 2 },
  // Hook elements: timestamps read from sampled frames, so the precision is
  // the sampling interval, not the frame.
  // From 2.1.0 movement is measured between consecutive frames, and none of the three can be Weak: a face, movement or text
  // in the first seconds is a good habit, not a requirement, and its absence is a prompt to look, not a verdict.
  "Hook window motion detected": { category: "Hook", source: "measured", legacySource: "sampled", tier: 1, capSince: "2.1.0", groupSince: { group: "attention", since: "2.2.0" } },
  "Hook window face detected": { category: "Hook", source: "sampled", tier: 1, capSince: "2.1.0", groupSince: { group: "attention", since: "2.2.0" } },
  "Hook window text on screen": { category: "Hook", source: "sampled", tier: 1, capSince: "2.1.0", group: "communication" },
  // Read from the audio track by code.
  "Hook window audio onset": { category: "Hook", source: "measured", tier: 1 },
  // Edit pace: counted from the file by scene detection on new analyses, and
  // estimated by the AI on older ones.
  "Cut frequency vs platform pacing": { category: "Pacing", source: "measured", tier: 1 },
  // Compared with Signal guidelines for each placement, not platform rules.
  "Duration": { category: "Platform fit", source: "guideline", tier: 1, capAtOpportunity: true },
  "Safe-zone overlap across full runtime": { category: "Platform fit", source: "guideline", tier: 1 },
  "Safe-zone overlap": { category: "Platform fit", source: "guideline", tier: 1 },
  "Aspect ratio fit": { category: "Platform fit", source: "guideline", tier: 1, capAtOpportunity: true },
  "Resolution quality": { category: "Craft", source: "guideline", tier: 1, capAtOpportunity: true },
  // Carousel (docs/signal-carousel-checks.md): judged across the slides in order, or measured from the slide files. The two measured
  // checks can only reach Opportunity, like the other guideline checks of a measured fact.
  "Opening slide": { category: "Hook", source: "ai", tier: 2 },
  "Sequence flow": { category: "Message", source: "ai", tier: 2 },
  "Closing action": { category: "Message", source: "ai", tier: 2 },
  "Message per slide": { category: "Message", source: "ai", tier: 2 },
  "Visual consistency": { category: "Craft", source: "ai", tier: 2 },
  "Slides share one shape": { category: "Platform fit", source: "guideline", tier: 1, capAtOpportunity: true },
  "Slide count": { category: "Platform fit", source: "guideline", tier: 1, capAtOpportunity: true },
  // Static
  "On-screen text legibility": { category: "Craft", source: "sampled", tier: 1 },
  "Product framing & legibility": { category: "Product", source: "ai", tier: 2 },
  "Scroll-stopping composition": { category: "Hook", source: "ai", tier: 2 },
  "Message clarity at a glance": { category: "Message", source: "ai", tier: 2 },
};

// Names whose stored rows are replaced by the technical section or by a
// strategic criterion computed from the file's own measurements.
// The opening techniques that serve one outcome: stopping the scroll.
const ATTENTION_TECHNIQUES = ["Hook window motion detected", "Hook window face detected", "Hook window text on screen", "Hook window audio onset"];

const SUPERSEDED = new Set(["Aspect ratio", "Resolution"]);

export function catalogEntry(name: string): CatalogEntry | null {
  return CATALOG[name] ?? null;
}

function strategicStatus(verdict: Criterion["verdict"], cap?: boolean): StrategicStatus {
  if (verdict === "pass") return "strong";
  if (verdict === "partial") return "opportunity";
  return cap ? "opportunity" : "weak";
}

// A guideline check of a measured fact. Never "weak": being a little off a
// recommended ratio or resolution is something to improve, not a verdict.
function fitFromMeasurement(platform: Platform, format: Format, m: Measured): StrategicResult[] {
  const out: StrategicResult[] = [];
  const w = m.width ?? 0;
  const h = m.height ?? 0;
  if (!(w > 0 && h > 0)) return out;
  const ratio = w / h;
  const accepted = ASPECT_TARGETS[platform][format];
  // A placement that does not run this media type has no shape to recommend (the selector and the analyse route keep such a
  // pairing from being assessed at all).
  if (accepted.length === 0) return out;
  const best = accepted[0];
  const match = accepted.find((t) => Math.abs(ratio - t.ratio) < 0.03);
  const wants = accepted.length === 1 ? best.label : `${best.label} (or ${accepted.slice(1).map((t) => t.label).join(", ")})`;
  const cat = CATALOG["Aspect ratio fit"];
  out.push({
    kind: "strategic",
    name: "Aspect ratio fit",
    status: match ? "strong" : "opportunity",
    category: cat.category,
    evidence: `${dimensionsLabel(w, h)}. Signal's guidance for ${PLATFORM_LABEL[platform]} is ${wants}.`,
    source: "guideline",
    tier: 1,
    weight: 1,
  });
  const minSide = Math.min(w, h);
  const rq = CATALOG["Resolution quality"];
  out.push({
    kind: "strategic",
    name: "Resolution quality",
    status: minSide >= 1080 ? "strong" : "opportunity",
    category: rq.category,
    evidence: `${w}×${h}, shorter side ${minSide}px. Signal's guidance is 1080px or more${minSide >= 720 && minSide < 1080 ? "; 720px is usable but soft on large phones" : ""}.`,
    source: "guideline",
    tier: 1,
    weight: 1,
  });
  return out;
}

// The measured-fact guideline checks as stored-shape criteria, so the
// pipeline can persist them next to the AI-judged ones.
export function fitCriteria(platform: Platform, format: Format, m: Measured): Criterion[] {
  return fitFromMeasurement(platform, format, m).map((r) => ({
    name: r.name,
    tier: r.tier,
    evidence: r.evidence,
    verdict: r.status === "strong" ? "pass" : "partial",
  }));
}

export function assessStrategic(
  platform: Platform,
  format: Format,
  objective: Objective,
  stored: Criterion[],
  m: Measured,
  rules: { version?: string | null; context?: CreativeContext | null } = {}
): StrategicResult[] {
  const weights = OBJECTIVE_WEIGHTS[objective];
  const modern = versionAtLeast(rules.version, "2.1.0");
  const context = modern ? rules.context ?? null : null;
  const out: StrategicResult[] = [];
  const seen = new Set<string>();
  for (const c of stored) {
    if (SUPERSEDED.has(c.name)) continue;
    const entry = CATALOG[c.name];
    const category: Category = entry?.category ?? "Craft";
    // Analyses made before Signal recorded how the audio was measured used an
    // earlier method that could misread a pause in the middle of the file as the
    // start of the sound. That error could only make the onset look later than it
    // was, so a result that passed is still sound; one that did not is flagged.
    // The stored result is kept (scores are never rewritten), but it says so, and
    // how to re-measure it.
    const noRecord = c.name === "Hook window audio onset" && format === "video" && (m.audio === undefined || m.audio === null);
    // An earlier method could read the end of a silent tail as the start of the sound. A stored
    // onset that lands at the very end of the file can't be a real start, so it is not presented
    // as an observation: it is shown as unable to verify, with the reason. The stored record
    // itself is untouched (and so is the stored headline score).
    if (noRecord && m.durationSeconds) {
      const clock = c.evidence.match(/^(\d+):([0-5]\d)\b/);
      const at = clock ? Number(clock[1]) * 60 + Number(clock[2]) : null;
      if (at !== null && at >= m.durationSeconds - 1) {
        const cat = CATALOG["Hook window audio onset"];
        out.push({
          kind: "strategic",
          name: c.name,
          status: "unverified",
          category: cat.category,
          evidence: `This analysis recorded the start of the sound as ${clock![0]}, which is the very end of the ${formatClock(m.durationSeconds)} file and not a possible start. It came from an earlier measurement method that could read a silent tail as the start of the sound. Nothing is claimed about the opening audio here. Re-analyse the file to measure it.`,
          source: cat.source,
          tier: cat.tier,
          weight: weights[cat.category],
        });
        seen.add(c.name);
        continue;
      }
    }
    const legacyAudio = noRecord && c.verdict !== "pass";
    // Does this criterion apply to what the creative is? If not, it is set aside with the reason, and if it applies in an
    // equivalent form (a service in place of a product) it is kept and read as that.
    // From 2.2.0 the rules also read the file's own facts (a file with no sound) and the fuller context.
    const contextualRules = versionAtLeast(rules.version, CONTEXTUAL_SINCE);
    const fit = applicabilityOf(c.name, contextualRules ? rules.context ?? null : context, { audio: m.audio }, contextualRules);
    if (!fit.applicable) {
      out.push({ kind: "strategic", name: c.name, status: "na", category, evidence: fit.rationale, source: entry?.source ?? "ai", tier: c.tier, weight: weights[category], ...(fit.optional ? { applicability: "optional" as const } : {}) });
      seen.add(c.name);
      continue;
    }
    const capped = entry?.capAtOpportunity || (entry?.capSince ? versionAtLeast(rules.version, entry.capSince) : false) || ("cap" in fit && !!fit.cap);
    const baseEvidence0 = legacyAudio ? `${c.evidence.replace(/[.\s]+$/, "")}. Measured with an earlier method that could read a pause mid-file as the start of the sound. Re-analyse the file to confirm.` : c.evidence;
    out.push({
      kind: "strategic",
      name: c.name,
      status: strategicStatus(c.verdict, capped),
      category,
      evidence: withoutUnsupportedSpeakerNote(fit.assessedAs ? `Read as ${fit.assessedAs}. ${baseEvidence0}` : baseEvidence0, rules.context),
      source: modern ? (entry?.source ?? "ai") : (entry?.legacySource ?? entry?.source ?? "ai"),
      tier: c.tier,
      weight: weights[category],
      ...(modern && entry?.group ? { group: entry.group } : contextualRules && entry?.groupSince ? { group: entry.groupSince.group } : {}),
    });
    seen.add(c.name);
  }
  for (const f of fitFromMeasurement(platform, format, m)) {
    if (seen.has(f.name)) continue;
    out.push({ ...f, weight: weights[f.category] });
  }
  // The sound could not be placed: say so, rather than leave the check out or fail it.
  // Unverified results carry no weight in the score.
  const unplaced = m.audio === "too_quiet" || m.audio === "failed" || m.audio === "unavailable";
  if (format === "video" && unplaced && !seen.has("Hook window audio onset")) {
    const cat = CATALOG["Hook window audio onset"];
    out.push({
      kind: "strategic",
      name: "Hook window audio onset",
      status: "unverified",
      category: cat.category,
      evidence: unverifiedAudioText(
        m.audio === "too_quiet" ? { status: "too_quiet", peakDb: m.audioPeakDb ?? Number.NaN } : m.audio === "failed" ? { status: "failed" } : { status: "unavailable", reason: m.audioReason ?? "The measurement could not be trusted." }
      ),
      source: cat.source,
      tier: cat.tier,
      weight: weights[cat.category],
    });
  }
  for (const u of m.unverified ?? []) {
    if (seen.has(u.name)) continue;
    const cat = CATALOG[u.name];
    const category: Category = cat?.category ?? "Hook";
    out.push({ kind: "strategic", name: u.name, status: "unverified", category, evidence: u.evidence, source: cat?.source ?? "sampled", tier: cat?.tier ?? 1, weight: weights[category] });
    seen.add(u.name);
  }
  // 2.2.0: one outcome, several techniques. If the opening already captures attention by one valid technique (movement, a
  // face, text, sound), the others are optional techniques for it rather than separate requirements, so a single creative
  // decision is not scored down several times. If none of them captures attention, every one stays scored: classifying a
  // creative never turns the outcome itself off.
  if (versionAtLeast(rules.version, CONTEXTUAL_SINCE)) {
    const members = out.filter((r) => ATTENTION_TECHNIQUES.includes(r.name));
    const winner = members.find((r) => r.status === "strong");
    if (winner) {
      for (const r of members) {
        if (r === winner || r.status === "strong" || r.status === "na" || r.status === "unverified") continue;
        r.status = "na";
        r.applicability = "optional";
        r.evidence = `Attention is already captured by ${displayName(winner.name).toLowerCase()}. ${displayName(r.name)} is one of several valid techniques, so it is not required as well. ${r.evidence}`;
      }
    }
  }
  if (modern) {
    for (const g of ["communication", "attention"] as WeightGroup[]) {
      const assessed = out.filter((r) => r.group === g && STRATEGIC_POINTS[r.status] !== null);
      const scale = groupScale(assessed.length);
      for (const r of assessed) r.weight = Math.round(r.weight * scale * 1000) / 1000;
    }
  }
  return out;
}

// ---------------------------------------------------------------------
// Scores
// ---------------------------------------------------------------------

const STRATEGIC_POINTS: Record<StrategicStatus, number | null> = { strong: 1, opportunity: 0.5, weak: 0, na: null, unverified: null };

export function strategicScoreOf(results: StrategicResult[]): number {
  let total = 0;
  let weight = 0;
  for (const r of results) {
    const p = STRATEGIC_POINTS[r.status];
    if (p === null) continue;
    total += p * r.weight;
    weight += r.weight;
  }
  return weight === 0 ? 0 : Math.round((total / weight) * 100);
}

export function technicalPassRateOf(results: TechnicalResult[]): number | null {
  const evaluated = results.filter((r) => r.status === "pass" || r.status === "fail");
  if (evaluated.length === 0) return null;
  return Math.round((evaluated.filter((r) => r.status === "pass").length / evaluated.length) * 100);
}

export function readinessOf(strategicScore: number, technicalPassRate: number | null): number {
  if (technicalPassRate === null) return strategicScore;
  return Math.round(strategicScore * STRATEGIC_WEIGHT + technicalPassRate * TECHNICAL_WEIGHT);
}

// The overall readiness of a creative across the placements it was assessed for.
//   From 2.3.0 every assessed placement was chosen by a person, so each counts equally: the overall readiness, and its two parts, are
//   the rounded averages of the placements'. A technical part is averaged over the placements where something could be verified, and
//   is null when nothing could be verified anywhere. One placement gives that placement's own numbers, exactly as before.
//   Before 2.3.0 the placements came with the platform card, not from a choice, and the headline was the first placement's score.
//   Those analyses keep that rule (their stored score is never recalculated).
// Equal weighting is a stated assumption (docs/signal-methodology-2.3.md): Signal has no spend or delivery split to weight by.
export type OverallReadiness = { readiness: number; strategicScore: number; technicalScore: number | null; basis: "average" | "primary"; placements: number };
export function overallReadinessOf(parts: { readiness: number; strategicScore: number; technicalScore: number | null }[], version?: string | null): OverallReadiness {
  if (parts.length === 0) return { readiness: 0, strategicScore: 0, technicalScore: null, basis: "primary", placements: 0 };
  if (parts.length === 1 || !versionAtLeast(version, PLACEMENTS_SINCE)) {
    const p = parts[0];
    return { readiness: p.readiness, strategicScore: p.strategicScore, technicalScore: p.technicalScore, basis: "primary", placements: parts.length };
  }
  const mean = (xs: number[]) => Math.round(xs.reduce((a, b) => a + b, 0) / xs.length);
  const tech = parts.map((p) => p.technicalScore).filter((t): t is number => typeof t === "number" && Number.isFinite(t));
  return { readiness: mean(parts.map((p) => p.readiness)), strategicScore: mean(parts.map((p) => p.strategicScore)), technicalScore: tech.length ? mean(tech) : null, basis: "average", placements: parts.length };
}

export function assess(input: {
  platform: Platform;
  format: Format;
  objective?: Objective | null;
  criteria: Criterion[];
  width?: number | null;
  height?: number | null;
  durationSeconds?: number | null;
  // How the sound was measured, when the analysis recorded it.
  audio?: AudioStatus | null;
  audioReason?: string | null;
  audioPeakDb?: number | null;
  unverified?: UnverifiedCheck[] | null;
  // The scoring method the analysis was made under. Missing means the current one; earlier versions keep their rules.
  methodologyVersion?: string | null;
  // What the creative was read as, when the analysis recorded it (2.1.0 onward).
  context?: CreativeContext | null;
}): Assessment {
  const objective = input.objective ?? "general";
  const measured: Measured = { width: input.width, height: input.height, durationSeconds: input.durationSeconds, audio: input.audio, audioReason: input.audioReason, audioPeakDb: input.audioPeakDb, unverified: input.unverified };
  const version = input.methodologyVersion ?? METHODOLOGY_VERSION;
  const technical = assessTechnical(input.platform, input.format, measured, version);
  const strategic = assessStrategic(input.platform, input.format, objective, input.criteria, measured, { version, context: input.context ?? null });
  const strategicScore = strategicScoreOf(strategic);
  const technicalPassRate = technicalPassRateOf(technical);
  return {
    platform: input.platform,
    objective,
    methodologyVersion: version,
    technical,
    strategic,
    strategicScore,
    technicalPassRate,
    readiness: readinessOf(strategicScore, technicalPassRate),
    evidence: evidenceOf(strategic, input.format, versionAtLeast(version, "2.1.0")),
  };
}

// Make every displayed readiness the stored one. `storedFor` gives the score saved with the analysis for a placement. Where today's reading of
// the same stored evidence differs, the stored number is shown and the other kept in `derivedReadiness`.
export function applyStoredScores(assessments: Assessment[], storedFor: (platform: Assessment["platform"]) => number | null | undefined): void {
  for (const a of assessments) {
    const stored = storedFor(a.platform);
    if (typeof stored === "number" && Number.isFinite(stored) && Math.round(stored) !== a.readiness) {
      a.derivedReadiness = a.readiness;
      a.readiness = Math.round(stored);
    }
  }
}

// ---------------------------------------------------------------------
// Labels
// ---------------------------------------------------------------------

export const TECHNICAL_LABEL: Record<TechnicalStatus, string> = { pass: "Pass", fail: "Fail", na: "Not applicable", unverified: "Unable to verify" };
export const STRATEGIC_LABEL: Record<StrategicStatus, string> = { strong: "Strong", opportunity: "Opportunity", weak: "Weak", na: "Not applicable", unverified: "Unable to verify" };
export const PROVENANCE_LABEL: Record<Provenance, string> = {
  measured: "Measured from the file",
  sampled: "Read from sampled frames",
  ai: "AI judgement",
  guideline: "Best-practice guideline",
};

// ---------------------------------------------------------------------
// Executive summary
// ---------------------------------------------------------------------

export type ExecSummary = {
  readiness: number;
  tier: "Ready for review" | "Minor improvements recommended" | "Revision recommended" | "Significant revision recommended";
  // One or two sentences. Written by the model on new analyses; derived
  // from the results otherwise.
  assessment: string;
  strengths: { name: string; detail: string }[];
  priorities: { name: string; detail: string }[];
  // The one change expected to help most.
  highestImpact: string;
  criticalIssues: number;
  opportunities: number;
  unverified: number;
  objective: Objective;
  methodologyVersion: string;
  // True when too little was assessed for the score to be relied on (see EvidenceCompleteness).
  provisional: boolean;
  evidenceNote: string | null;
};

export function readinessTier(score: number): ExecSummary["tier"] {
  return score >= 85 ? "Ready for review" : score >= 70 ? "Minor improvements recommended" : score >= 50 ? "Revision recommended" : "Significant revision recommended";
}

// The first finished sentence, bounded by whole words (never a character cut: lib/signal/editorial.ts).
function firstSentence(text: string): string {
  const t = repairedText(text);
  const m = t.match(/^(.+?[.!?])(\s|$)/);
  return boundText(m ? m[1] : t, 180);
}

export function buildExecSummary(args: {
  assessment: Assessment;
  // The stored headline score, when it differs from a fresh computation (an
  // asset analysed under an earlier methodology keeps the number it was given).
  score?: number;
  topFixTitle?: string | null;
  aiAssessment?: string | null;
}): ExecSummary {
  const { assessment: a } = args;
  const readiness = args.score ?? a.readiness;

  const strong = a.strategic.filter((r) => r.status === "strong").sort((x, y) => y.weight - x.weight || x.tier - y.tier);
  const gaps = a.strategic
    .filter((r) => r.status === "weak" || r.status === "opportunity")
    // Weak before opportunity, then by how much the objective cares.
    .sort((x, y) => (x.status === y.status ? y.weight - x.weight : x.status === "weak" ? -1 : 1));
  const techFails = a.technical.filter((r) => r.status === "fail");

  const priorities = [
    ...techFails.map((r) => ({ name: displayName(r.name), detail: r.evidence })),
    ...gaps.map((r) => ({ name: displayName(r.name), detail: firstSentence(r.evidence) })),
  ].slice(0, 3);
  const strengths = strong.slice(0, 3).map((r) => ({ name: displayName(r.name), detail: firstSentence(r.evidence) }));

  // "Critical" is reserved for a confirmed technical problem. A weak strategic
  // area is a priority change, not a launch blocker.
  const criticalIssues = techFails.length;
  const opportunities = a.strategic.filter((r) => r.status === "opportunity").length;
  const unverified =
    a.technical.filter((r) => r.status === "unverified").length + a.strategic.filter((r) => r.status === "unverified").length;

  const tier = readinessTier(readiness);
  const fallback =
    criticalIssues === 0 && opportunities === 0
      ? "Every check this creative was assessed against is met."
      : `${tier}. ${criticalIssues > 0 ? `${criticalIssues} confirmed technical issue${criticalIssues === 1 ? "" : "s"} to resolve` : "No confirmed technical issues"}${
          gaps.length > 0 ? `, and ${gaps.length} assessment finding${gaps.length === 1 ? "" : "s"} to address` : ""
        }${priorities[0] ? `, starting with ${priorities[0].name.toLowerCase()}` : ""}.`;

  return {
    readiness,
    tier,
    // Always finished: a stored summary that ends mid-sentence keeps its finished sentences, or falls back to the findings.
    assessment: finishedOr((args.aiAssessment ?? "").trim(), fallback),
    provisional: a.evidence.provisional,
    evidenceNote: a.evidence.provisional
      ? `${a.evidence.reasons.map((r, i) => (i === 0 ? r.charAt(0).toUpperCase() + r.slice(1) : r)).join("; ")}. The score is provisional and rests on too little evidence to be relied on.`
      : null,
    strengths,
    priorities,
    highestImpact: (args.topFixTitle ?? "").trim() || priorities[0]?.name || "No changes needed",
    criticalIssues,
    opportunities,
    unverified,
    objective: a.objective,
    methodologyVersion: a.methodologyVersion,
  };
}

// ---------------------------------------------------------------------
// One authoritative answer per criterion
// ---------------------------------------------------------------------

// A narrated finding names a criterion. If the authoritative result for that
// criterion is Strong, the finding must not be shown as a failure: the
// dashboard, the summary and the PDF would otherwise disagree. The
// observation is kept, but no longer flagged as a failure.
export function reconcileFailure(criterionName: string, flaggedAsFailure: boolean, assessment: Assessment): boolean {
  if (!flaggedAsFailure) return false;
  const s = assessment.strategic.find((r) => r.name === criterionName);
  if (s) return s.status === "weak" || s.status === "opportunity";
  const t = assessment.technical.find((r) => r.name === criterionName);
  if (t) return t.status === "fail";
  return true;
}

// ---------------------------------------------------------------------
// Peer comparison
// ---------------------------------------------------------------------

// A median of one number is that number. A comparison needs at least this many
// other assets of the same format before it means anything.
export const MIN_PEERS_FOR_COMPARISON = 3;

export function hasEnoughPeers(peerCount: number): boolean {
  return peerCount >= MIN_PEERS_FOR_COMPARISON;
}

// What the readiness score would be if the named criteria were fixed. An
// estimate from the same scoring, never a promise and never a prediction of
// results. Counts only criteria that exist and aren't already fine.
export function estimateReadiness(a: Assessment, fixed: string[]): { estimate: number; delta: number; flipped: string[] } | null {
  const wanted = new Set(fixed.map((n) => n.trim().toLowerCase()));
  const flipped: string[] = [];
  const strategic = a.strategic.map((r) => {
    if ((r.status === "weak" || r.status === "opportunity") && wanted.has(r.name.toLowerCase())) {
      flipped.push(r.name);
      return { ...r, status: "strong" as const };
    }
    return r;
  });
  const technical = a.technical.map((r) => {
    if (r.status === "fail" && wanted.has(r.name.toLowerCase())) {
      flipped.push(r.name);
      return { ...r, status: "pass" as const };
    }
    return r;
  });
  if (flipped.length === 0) return null;
  const estimate = readinessOf(strategicScoreOf(strategic), technicalPassRateOf(technical));
  return { estimate, delta: Math.max(0, estimate - a.readiness), flipped };
}

export { ratioLabel };
