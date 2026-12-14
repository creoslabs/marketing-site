import { describe, expect, it } from "vitest";
import { OUTLIER_ACTIONS, outlierQueries, screenLabel, shapeActions, shapeAiTasks, shapeFailures, shapeOutlierOrgs, shapeScreens, shapeWork, taskLabel, taskLatency } from "./analytics-outlier";

describe("Outlier analytics shaping", () => {
  it("lists every action in product order, zero for unused ones", () => {
    const rows = shapeActions({ columns: ["action", "people", "events"], rows: [["repurpose_script_generated", 3, 9], ["post_favourited", "2", "5"]] });
    expect(rows.map((r) => r.action)).toEqual(OUTLIER_ACTIONS.map((a) => a.action));
    expect(rows.find((r) => r.action === "repurpose_script_generated")).toMatchObject({ people: 3, events: 9 });
    expect(rows.find((r) => r.action === "post_favourited")).toMatchObject({ people: 2, events: 5 });
    expect(rows.find((r) => r.action === "creator_added")).toMatchObject({ people: 0, events: 0 });
  });

  it("names screens the way the sidebar does, and keeps unknown ones as their address", () => {
    const rows = shapeScreens({ columns: ["screen", "views", "people"], rows: [["feed", 10, 2], ["", 4, 1], [null, 1, 1], ["collections", 2, 1]] });
    expect(rows.map((r) => r.label)).toEqual(["Feed", "Home", "Home", "/collections"]);
    expect(screenLabel("video")).toBe("Post pages");
  });

  it("reads organisation rows, treating a blank last-seen as unknown", () => {
    const [a, b] = shapeOutlierOrgs({ columns: ["org", "events", "creators", "scripts", "people", "last_seen"], rows: [["o1", 20, 3, 1, 2, "2026-12-13 10:00:00"], ["o2", 5, 0, 0, 1, ""]] });
    expect(a).toEqual({ id: "o1", events: 20, creators: 3, scripts: 1, pulls: 0, people: 2, lastSeen: "2026-12-13 10:00:00" });
    expect(b.lastSeen).toBeNull();
  });

  it("labels Claude tasks and weights latency by calls", () => {
    const rows = shapeAiTasks({ columns: ["task", "model", "calls", "cost", "latency"], rows: [["outlier_repurpose", "m", 1, 0.1, 2], ["outlier_structure_analysis", null, 3, 0.3, 6]] });
    expect(rows.map((r) => r.label)).toEqual(["Repurpose script", "Post structure analysis"]);
    expect(rows[1].model).toBe("Unknown");
    expect(taskLatency(rows)).toBe(5);
    expect(taskLatency([])).toBeNull();
    expect(taskLabel("")).toBe("Unnamed call");
  });

  it("totals pulls and analyses, with days before the first event as no data", () => {
    const today = new Date("2026-12-14T12:00:00Z");
    const cols = ["day", "pulls", "pulls_failed", "scheduled", "new_posts", "analyses", "analyses_failed", "auto"];
    const w = shapeWork({ columns: cols, rows: [["2026-12-13", 4, 1, 3, 12, 2, 0, 1], ["2026-12-14", 1, 0, 0, "5", 1, 1, 0]] }, 7, "2026-12-12", today);
    expect(w.pulls).toMatchObject({ completed: 5, failed: 1, scheduled: 3, newPosts: 17 });
    expect(w.analyses).toMatchObject({ completed: 3, failed: 1, auto: 1 });
    expect(w.pulls.series.map((x) => x.status)).toEqual(["unavailable", "unavailable", "unavailable", "unavailable", "ok", "ok", "partial"]);
    const none = shapeWork({ columns: cols, rows: [] }, 7, null, today);
    expect(none.pulls.series.every((x) => x.status === "unavailable")).toBe(true);
  });

  it("names failure causes and tells pulls from analyses", () => {
    const rows = shapeFailures({ columns: ["event", "cause", "n"], rows: [["outlier_pull_failed", "token", 3], ["outlier_post_analysis_failed", null, 1]] });
    expect(rows).toEqual([
      { kind: "pull", cause: "token", label: "Fetching connection rejected", count: 3 },
      { kind: "analysis", cause: "", label: "Not recorded", count: 1 },
    ]);
  });

  it("counts only manual pulls and analyses as things people did", () => {
    expect(outlierQueries.actions(30)).toContain("properties.surface = 'manual'");
    expect(OUTLIER_ACTIONS.map((a) => a.action)).toEqual(expect.arrayContaining(["pull_manual", "analysis_manual"]));
  });

  it("scopes every query to Outlier", () => {
    for (const q of [outlierQueries.activePeople(7), outlierQueries.dailyPeople(30), outlierQueries.screens(30), outlierQueries.topOrgs(30)]) expect(q).toContain("'outlier.%'");
    expect(outlierQueries.ai(30)).toContain("LIKE 'outlier_%'");
    expect(outlierQueries.actions(30)).toContain("properties.product = 'outlier'");
  });
});
