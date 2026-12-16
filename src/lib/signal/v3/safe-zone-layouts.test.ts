import { describe, expect, it } from "vitest";
import type { Platform } from "@/app/signal/data";
import { fixtureEvidence } from "./fixtures";
import { safeZoneCheck } from "./score";

// 3.0.2: Meta's Reels and Stories and TikTok are measured against the owner's safe-zone layouts (app/signal/safe-zone-guides.ts).
// Boxes are percent of a 1080 x 1920 frame; each case repeats in two frames so it decides the level.
const REELS: Platform = "Facebook & Instagram Reels";
const STORIES: Platform = "Facebook & Instagram Stories";
const TIKTOK: Platform = "TikTok";
const FEED: Platform = "Facebook & Instagram Feed";
const box = (x: number, y: number, w: number, h: number) => ({ text: "Shop the kit", role: "caption" as const, box: { x, y, w, h }, sizePct: 3, contrast: "high" as const });
const ev = (b: ReturnType<typeof box>) => fixtureEvidence({ frames: [0, 1].map((t) => ({ t, description: "fixture", text: [b], elements: [], brandVisible: false, productVisible: false })) });

describe("safe zones measured against the layouts (3.0.2)", () => {
  it("flags content in Meta's button column below the step that 3.0.1's side margin passed", () => {
    // x 70-90% (108px clear on the right), y 58-64%: clear of 3.0.1's 6% side and 35% bottom, but it reaches below the step at
    // 1,151px (59.95%), where Meta keeps 230px clear on the right.
    const e = ev(box(70, 58, 20, 6));
    expect(safeZoneCheck(e, REELS, "3.0.1").level).toBe(4);
    const c = safeZoneCheck(e, REELS);
    expect(c.level).toBeLessThan(4);
    expect(c.evidence).toMatch(/from the right, beside the buttons/);
    expect(c.evidence).toMatch(/inside the 230px Meta Reels keeps clear/);
    expect(c.evidence).toMatch(/The Meta Reels safe zone keeps 269px at the top, 677px at the bottom, 63px at the left, 66px at the right and 230px beside the buttons clear/);
    expect(safeZoneCheck(e, STORIES).level).toBeLessThan(4);
  });
  it("passes the same width of content above Meta's step, where only 66px is kept clear on the right", () => {
    expect(safeZoneCheck(ev(box(70, 30, 20, 6)), REELS).level).toBe(4);
  });
  it("keeps Meta's top and bottom where the layout puts them: 269px and 677px", () => {
    // Bottom edge at 66% (34% clear): inside the 677px (35.3%) bottom margin.
    expect(safeZoneCheck(ev(box(20, 60, 50, 6)), REELS).evidence).toMatch(/from the bottom/);
    // Top at 12% (230px): inside the 269px top margin.
    expect(safeZoneCheck(ev(box(20, 12, 50, 6)), REELS).evidence).toMatch(/from the top/);
    expect(safeZoneCheck(ev(box(20, 20, 50, 6)), REELS).level).toBe(4);
  });
  it("uses TikTok's deeper bottom margin and wider sides", () => {
    // Bottom edge at 70%: 30% clear, fine under the old 24%, inside TikTok's 660px (34.4%).
    expect(safeZoneCheck(ev(box(20, 60, 50, 10)), TIKTOK).level).toBeLessThan(4);
    expect(safeZoneCheck(ev(box(20, 60, 50, 10)), TIKTOK, "3.0.1").level).toBe(4);
    // Left edge at 5%: TikTok keeps 120px (11.1%) clear at each side.
    const c = safeZoneCheck(ev(box(5, 40, 40, 8)), TIKTOK);
    expect(c.evidence).toMatch(/from the left/);
    expect(c.evidence).toMatch(/120px TikTok keeps clear/);
  });
  it("leaves feeds on their own margins", () => {
    expect(safeZoneCheck(ev(box(20, 64, 50, 10)), FEED).evidence).not.toMatch(/1080 × 1920/);
  });
});
