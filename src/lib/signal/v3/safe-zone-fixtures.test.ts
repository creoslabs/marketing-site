import { describe, expect, it } from "vitest";
import type { Platform } from "@/app/signal/data";
import { type FrameObservation } from "./evidence";
import { fixtureEvidence } from "./fixtures";
import { safeZoneCheck } from "./score";

// Controlled safe-zone fixtures (17 Dec audit: every assessed placement showed "Review", so the check must be shown to tell a compliant
// creative from a non-compliant one). Expected outcomes are defined from the placements' published layouts (safe-zone-guides.ts), in
// percentages of a 9:16 screen, not from the code's output: the bottom ~35% of Meta Stories/Reels and ~34% of TikTok are interface,
// TikTok keeps 11% clear at each side, and the button column on the right of the lower half is interface on every placement.
type Txt = FrameObservation["text"][number];
const frame = (t: number, text: Txt[], elements: FrameObservation["elements"] = []): FrameObservation => ({ t, description: "A frame.", text, elements, brandVisible: false, productVisible: false });
const txt = (role: Txt["role"], text: string, x: number, y: number, w: number, h: number): Txt => ({ text, role, box: { x, y, w, h }, sizePct: h, contrast: "high" });
const run = (p: Platform, frames: FrameObservation[], size = { width: 1080, height: 1920 }) => safeZoneCheck(fixtureEvidence({ frames, file: { ...fixtureEvidence().file, ...size } }), p);
const PLACEMENTS: Platform[] = ["Facebook & Instagram Stories", "Facebook & Instagram Reels", "TikTok"];
const twice = (text: Txt[]) => [frame(1, text), frame(2, text), frame(3, text)];

describe.each(PLACEMENTS)("safe zones on %s", (p) => {
  it("passes a compliant creative: headline, CTA and disclaimer in the middle of the screen", () => {
    const c = run(p, twice([txt("headline", "Brighter in one week", 15, 20, 60, 6), txt("cta", "Shop now", 20, 55, 40, 5), txt("legal", "Results may vary.", 15, 60, 50, 2)]));
    expect(c.level).toBe(4);
  });
  it("does not penalise decorative text under the interface", () => {
    const c = run(p, twice([txt("headline", "Brighter in one week", 15, 20, 60, 6), txt("other", "★ ★ ★", 40, 92, 20, 3), txt("label", "pattern", 5, 95, 10, 2)]));
    expect(c.level).toBe(4);
  });
  it("finds a call to action under the bottom interface on every frame", () => {
    const c = run(p, twice([txt("cta", "Shop now", 20, 88, 60, 6)]));
    expect(c.level).toBeLessThanOrEqual(2);
    expect(c.evidence).toMatch(/call to action/);
  });
  it("treats a shortfall seen in one frame only as a minor risk", () => {
    const c = run(p, [frame(1, [txt("headline", "Brighter", 10, 20, 60, 6)]), frame(2, [txt("cta", "Shop now", 20, 88, 60, 6)]), frame(3, [txt("headline", "Brighter", 10, 20, 60, 6)])]);
    expect(c.level).toBeGreaterThanOrEqual(3);
  });
  it("names every affected element, most important first", () => {
    const c = run(p, twice([txt("caption", "so good", 30, 90, 40, 4), txt("legal", "Terms apply.", 10, 93, 80, 3), txt("cta", "Shop now", 20, 85, 40, 5)]));
    expect(c.evidence).toMatch(/most important first: the disclaimer[^;]*; the call to action[^;]*; the caption/);
  });
  it("judges positions as shares of the screen, whatever its resolution", () => {
    const at = (size: { width: number; height: number }) => run(p, twice([txt("cta", "Shop now", 20, 88, 60, 6)]), size).level;
    expect(at({ width: 720, height: 1280 })).toBe(at({ width: 1080, height: 1920 }));
  });
});
