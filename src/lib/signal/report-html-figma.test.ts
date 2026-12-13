// @vitest-environment node
import { describe, expect, it } from "vitest";
import { renderFigmaReportHtml } from "./report-html-figma";
import type { ReportModel } from "./report-data";

const model = {
  title: "Spring <b>Serum</b>",
  brand: { showSignal: true, logoDataUrl: null, displayName: "Signal", clientName: "Northline Studio" },
  exec: { readiness: 84.4, tier: "Minor improvements recommended", assessment: "Well placed.", strengths: [{ name: "Strong visual consistency", detail: "Stays consistent." }], priorities: [] },
  platforms: [],
  recs: [],
  bars: [{ label: "Best practice", score: 92, note: "12 / 13 checks" }],
  frames: [],
  hero: null,
  slides: [],
  cover: null,
  file: { kind: "static", platforms: "Meta Feed", summaryLine: "Static · 1080×1080 · 1:1", objective: "General best practices" },
  specsVerifiedOn: "2026-12-07",
  comparison: null,
  fixChanges: [],
  techByPlatform: [],
} as unknown as ReportModel;

describe("renderFigmaReportHtml", () => {
  const html = renderFigmaReportHtml(model);

  it("draws three pages, numbered 01 to 03", () => {
    expect(html.match(/<section class="page">/g)).toHaveLength(3);
    for (const n of ["01 / 03", "02 / 03", "03 / 03"]) expect(html).toContain(n);
  });

  it("escapes text that comes from the database", () => {
    expect(html).not.toContain("<b>Serum</b>");
    expect(html).toContain("Spring &lt;b&gt;Serum&lt;/b&gt;");
  });

  it("shows the rounded readiness and omits the benchmark when there is no comparison", () => {
    expect(html).toContain("<b>84</b>");
    expect(html).not.toContain("Performance benchmark");
  });
});
