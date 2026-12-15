import { describe, expect, it } from "vitest";
import { assess, overallReadinessOf } from "@/app/signal/methodology";
import type { Criterion, Platform } from "@/app/signal/data";
import { compare, compareDetail, compareSummary, type Side } from "./compare";
import { explainScore, scoreModel } from "./score-model";
import { assembleV3 } from "./v3/assemble";
import { fixtureEvidence, fixtureJudgements } from "./v3/fixtures";
import { v3Assessments } from "./v3/view";
import { bandFrom, differenceWording, repeatSpread } from "./repeatability";

// Synthetic criteria only; no real analysis.
const c = (name: string, verdict: Criterion["verdict"]): Criterion => ({ name, tier: 2, evidence: "fixture", verdict });
const BASE: Criterion[] = [
  c("Hook window motion detected", "pass"),
  c("Message clarity in hook window", "pass"),
  c("Product first appearance", "partial"),
  c("Product visible duration", "pass"),
  c("Sound-off redundancy", "pass"),
  c("Text legibility & hold time", "fail"),
  c("On-screen text coverage", "pass"),
  c("Native feel vs polished ad", "pass"),
];
const STORIES: Platform = "Facebook & Instagram Stories";
const REELS: Platform = "Facebook & Instagram Reels";
const FEED: Platform = "Facebook & Instagram Feed";

function side(id: string, criteria: Criterion[], platforms: Platform[], dims = { width: 1080, height: 1920 }): Side {
  const assessments = platforms.map((platform) => assess({ platform, format: "video", objective: "general", criteria, ...dims, durationSeconds: 20, audio: "detected", methodologyVersion: "2.5.0" }));
  const score = overallReadinessOf(assessments.map((a) => ({ readiness: a.readiness, strategicScore: a.strategicScore, technicalScore: a.technicalPassRate })), "2.5.0").readiness;
  return { id, title: id, format: "video", score, methodologyVersion: "2.5.0", objective: "general", platforms, createdAtIso: "2026-12-01", revisionOf: null, assessments, model: scoreModel({ score, methodologyVersion: "2.5.0", assessments }) };
}

describe("score model (2.x)", () => {
  it("averages placement-specific categories over the same placements as the headline", () => {
    const s = side("a", BASE, [STORIES, REELS, FEED]);
    expect(s.model.basis).toBe("average");
    const platformFit = s.model.categories.find((x) => x.key === "Platform fit");
    expect(platformFit?.scope).toBe("placements");
    expect(platformFit?.byPlacement.map((p) => p.platform)).toEqual([STORIES, REELS, FEED]);
    const vals = platformFit!.byPlacement.map((p) => p.score as number);
    expect(platformFit!.score).toBe(Math.round(vals.reduce((x, y) => x + y, 0) / vals.length));
  });
  it("its explanation reconciles with the headline within rounding", () => {
    const s = side("a", BASE, [STORIES, REELS, FEED]);
    expect(Math.abs((s.model.recomputed ?? 0) - (s.score ?? 0))).toBeLessThanOrEqual(1);
    const e = explainScore(s.model);
    expect(e.placements).toHaveLength(3);
    expect(e.lines.join(" ")).toMatch(/average of the 3 placements/);
    expect(e.notes.join(" ")).toMatch(/v2\.5\.0/);
  });
  it("a single placement reads as that placement", () => {
    const s = side("a", BASE, [STORIES]);
    expect(s.model.basis).toBe("primary");
    expect(s.model.categories.every((x) => x.scope === "placement")).toBe(true);
  });
  it("calls technical status partly verified, not ready, when checks are unverified", () => {
    const s = side("a", BASE, [STORIES]);
    if (s.model.technical.unverified > 0 && s.model.technical.failed === 0 && s.model.technical.met > 0) expect(s.model.technical.state).toBe("partly_verified");
  });
});

describe("score model (3.0.0)", () => {
  it("platform suitability in the model is the stored platform score the report shows", () => {
    const v3 = assembleV3({ evidence: fixtureEvidence(), judgements: fixtureJudgements([STORIES, FEED]), placements: [STORIES, FEED], objective: "general", brand: null, keys: { evidence: "e", assessment: "a" } });
    const assessments = v3Assessments(v3, [STORIES, FEED]);
    const m = scoreModel({ score: v3.readiness, methodologyVersion: v3.methodologyVersion, assessments, v3 });
    expect(m.components.find((x) => x.key === "platform")?.score).toBe(v3.platformScore);
    expect(m.components.find((x) => x.key === "strategy")?.score).toBe(v3.strategyScore);
    expect(m.technical.affectsScore).toBe(false);
    expect(Math.abs((m.recomputed ?? 0) - (m.readiness ?? 0))).toBeLessThanOrEqual(1);
  });
});

describe("compare", () => {
  it("never shows one placement's categories under a multi-placement headline", () => {
    const a = side("a", BASE, [STORIES, REELS, FEED]);
    const b = side("b", BASE.map((x) => (x.name === "Text legibility & hold time" ? { ...x, verdict: "pass" as const } : x)), [STORIES, REELS, FEED]);
    const cmp = compare(a, b);
    expect(cmp.compatible).toBe(true);
    const fit = cmp.rows.find((r) => r.key === "Platform fit");
    expect(fit?.scope).toBe("Average of 3 placements");
    expect(fit?.a).toBe(a.model.categories.find((x) => x.key === "Platform fit")?.score);
    expect(cmp.rows[0]).toMatchObject({ key: "readiness", a: Math.round(a.score!), b: Math.round(b.score!) });
    expect(cmp.placements).toHaveLength(3);
  });
  it("keeps placement order irrelevant once everything is averaged", () => {
    const a = side("a", BASE, [STORIES, FEED]);
    const b = side("b", BASE, [FEED, STORIES]);
    const cmp = compare(a, b);
    expect(cmp.compatible).toBe(true);
    expect(cmp.rows.filter((r) => r.group === "category").every((r) => r.a === r.b)).toBe(true);
  });
  it("still refuses incompatible methods and objectives", () => {
    const a = side("a", BASE, [STORIES]);
    const b = { ...side("b", BASE, [STORIES]), methodologyVersion: "2.0.0" };
    expect(compare(a, b).compatible).toBe(false);
  });
  it("gives the exact difference in neutral words while repeatability is unmeasured", () => {
    const a = side("a", BASE, [STORIES]);
    const b = { ...side("b", BASE, [STORIES]), score: (a.score ?? 0) + 1 };
    const cmp = compare(a, b);
    expect(cmp.wording).toBe("unmeasured");
    // 76 against 75 (same readiness band): similarly rated, with the exact difference in the supporting line.
    expect(compareSummary(cmp)).toBe("These creatives are similarly rated.");
    expect(compareDetail(cmp)).toMatch(/a difference of 1 point\./);
    expect(compareSummary(cmp)).not.toMatch(/better|wins|outperform/i);
  });
});

describe("compare interpretation", () => {
  it("never lists a category as both a material difference and a shared strength, and refuses incomplete analyses", () => {
    const a = side("a", BASE, [STORIES, REELS]);
    const b = side("b", BASE.map((x) => (x.name === "Product first appearance" ? { ...x, verdict: "pass" as const } : x)), [STORIES, REELS]);
    const cmp = compare(a, b);
    const material = new Set(cmp.material.map((r) => r.key));
    expect(cmp.sharedStrengthRows.some((r) => material.has(r.key))).toBe(false);
    expect(compare(a, { ...b, scored: false }).compatible).toBe(false);
    expect(compare(a, { ...b, scored: false }).incompatibilities[0].code).toBe("incomplete");
  });
  it("names the largest weighted contributor in the leader's favour", () => {
    const a = side("a", BASE, [STORIES]);
    const b = side("b", BASE.map((x) => (x.name === "Text legibility & hold time" ? { ...x, verdict: "pass" as const } : x)), [STORIES]);
    const cmp = compare(a, b);
    if (cmp.delta && cmp.delta > 0) expect(cmp.biggestReason).not.toBeNull();
    expect(cmp.contributions.every((c) => Number.isFinite(c.points))).toBe(true);
  });
});

describe("repeatability framework", () => {
  it("measures spread and never invents a band", () => {
    expect(repeatSpread([70, 74, 72])).toMatchObject({ range: 4, median: 72, maxDeviation: 2 });
    expect(repeatSpread([70])).toBeNull();
    expect(bandFrom([])).toBeNull();
    expect(differenceWording(3, "2.5.0")).toBe("unmeasured");
    expect(differenceWording(0, "2.5.0")).toBe("same");
  });
});
