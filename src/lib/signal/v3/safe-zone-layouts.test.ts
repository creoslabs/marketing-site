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
  it("passes content inside Meta's safe zone that 3.0.1's 35% bottom margin failed", () => {
    // Bottom edge at 74% of the height: 26% clear, inside Meta's 450px (23.4%), outside the old 35%.
    const e = ev(box(20, 64, 50, 10));
    expect(safeZoneCheck(e, REELS).level).toBe(4);
    expect(safeZoneCheck(e, STORIES).level).toBe(4);
    expect(safeZoneCheck(e, REELS, "3.0.1").level).toBeLessThan(4);
  });
  it("flags content beside Meta's button column below the step, naming the button margin", () => {
    // Right edge at 95% (54px clear) from 65% to 72% down: inside the 35px side margin, but below the step it needs 100px.
    const c = safeZoneCheck(ev(box(60, 65, 35, 7)), REELS);
    expect(c.level).toBeLessThan(4);
    expect(c.evidence).toMatch(/from the right, beside the buttons/);
    expect(c.evidence).toMatch(/inside the 100px Meta Reels keeps clear/);
    expect(c.evidence).toMatch(/The Meta Reels safe zone keeps 220px at the top, 450px at the bottom, 35px at each side and 100px beside the buttons clear/);
  });
  it("passes the same content above Meta's step, where only 35px is kept clear on the right", () => {
    expect(safeZoneCheck(ev(box(60, 30, 35, 7)), REELS).level).toBe(4);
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
