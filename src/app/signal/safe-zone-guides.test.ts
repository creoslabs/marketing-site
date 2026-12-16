import { describe, expect, it } from "vitest";
import { guideForPlatform, guidePolygon, guideSvg, isVerticalRatio, SAFE_ZONE_GUIDES } from "./safe-zone-guides";

// Traced from the owner's 1080 x 1920 layout files (2026-12-16).
describe("safe-zone guides", () => {
  const px = (pts: [number, number][]) => pts.map(([x, y]) => [Math.round((x / 100) * 1080), Math.round((y / 100) * 1920)]);
  it("draws TikTok's safe area: 120px sides, 240px top, 660px bottom, 300px on the right from 840px down", () => {
    expect(px(guidePolygon(SAFE_ZONE_GUIDES.tiktok))).toEqual([[120, 240], [960, 240], [960, 840], [780, 840], [780, 1260], [120, 1260]]);
  });
  it("draws Meta's safe area: 269px top, 677px bottom, 63px left, 66px right, 230px on the right from 1,151px down", () => {
    expect(px(guidePolygon(SAFE_ZONE_GUIDES.meta))).toEqual([[63, 269], [1014, 269], [1014, 1151], [850, 1151], [850, 1243], [63, 1243]]);
  });
  it("uses the Meta guide for Reels and Stories, the TikTok guide for TikTok, and none for feeds or YouTube", () => {
    for (const p of ["Meta", "Meta Stories", "Facebook & Instagram Reels", "Facebook & Instagram Stories", "Instagram Reels", "Facebook Stories"] as const) expect(guideForPlatform(p)).toBe("meta");
    expect(guideForPlatform("TikTok")).toBe("tiktok");
    for (const p of ["Meta Feed", "Facebook & Instagram Feed", "YouTube Shorts", "YouTube In-Stream"] as const) expect(guideForPlatform(p)).toBeNull();
  });
  it("is offered only for a vertical creative", () => {
    expect(isVerticalRatio(9 / 16)).toBe(true);
    expect(isVerticalRatio(4 / 5)).toBe(false);
    expect(isVerticalRatio(1)).toBe(false);
  });
  it("draws a shaded frame with the safe area cut out and a dashed outline", () => {
    const svg = guideSvg(SAFE_ZONE_GUIDES.tiktok, { shade: "s", line: "l" });
    expect(svg).toMatch(/fill-rule="evenodd"/);
    expect(svg).toMatch(/stroke-dasharray/);
    expect(svg.match(/L/g)!.length).toBeGreaterThan(8);
  });
});
