import { ASPECT_TARGETS, PLATFORM_LABEL, type Criterion, type Platform } from "@/app/signal/data";
import {
  METHODOLOGY_VERSION,
  assessStrategic,
  assessTechnical,
  evidenceOf,
  readinessOf,
  strategicScoreOf,
  technicalPassRateOf,
  versionAtLeast,
  type Assessment,
  type Objective,
  type TechnicalResult,
} from "@/app/signal/methodology";
import { dimensionsLabel, ratioLabel } from "@/app/signal/format";
import type { CreativeContext } from "./applicability";
import { MAX_SLIDES, MIN_SLIDES } from "./carousel";

// Scoring a carousel (docs/signal-carousel-checks.md). Pure: it takes what was judged and measured and returns the same Assessment shape
// as any other creative, so the score, the evidence and the weighting follow the methodology the rest of Signal uses.

type Verdict = Criterion["verdict"];
export type SlideSize = { width: number; height: number };

// The checks a standard carousel analysis contains, by name.
export const CAROUSEL_STANDARD_CHECKS = [
  "Opening slide", "Sequence flow", "Closing action", "Message per slide", "Visual consistency", "On-screen text legibility", "Product framing & legibility",
  "Safe-zone overlap", "Slides share one shape", "Slide count", "Aspect ratio fit", "Resolution quality",
];

// One check judged slide by slide becomes one verdict for the carousel, by a fixed rule (never the model's overall impression):
//   Strong when every assessed slide is Strong.
//   Weak when the opening or the closing slide is Weak, or half or more of the assessed slides are Weak.
//   Opportunity otherwise.
// A slide that could not be assessed (null) is left out, and when none could be the check is not assessed (null).
export function combineSlideVerdicts(verdicts: (Verdict | null)[]): Verdict | null {
  const assessed = verdicts.filter((v): v is Verdict => v !== null);
  if (assessed.length === 0) return null;
  if (assessed.every((v) => v === "pass")) return "pass";
  const weak = assessed.filter((v) => v === "fail").length;
  const edgeWeak = verdicts[0] === "fail" || verdicts[verdicts.length - 1] === "fail";
  return edgeWeak || weak * 2 >= assessed.length ? "fail" : "partial";
}

const SHAPE_TOLERANCE = 0.03;
const sameShape = (a: SlideSize, b: SlideSize) => Math.abs(a.width / a.height - b.width / b.height) < SHAPE_TOLERANCE;
const label = (n: number) => `slide ${n}`;

// The facts about the slide files, as checks. Each can only reach Opportunity: they are guidelines, not platform requirements.
export function carouselMeasuredCriteria(platform: Platform, slides: SlideSize[]): Criterion[] {
  const out: Criterion[] = [];
  const n = slides.length;
  out.push({
    name: "Slide count",
    tier: 1,
    verdict: n >= MIN_SLIDES && n <= MAX_SLIDES ? "pass" : "partial",
    evidence: `${n} slide${n === 1 ? "" : "s"}. Signal's guidance for a carousel is ${MIN_SLIDES} to ${MAX_SLIDES}.`,
  });
  if (n === 0) return out;

  const shapes = [...new Set(slides.map((s) => ratioLabel(s.width, s.height)))];
  const shared = slides.every((s) => sameShape(s, slides[0]));
  out.push({
    name: "Slides share one shape",
    tier: 1,
    verdict: shared ? "pass" : "partial",
    evidence: shared ? `Every slide is ${ratioLabel(slides[0].width, slides[0].height)} (${dimensionsLabel(slides[0].width, slides[0].height)}).` : `The slides are different shapes (${shapes.join(", ")}). A carousel's cards sit side by side, so they should share one.`,
  });

  // The shape against the placement's recommended shapes: every slide has to match one.
  const targets = ASPECT_TARGETS[platform].static;
  const off = slides.map((s, i) => ({ i, s })).filter(({ s }) => !targets.some((t) => Math.abs(s.width / s.height - t.ratio) < SHAPE_TOLERANCE));
  const wants = targets.length === 1 ? targets[0].label : `${targets[0].label} (or ${targets.slice(1).map((t) => t.label).join(", ")})`;
  out.push({
    name: "Aspect ratio fit",
    tier: 1,
    verdict: off.length === 0 ? "pass" : "partial",
    evidence: off.length === 0 ? `Every slide matches Signal's guidance for ${PLATFORM_LABEL[platform]} (${wants}).` : `${off.map(({ i, s }) => `${label(i + 1)} is ${ratioLabel(s.width, s.height)}`).join(", ")}. Signal's guidance for ${PLATFORM_LABEL[platform]} is ${wants}.`,
  });

  // Resolution: the smallest slide decides.
  const small = slides.map((s, i) => ({ i, side: Math.min(s.width, s.height) })).reduce((a, b) => (b.side < a.side ? b : a));
  out.push({
    name: "Resolution quality",
    tier: 1,
    verdict: small.side >= 1080 ? "pass" : "partial",
    evidence: `The smallest slide is ${label(small.i + 1)}, shorter side ${small.side}px. Signal's guidance is 1080px or more${small.side >= 720 && small.side < 1080 ? "; 720px is usable but soft on large phones" : ""}.`,
  });
  return out;
}

// The technical requirements, checked for every slide: the worst result for each requirement decides, and says which slide it was.
const SEVERITY: Record<TechnicalResult["status"], number> = { fail: 3, unverified: 2, pass: 1, na: 0 };
export function carouselTechnical(platform: Platform, slides: SlideSize[], version?: string | null): TechnicalResult[] {
  if (slides.length === 0) return assessTechnical(platform, "static", {}, version);
  const perSlide = slides.map((s) => assessTechnical(platform, "static", { width: s.width, height: s.height }, version));
  return perSlide[0].map((first, k) => {
    let worst = { r: first, i: 0 };
    perSlide.forEach((list, i) => {
      if (SEVERITY[list[k].status] > SEVERITY[worst.r.status]) worst = { r: list[k], i };
    });
    return worst.r.status === "fail" || worst.r.status === "unverified" ? { ...worst.r, evidence: `${label(worst.i + 1)}: ${worst.r.evidence}` } : worst.r;
  });
}

// The whole assessment of a carousel for one placement. `criteria` is everything judged (the combined slide checks and the sequence
// checks) plus `carouselMeasuredCriteria`.
export function assessCarousel(input: {
  platform: Platform;
  objective?: Objective | null;
  criteria: Criterion[];
  slides: SlideSize[];
  context?: CreativeContext | null;
  methodologyVersion?: string | null;
}): Assessment {
  const objective = input.objective ?? "general";
  const version = input.methodologyVersion ?? METHODOLOGY_VERSION;
  const first = input.slides[0];
  const measured = { width: first?.width ?? null, height: first?.height ?? null };
  const technical = carouselTechnical(input.platform, input.slides, version);
  // The measured carousel checks above carry the names `assessStrategic` would otherwise add from one size, so it adds none twice.
  const strategic = assessStrategic(input.platform, "static", objective, input.criteria, measured, { version, context: input.context ?? null });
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
    evidence: evidenceOf(strategic, "static", versionAtLeast(version, "2.1.0"), CAROUSEL_STANDARD_CHECKS),
  };
}
