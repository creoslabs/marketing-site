// @vitest-environment node
import { describe, expect, it } from "vitest";
import { renderFigmaReportHtml } from "./report-html-figma";
import type { ReportModel } from "./report-data";
import { assess } from "@/app/signal/methodology";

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

  it("draws three page sections, numbered from the real page count once laid out", () => {
    expect(html.match(/<section class="page"/g)).toHaveLength(3);
    // The footer number is filled in by the pagination pass from the number of sheets actually printed (report-pdf.render.test.ts
    // checks the printed file), never a fixed "/ 03".
    expect(html).not.toContain("/ 03");
    expect(html).toContain("data-paginated");
  });

  it("escapes text that comes from the database", () => {
    expect(html).not.toContain("<b>Serum</b>");
    expect(html).toContain("Spring &lt;b&gt;Serum&lt;/b&gt;");
  });

  it("shows the rounded readiness and omits the benchmark when there is no comparison", () => {
    expect(html).toContain("<b>84</b>");
    expect(html).not.toContain("Performance benchmark");
    expect(html).not.toContain("Readiness within this workspace");
  });
});

describe("the PDF's layout and pictures", () => {
  const feed = assess({ platform: "Facebook Feed", format: "static", criteria: [], width: 1080, height: 1080 });
  const placed = { ...model, size: { width: 1080, height: 1080 }, platforms: [{ label: "Facebook Feed", readiness: feed.readiness, assessment: feed }] } as unknown as ReportModel;
  const html = renderFigmaReportHtml({ ...placed, cover: { dataUrl: "data:image/jpeg;base64,COVER", ratio: 16 / 9 } } as unknown as ReportModel);
  const css = html.slice(html.indexOf("<style>"), html.indexOf("</style>"));

  it("is exactly one A4 sheet per page, with overflow moved to a continuation page rather than cut off", () => {
    // 841.5px at 1.3333 fits inside A4 (842px spilled onto a blank sheet); what does not fit is moved by the pagination pass.
    expect(css).toMatch(/\.page \{[^}]*height: 841\.5px/);
    expect(css).not.toMatch(/\.page \{[^}]*min-height: 842px/);
    expect(html).toContain("(continued)");
  });

  it("shows the creative at its own shape, never cropped", () => {
    expect(css).not.toMatch(/\.still img \{[^}]*object-fit: cover/);
    expect(css).not.toMatch(/\.phone img \{[^}]*object-fit: cover/);
  });

  it("uses only this creative's own picture, never a stock or sample image", () => {
    expect(html).not.toContain("pdf-placement-preview");
    // The placement preview on page 3 is the cover picture, drawn whole in the placement's frame; with no picture there is a plain
    // screen and no image.
    expect(html).toMatch(/<div class="phone" style="[^"]*"><img src="data:image\/jpeg;base64,COVER" alt=""/);
    const noPicture = renderFigmaReportHtml({ ...placed, cover: null } as unknown as ReportModel);
    expect(noPicture).toMatch(/<div class="phone" style="[^"]*"><i style=/);
    expect(noPicture).not.toContain("<img src=\"data:image/jpeg;base64,COVER");
  });

  it("draws the creative whole in the placement's frame, with that placement's margins, and no illustrative overlay", () => {
    expect(html).not.toContain("Illustrative overlay");
    const shorts = assess({ platform: "YouTube Shorts", format: "video", criteria: [], width: 1920, height: 1080, durationSeconds: 20 });
    const wide = renderFigmaReportHtml({ ...placed, cover: { dataUrl: "data:image/jpeg;base64,COVER", ratio: 16 / 9 }, size: { width: 1920, height: 1080 }, platforms: [{ label: "YouTube Shorts", readiness: shorts.readiness, assessment: shorts }] } as unknown as ReportModel);
    // 16:9 in a 9:16 frame: full width, letterboxed in the middle, never cropped; Google's own wording is quoted.
    expect(wide).toMatch(/object-fit:contain/);
    expect(wide).toMatch(/top:34\.\d+%;left:0%;width:100%;height:31\.\d+%/);
    expect(wide).toContain("blurred bars");
  });
});
