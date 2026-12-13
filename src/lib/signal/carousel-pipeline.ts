import { createHash } from "node:crypto";
import { applyCorrection } from "./context-correction";
import { safeZoneCriterion } from "./criteria";
import { imageToDataUrl, probeImage } from "./media";
import { AI_VERSION, CAROUSEL_PROMPT_VERSION, PROMPT_VERSION, judgeCarouselCriteria, type JudgedCarousel, type JudgedSlide } from "./claude";
import { assessCarousel, carouselMeasuredCriteria, combineSlideVerdicts, type SlideSize } from "./carousel-assess";
import { hashFile, overallOf, shapeTopFix, type PipelineOptions, type PipelineResult, type PlatformResult } from "./pipeline";
import { METHODOLOGY_VERSION } from "@/app/signal/methodology";
import { placementRecord } from "@/app/signal/placements";
import type { Criterion, Platform } from "@/app/signal/data";

// Analyses a carousel from its slide files, in order. The model sees every slide in one call; each slide check is judged per slide and
// combined by a fixed rule; the files themselves are measured. Scored by `assessCarousel`, so the result has the same shape as any other.

const RANK: Record<Criterion["verdict"], number> = { fail: 2, partial: 1, pass: 0 };

// A saved judgement is reused only if it carries everything a current carousel analysis records, from the current prompts.
function isUsable(c: unknown): c is JudgedCarousel {
  const j = c as { sequence?: unknown; slides?: unknown; promptVersion?: string; carouselPromptVersion?: string } | null;
  return !!j && Array.isArray(j.sequence) && Array.isArray(j.slides) && "creativeContext" in j && "classification" in j && j.promptVersion === PROMPT_VERSION && j.carouselPromptVersion === CAROUSEL_PROMPT_VERSION;
}

// What a slide check says when its verdict is the combination of several slides: how many were Strong, and the evidence for the slides that were not.
function combinedEvidence(label: string, per: { slide: number; verdict: Criterion["verdict"] | null; evidence: string }[], combined: Criterion["verdict"]): string {
  const assessed = per.filter((p) => p.verdict !== null);
  const strong = assessed.filter((p) => p.verdict === "pass").length;
  const notStrong = assessed.filter((p) => p.verdict !== "pass").sort((a, b) => RANK[b.verdict!] - RANK[a.verdict!]);
  if (notStrong.length === 0) return `${label}: Strong on all ${assessed.length} assessed slide${assessed.length === 1 ? "" : "s"}.`;
  return `${label}: Strong on ${strong} of ${assessed.length} assessed slides${combined === "fail" ? ", Weak overall" : ""}. ${notStrong.slice(0, 3).map((p) => `Slide ${p.slide}: ${p.evidence}`).join(" ")}`;
}

// The slide checks as carousel criteria, each one verdict combined by the fixed rule. A check no slide could be assessed for is left out
// (it is then simply not assessed).
export function slideCriteria(slides: JudgedSlide[]): Criterion[] {
  const defs: { name: string; tier: 1 | 2; pick: (s: JudgedSlide) => JudgedSlide["message"]; label: string }[] = [
    { name: "Message per slide", tier: 2, pick: (s) => s.message, label: "Message" },
    { name: "On-screen text legibility", tier: 1, pick: (s) => s.legibility, label: "Text" },
    { name: "Product framing & legibility", tier: 2, pick: (s) => s.product, label: "Product framing" },
  ];
  const out: Criterion[] = [];
  for (const d of defs) {
    const per = slides.map((s) => ({ slide: s.slide, verdict: d.pick(s).verdict, evidence: d.pick(s).evidence }));
    const verdict = combineSlideVerdicts(per.map((p) => p.verdict));
    if (verdict) out.push({ name: d.name, tier: d.tier, verdict, evidence: combinedEvidence(d.label, per, verdict) });
  }
  return out;
}

// Safe zones: each slide is measured, and the slide that comes closest to an edge decides, so the evidence points at it.
export function carouselSafeZone(slides: JudgedSlide[], platform: Platform): Criterion {
  const per = slides.map((s) => ({ s, c: safeZoneCriterion(s.topClearancePct, s.bottomClearancePct, platform, "static") }));
  const worst = per.reduce((a, b) => (RANK[b.c.verdict] > RANK[a.c.verdict] ? b : a));
  return { ...worst.c, evidence: worst.c.verdict === "pass" ? `Every slide clears the edges. ${worst.c.evidence}` : `Slide ${worst.s.slide}: ${worst.c.evidence}` };
}

export async function runCarouselPipeline(slideFiles: string[], platforms: Platform[], options: PipelineOptions = {}): Promise<PipelineResult> {
  const objective = options.objective ?? "general";
  const prepared = await Promise.all(slideFiles.map(async (file) => ({ meta: await probeImage(file), imageDataUrl: await imageToDataUrl(file), hash: await hashFile(file) })));
  const sizes: SlideSize[] = prepared.map((p) => ({ width: p.meta.width, height: p.meta.height }));
  // The same slides in the same order are the same carousel, so a repeat analysis costs nothing and returns the same result.
  const contentHash = createHash("sha256").update(`carousel:${CAROUSEL_PROMPT_VERSION}:${prepared.length}:${prepared.map((p) => p.hash).join(",")}`).digest("hex");

  const cached = (await options.cache?.get(contentHash).catch(() => null)) as JudgedCarousel | null;
  const judged: JudgedCarousel = isUsable(cached) ? cached : await judgeCarouselCriteria({ slides: prepared.map((p) => ({ imageDataUrl: p.imageDataUrl, width: p.meta.width, height: p.meta.height })), ai: options.ai });
  const fromCache = judged === cached;
  const context = applyCorrection(judged.creativeContext, options.contextCorrection);
  if (!fromCache) await options.cache?.set(contentHash, { ...judged, promptVersion: PROMPT_VERSION, carouselPromptVersion: CAROUSEL_PROMPT_VERSION } as JudgedCarousel).catch(() => {});

  const platformResults: PlatformResult[] = platforms.map((platform) => {
    const criteria: Criterion[] = [...judged.sequence, ...slideCriteria(judged.slides), carouselSafeZone(judged.slides, platform), ...carouselMeasuredCriteria(platform, sizes)];
    const a = assessCarousel({ platform, objective, criteria, slides: sizes, context });
    const failedNames = [...a.technical.filter((t) => t.status === "fail").map((t) => t.name), ...a.strategic.filter((s) => s.status === "weak").map((s) => s.name)];
    return { platform, score: a.readiness, failedChecks: failedNames.length, failedNames, criteria, strategicScore: a.strategicScore, technicalScore: a.technicalPassRate };
  });
  const primary = platformResults[0];
  const overall = overallOf(platformResults);

  return {
    score: overall.score,
    failedChecks: overall.failedChecks,
    strategicScore: overall.strategicScore,
    technicalScore: overall.technicalScore,
    // The first slide stands for the carousel wherever one size is needed (the library row, the asset's dimensions).
    width: sizes[0].width,
    height: sizes[0].height,
    criteria: primary.criteria,
    platformResults,
    findings: judged.findings,
    topFix: shapeTopFix(judged.topFix),
    assessment: judged.assessment,
    fixPlan: judged.fixPlan,
    contentHash,
    carousel: { slides: judged.slides.map((s, i) => ({ width: sizes[i].width, height: sizes[i].height, message: s.message, legibility: s.legibility, product: s.product, topClearancePct: s.topClearancePct, bottomClearancePct: s.bottomClearancePct })) },
    meta: {
      methodologyVersion: METHODOLOGY_VERSION,
      aiVersion: `${AI_VERSION}/c${CAROUSEL_PROMPT_VERSION}`,
      cached: fromCache,
      tokens: fromCache ? { input: 0, output: 0 } : judged.tokens,
      creativeContext: context,
      classification: judged.classification,
      objective,
      placements: placementRecord(platforms, { format: "carousel", width: sizes[0].width, height: sizes[0].height }),
      overall: { basis: overall.basis, placements: platformResults.length },
    },
  };
}
