// @vitest-environment node
import { describe, expect, it } from "vitest";
import { assess, METHODOLOGY_VERSION } from "@/app/signal/methodology";
import type { Criterion } from "@/app/signal/data";
import { carouselFixture, videoFixture } from "@/app/qa/report/fixture";
import { headlineCounts, placementStatus, READY_AT, readySummary, readyCount, subScores } from "./report-facts";
import { placementState } from "./placement-state";

const pass = (name: string): Criterion => ({ name, tier: 1, verdict: "pass", evidence: "ok" });
const strongStill = (platform: "Meta Feed" | "Meta", width: number, height: number) =>
  assess({ platform, format: "static", objective: "general", criteria: [pass("On-screen text legibility"), pass("Product framing & legibility"), pass("Safe-zone overlap")], width, height, methodologyVersion: METHODOLOGY_VERSION });

describe("placementStatus", () => {
  it("is Ready when the score is high and nothing that was checked failed", () => {
    const a = strongStill("Meta Feed", 1080, 1080);
    expect(a.readiness).toBeGreaterThanOrEqual(READY_AT);
    const r = placementStatus(a);
    expect(r.word).toBe("Ready");
    // Requirements that could not be checked are said, never hidden.
    expect(r.reason).toMatch(/could not be verified/);
  });

  it("agrees with the headline: a creative the tier calls Ready for review is Ready on a placement that checked nothing against it", () => {
    for (const a of videoFixture().assessments) {
      expect(a.readiness).toBeGreaterThanOrEqual(READY_AT);
      expect(placementStatus(a).word).toBe("Ready");
    }
  });

  it("is Not verified, not Ready, when the score is high but no requirement of the placement could be checked at all", () => {
    const a = { ...strongStill("Meta", 1080, 1080), readiness: 90 };
    expect(placementState(a).technical.status).toBe("incomplete");
    expect(placementStatus(a).word).toBe("Not verified");
  });

  it("says a requirement that was checked and not met is Not met, whatever the score", () => {
    const a = strongStill("Meta Feed", 1080, 1080);
    const forced = { ...a, readiness: 95, technical: a.technical.map((t) => (t.status === "pass" ? { ...t, status: "fail" as const } : t)) };
    expect(placementState(forced).technical.status).toBe("failed");
    expect(placementStatus(forced).word).toBe("Not met");
  });

  it("is Review when the score is under the bar, even where nothing could be verified", () => {
    expect(placementStatus({ ...videoFixture().assessments[0], readiness: 70 }).word).toBe("Review");
    expect(placementStatus({ ...strongStill("Meta", 1080, 1080), readiness: 70 }).word).toBe("Review");
  });
});

describe("readySummary", () => {
  it("counts the ready ones and names what the rest are", () => {
    const fx = videoFixture().assessments;
    expect(readyCount(fx)).toBe(fx.length);
    expect(readySummary(fx)).toBe(`${fx.length} of ${fx.length} ready`);
    const low = { ...fx[0], readiness: 60 };
    const unchecked = { ...strongStill("Meta", 1080, 1080), readiness: 90 };
    expect(readySummary([fx[0], low, unchecked])).toBe("1 of 3 ready · 1 review, 1 not verified");
  });
});

describe("headlineCounts", () => {
  it("gives the same findings number the executive summary sentence gives", () => {
    const d = videoFixture();
    const c = headlineCounts(d.assessments[0], d.recommendations, d.recStatus);
    expect(d.exec.assessment).toContain(c.findingsText);
    expect(c.findings).toBe(c.weak + c.opportunity);
  });

  it("counts recommended changes as the open items of the brief, not as findings", () => {
    const d = carouselFixture();
    const open = d.recommendations.length;
    const done = d.recommendations[0].id;
    const c = headlineCounts(d.assessments[0], d.recommendations, { [done]: "resolved" });
    expect(c.openTasks).toBe(open - 1);
    expect(c.changesText).toBe(`${open - 1} recommended ${open - 1 === 1 ? "change" : "changes"}`);
    expect(c.findings).toBe(headlineCounts(d.assessments[0], d.recommendations, {}).findings);
  });
});

describe("subScores", () => {
  const state = placementState(videoFixture().assessments[0]);
  it("uses the stored scores when the analysis kept them, as the library does", () => {
    expect(subScores({ strategic: 71, technical: 64 }, state)).toEqual({ strategic: 71, technical: 64 });
    expect(subScores({ strategic: 71, technical: null }, state)).toEqual({ strategic: 71, technical: null });
  });
  it("reads an older analysis from its assessment", () => {
    expect(subScores({}, state)).toEqual({ strategic: state.strategicScore, technical: state.technicalScore });
  });
});
