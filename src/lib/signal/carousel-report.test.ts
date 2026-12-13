// @vitest-environment node
import { describe, expect, it } from "vitest";
import { FORMAT_LABEL, scoringFormat } from "@/app/signal/data";
import { assetShapeLabel } from "@/app/signal/presentation";
import { rankRound, type UnrankedRow } from "./round-export";
import { pickCompare } from "./compare-select";
import { renderFigmaReportHtml } from "./report-html-figma";
import type { ReportModel } from "./report-data";
import { carouselFixture } from "@/app/qa/report/fixture";

// What phase 3 changes outside the report screen: how a carousel is named, ranked, compared and printed.

describe("a carousel in lists and rules", () => {
  it("is read as a still image wherever a check or rule is per format", () => {
    expect(scoringFormat("carousel")).toBe("static");
    expect(scoringFormat("video")).toBe("video");
    expect(scoringFormat("static")).toBe("static");
  });

  it("says how many slides it has", () => {
    expect(FORMAT_LABEL.carousel).toBe("Carousel");
    expect(assetShapeLabel({ format: "carousel", slideCount: 4, width: 1080, height: 1080 })).toBe("Carousel · 4 slides · 1:1");
    expect(assetShapeLabel({ format: "carousel", width: 1080, height: 1080 })).toBe("Carousel · 1:1");
    expect(assetShapeLabel({ format: "static", width: 1080, height: 1080 })).toBe("Static · 1:1");
  });

  it("is ranked with other carousels, never with videos or statics, and is not dropped from the export", () => {
    const row = (filename: string, format: UnrankedRow["format"], score: number): UnrankedRow => ({ filename, clientName: null, campaign: null, format, platforms: "Meta Feed", score, pass: 0, partial: 0, fail: 0, topFix: "", uploaded: "2026-12-13" });
    const ranked = rankRound([row("a.png", "static", 90), row("c1", "carousel", 70), row("c2", "carousel", 80), row("v.mp4", "video", 60)]);
    expect(ranked).toHaveLength(4);
    expect(ranked.filter((r) => r.format === "carousel").map((r) => [r.filename, r.rank])).toEqual([["c2", 1], ["c1", 2]]);
    expect(ranked.find((r) => r.format === "static")!.rank).toBe(1);
  });

  it("is only offered a comparison with another carousel", () => {
    const list = [
      { id: "a", format: "carousel" as const, clientId: null },
      { id: "b", format: "static" as const, clientId: null },
      { id: "c", format: "carousel" as const, clientId: null },
    ];
    const picked = pickCompare(list, [], undefined);
    expect(picked.format).toBe("carousel");
    expect(picked.ids.sort()).toEqual(["a", "c"]);
    expect(picked.options.map((o) => o.id).sort()).toEqual(["a", "c"]);
  });
});

describe("the carousel as the report reads it", () => {
  const detail = carouselFixture();

  it("is a carousel with slides in order and findings that name a slide", () => {
    expect(detail.asset.format).toBe("carousel");
    expect(detail.slides!.map((s) => s.position)).toEqual([1, 2, 3]);
    expect((detail.findings as { slide?: number }[]).every((f) => typeof f.slide === "number")).toBe(true);
  });

  it("is scored by the carousel's own checks, including the sequence", () => {
    const names = detail.assessments[0].strategic.map((s) => s.name);
    for (const n of ["Opening slide", "Sequence flow", "Closing action", "Visual consistency", "Slide count", "Slides share one shape"]) expect(names).toContain(n);
  });
});

describe("the PDF of a carousel", () => {
  const model = {
    title: "Fixture carousel",
    brand: { showSignal: true, logoDataUrl: null, displayName: "Signal", clientName: null },
    exec: { readiness: 81, tier: "Minor improvements recommended", assessment: "Well placed.", strengths: [], priorities: [] },
    platforms: [],
    recs: [],
    bars: [],
    frames: [],
    hero: null,
    slides: [
      { position: 1, dataUrl: "data:image/jpeg;base64,AA" },
      { position: 2, dataUrl: "data:image/jpeg;base64,BB" },
    ],
    cover: { dataUrl: "data:image/jpeg;base64,AA", ratio: 1 },
    findings: [{ timestamp: "Slide 2", criterion: "On-screen text legibility", detail: "Too small.", failure: true }],
    file: { kind: "carousel", platforms: "Meta Feed", summaryLine: "Carousel · 2 slides · 1080×1080 · 1:1", objective: "General best practices" },
    specsVerifiedOn: "2026-12-13",
    comparison: null,
    fixChanges: [],
    techByPlatform: [],
  } as unknown as ReportModel;
  const html = renderFigmaReportHtml(model);

  it("shows every slide in order, with the ones that need fixing marked", () => {
    expect(html).toContain("Slides in order");
    expect(html).toContain("2 SLIDES");
    expect(html).toContain("01");
    expect(html).toContain("02 · 1 to fix");
  });

  it("does not crop the cover slide", () => {
    expect(html).not.toMatch(/\.still img \{[^}]*object-fit: cover/);
  });
});
