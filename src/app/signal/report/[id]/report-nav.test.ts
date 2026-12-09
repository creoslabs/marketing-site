import { describe, expect, it } from "vitest";
import { isAnalysis, MODES, parseView, resolve, VISIBLE_TABS, visibleTabOf } from "./report-nav";

const q = (s: string) => new URLSearchParams(s);

describe("report navigation", () => {
  it("has exactly three visible tabs", () => {
    expect(VISIBLE_TABS.map((t) => t.id)).toEqual(["overview", "recommendations", "analysis"]);
  });

  it("opens on the overview by default", () => {
    expect(parseView(q(""), false)).toEqual({ section: "overview", panel: null });
  });

  it("maps each analysis mode to its section", () => {
    for (const m of MODES) expect(parseView(q(`tab=analysis&mode=${m.id}`), false).section).toBe(m.section);
  });

  it("falls back to strategy for analysis without a known mode", () => {
    expect(parseView(q("tab=analysis"), false).section).toBe("strategy");
    expect(parseView(q("tab=analysis&mode=nope"), false).section).toBe("strategy");
  });

  it("keeps every legacy tab address working", () => {
    const cases: Record<string, string> = {
      "action-plan": "recommendations",
      "score-breakdown": "assessment",
      "deep-analysis": "assessment",
      timeline: "timeline",
      methodology: "assessment",
      brand: "strategy",
    };
    for (const [tab, section] of Object.entries(cases)) expect(parseView(q(`tab=${tab}`), false).section).toBe(section);
  });

  it("opens the revision and review panels, but review only when there is one", () => {
    expect(parseView(q("panel=revisions"), false).panel).toBe("revisions");
    expect(parseView(q("panel=review"), true).panel).toBe("review");
    expect(parseView(q("panel=review"), false).panel).toBeNull();
    expect(parseView(q("tab=review"), false).panel).toBeNull();
  });

  it("lights the Analysis tab for every analysis mode and the section itself otherwise", () => {
    expect(visibleTabOf("strategy")).toBe("analysis");
    expect(visibleTabOf("assessment")).toBe("analysis");
    expect(visibleTabOf("timeline")).toBe("analysis");
    expect(visibleTabOf("overview")).toBe("overview");
    expect(visibleTabOf("recommendations")).toBe("recommendations");
    expect(isAnalysis("overview")).toBe(false);
  });

  it("returns to the last analysis mode when Analysis is chosen again", () => {
    expect(resolve("analysis", "timeline").section).toBe("timeline");
    expect(resolve("analysis").section).toBe("strategy");
  });

  it("treats an unknown tab as the overview", () => {
    expect(resolve("revisions").panel).toBe("revisions");
    expect(parseView(q("tab=unknown"), false).section).toBe("overview");
  });
});
