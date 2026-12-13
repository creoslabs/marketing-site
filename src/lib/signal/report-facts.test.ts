// @vitest-environment node
import { describe, expect, it } from "vitest";
import { assess, METHODOLOGY_VERSION } from "@/app/signal/methodology";
import type { Criterion } from "@/app/signal/data";
import { carouselFixture, videoFixture } from "@/app/qa/report/fixture";
import { headlineCounts, ordinal, overviewSummary, placementStatus, READY_AT, readySummary, readyCount, subScores } from "./report-facts";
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

describe("the overview card's words", () => {
  it("says the findings and the technical state from the same counts as everywhere else", () => {
    const d = videoFixture({ example: true });
    const c = headlineCounts(d.assessments[0], d.recommendations, d.recStatus);
    expect(overviewSummary({ ...c, unverified: 0 })).toBe(`${c.findings} findings to address. No confirmed technical issues.`);
    expect(overviewSummary({ ...c, findings: 1, unverified: 0 })).toBe("1 finding to address. No confirmed technical issues.");
    expect(overviewSummary({ ...c, unverified: 0, technicalFailed: 2, technicalText: "2 confirmed technical issues" })).toContain("2 confirmed technical issues.");
    expect(overviewSummary({ ...c, findings: 3, unverified: 2 })).toMatch(/2 could not be verified\.$/);
  });

  it("does not say there is something to address when there is nothing", () => {
    const c = headlineCounts(videoFixture().assessments[0], [], {});
    expect(overviewSummary({ ...c, findings: 0, technicalFailed: 0, unverified: 0 })).toBe("Every check this creative was assessed against is met.");
    expect(overviewSummary({ ...c, findings: 0, technicalFailed: 0, unverified: 2 })).toBe("Every check that could be made is met. 2 could not be verified.");
  });

  it("writes the percentile as an ordinal", () => {
    expect([1, 2, 3, 4, 11, 12, 13, 20, 21, 22, 23, 80, 101, 111, 112].map(ordinal)).toEqual(["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "20th", "21st", "22nd", "23rd", "80th", "101st", "111th", "112th"]);
  });
});
