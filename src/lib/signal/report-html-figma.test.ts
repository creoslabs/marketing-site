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

describe("the PDF's layout and pictures", () => {
  const html = renderFigmaReportHtml({ ...model, cover: { dataUrl: "data:image/jpeg;base64,COVER", ratio: 16 / 9 } } as unknown as ReportModel);
  const css = html.slice(html.indexOf("<style>"), html.indexOf("</style>"));

  it("never cuts content off: a page grows with what it holds instead of hiding the rest", () => {
    expect(css).not.toMatch(/\.page \{[^}]*overflow: hidden/);
    expect(css).not.toMatch(/\.body \{[^}]*overflow: hidden/);
    expect(css).toMatch(/\.page \{[^}]*min-height: 842px/);
    expect(css).not.toMatch(/\.page \{[^}]*[^-]height: 842px/);
  });

  it("shows the creative at its own shape, never cropped", () => {
    expect(css).not.toMatch(/\.still img \{[^}]*object-fit: cover/);
    expect(css).not.toMatch(/\.phone img \{[^}]*object-fit: cover/);
  });

  it("uses only this creative's own picture, never a stock or sample image", () => {
    expect(html).not.toContain("pdf-placement-preview");
    // The placement preview on page 3 is the cover picture; with no picture there is a plain screen and no image.
    expect(html).toContain('<div class="phone"><img src="data:image/jpeg;base64,COVER" alt="">');
    const noPicture = renderFigmaReportHtml({ ...model, cover: null } as unknown as ReportModel);
    expect(noPicture).toContain('<div class="phone"><i class="pShade">');
  });
});
