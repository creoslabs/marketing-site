import { describe, expect, it } from "vitest";
import type { Platform } from "@/app/signal/data";
import { guidePolygon, SAFE_ZONE_GUIDES } from "@/app/signal/safe-zone-guides";
import { fixtureEvidence } from "./fixtures";
import { safeZoneCheck } from "./score";
import { specificMeasured } from "./view";
import type { FrameObservation, TextRole } from "./evidence";

// SIG-009: a controlled validation set for the safe-zone GEOMETRY (Signal's arithmetic on boxes it is given). It does not measure how
// accurately text and objects are detected in real frames (OCR / vision): that needs labelled real frames, and is NOT MEASURED here.
//
// Expected levels are worked out by hand from the owner's layouts (app/signal/safe-zone-guides.ts, 1080 x 1920), not from the code:
//   Meta Reels/Stories: top 269px (14.010%), bottom 677px (35.260%, so a box may reach 64.740% down), left 63px (5.833%), right 66px
//   (6.111%), and from 1,151px (59.948%) down the right margin is 230px (21.296%).
//   TikTok: top 240px (12.5%), bottom 660px (34.375%), sides 120px (11.111%), and from 840px (43.75%) down the right margin is 300px
//   (27.778%).
// The level is from the largest shortfall that repeats in two or more sampled frames (config.ts safeZoneLevel): none 4, up to 2 points
// 3, up to 5 points 2, up to 10 points 1, more 0. A shortfall seen in one frame only is a minor risk (level 3 at worst).
const REELS: Platform = "Facebook & Instagram Reels";
const TIKTOK: Platform = "TikTok";

type TextBox = { text: string; role: TextRole; box: { x: number; y: number; w: number; h: number } };
const text = (x: number, y: number, w: number, h: number, role: TextRole = "caption", words = "Shop the kit"): TextBox => ({ text: words, role, box: { x, y, w, h } });
const frame = (t: number, texts: TextBox[], elements: FrameObservation["elements"] = []): FrameObservation =>
  ({ t, description: "fixture", text: texts.map((b) => ({ ...b, sizePct: 3, contrast: "high" as const })), elements, brandVisible: false, productVisible: false }) as FrameObservation;
// The same content in two sampled frames, so it decides the level.
const twice = (texts: TextBox[], elements: FrameObservation["elements"] = []) => [frame(0, texts, elements), frame(1, texts, elements)];
const ev = (frames: FrameObservation[], width = 1080, height = 1920) => {
  const base = fixtureEvidence({ frames });
  return { ...base, file: { ...base.file, width, height } };
};

type Case = { name: string; platform: Platform; frames: FrameObservation[]; level: number; size?: [number, number]; evidence?: RegExp };
const y = (px: number) => (px / 1920) * 100;
const CASES: Case[] = [
  { name: "Meta: completely safe caption", platform: REELS, frames: twice([text(20, 30, 50, 10)]), level: 4 },
  { name: "Meta: clearly unsafe caption at the bottom (23.3 points short)", platform: REELS, frames: twice([text(20, 80, 60, 8)]), level: 0 },
  { name: "Meta: exactly on the top boundary", platform: REELS, frames: twice([text(20, y(269), 50, 5)]), level: 4 },
  { name: "Meta: minor top intersection (1.0 point)", platform: REELS, frames: twice([text(20, 13, 50, 5)]), level: 3 },
  { name: "Meta: significant bottom intersection (3.3 points)", platform: REELS, frames: twice([text(10, 58, 50, 10)]), level: 2 },
  { name: "Meta: left edge 2.8 points short", platform: REELS, frames: twice([text(3, 30, 40, 6)]), level: 2 },
  { name: "Meta: left edge clear at 6%", platform: REELS, frames: twice([text(6, 30, 40, 6)]), level: 4 },
  { name: "Meta: right edge above the step, 1.1 points short", platform: REELS, frames: twice([text(55, 30, 40, 6)]), level: 3 },
  { name: "Meta: right edge above the step, clear", platform: REELS, frames: twice([text(53, 30, 40, 6)]), level: 4 },
  { name: "Meta: beside the buttons below the step (11.3 points)", platform: REELS, frames: twice([text(70, 58, 20, 6)]), level: 0, evidence: /from the right, beside the buttons/ },
  { name: "Meta: same box above the step", platform: REELS, frames: twice([text(70, 30, 20, 6)]), level: 4 },
  { name: "Meta: two elements, a safe caption and an unsafe disclaimer", platform: REELS, frames: twice([text(20, 30, 50, 6, "caption", "it actually makes."), text(10, 90, 80, 3, "legal", "Money back guarantee. T&Cs apply.")]), level: 0, evidence: /^The disclaimer “Money back guarantee\. T&Cs apply\.” sits/ },
  { name: "Meta: decorative text ('other') at the bottom is not key content", platform: REELS, frames: twice([text(20, 90, 60, 5, "other", "pattern")]), level: 4 },
  { name: "Meta: small logo at the bottom", platform: REELS, frames: twice([], [{ kind: "logo", box: { x: 40, y: 92, w: 20, h: 4 }, label: "" }]), level: 0, evidence: /^The logo sits/ },
  { name: "Meta: a product filling the frame is not a placement problem", platform: REELS, frames: twice([], [{ kind: "product", box: { x: 0, y: 0, w: 100, h: 100 }, label: "" }]), level: 4 },
  { name: "Meta: call to action at the bottom", platform: REELS, frames: twice([text(30, 75, 40, 6, "cta", "Shop now")]), level: 0, evidence: /^The call to action “Shop now” sits/ },
  { name: "Meta: unsafe in one sampled frame only is a minor risk", platform: REELS, frames: [frame(0, [text(20, 80, 60, 8)]), frame(1, [text(20, 30, 50, 8)])], level: 3, evidence: /single sampled frame only/ },
  { name: "Meta: text entering the unsafe area and staying", platform: REELS, frames: [frame(0, [text(20, 30, 60, 8)]), frame(1, [text(20, 80, 60, 8)]), frame(2, [text(20, 80, 60, 8)])], level: 0 },
  { name: "TikTok: deeper bottom margin (4.4 points)", platform: TIKTOK, frames: twice([text(20, 60, 50, 10)]), level: 2 },
  { name: "TikTok: left edge 1.1 points short", platform: TIKTOK, frames: twice([text(10, 30, 40, 6)]), level: 3 },
  { name: "TikTok: left edge clear at 12%", platform: TIKTOK, frames: twice([text(12, 30, 40, 6)]), level: 4 },
  { name: "TikTok: beside the buttons below 840px (7.8 points)", platform: TIKTOK, frames: twice([text(60, 45, 20, 5)]), level: 1 },
  { name: "TikTok: same box above 840px", platform: TIKTOK, frames: twice([text(60, 30, 20, 5)]), level: 4 },
  { name: "Scaling: 720 x 1280 source gives the same result", platform: REELS, frames: twice([text(10, 58, 50, 10)]), level: 2, size: [720, 1280] },
  { name: "Scaling: 2160 x 3840 source gives the same result", platform: REELS, frames: twice([text(10, 58, 50, 10)]), level: 2, size: [2160, 3840] },
  { name: "Aspect: a 4:5 file on Reels is measured in its own frame (no official letterbox rule)", platform: REELS, frames: twice([text(20, 80, 60, 8)]), level: 0, size: [1080, 1350] },
];

describe("SIG-009 safe-zone geometry: controlled validation set (synthetic geometry, not detection accuracy)", () => {
  for (const c of CASES) {
    it(c.name, () => {
      const result = safeZoneCheck(ev(c.frames, c.size?.[0], c.size?.[1]), c.platform);
      expect(result.level).toBe(c.level);
      if (c.evidence) expect(result.evidence).toMatch(c.evidence);
    });
  }
  it("classifies every case correctly: precision and recall on the synthetic set", () => {
    let tp = 0, fp = 0, tn = 0, fn = 0;
    for (const c of CASES) {
      const flagged = (safeZoneCheck(ev(c.frames, c.size?.[0], c.size?.[1]), c.platform).level ?? 4) < 4;
      const expected = c.level < 4;
      if (flagged && expected) tp++;
      else if (flagged && !expected) fp++;
      else if (!flagged && !expected) tn++;
      else fn++;
    }
    expect(CASES.length).toBeGreaterThanOrEqual(20);
    expect({ fp, fn }).toEqual({ fp: 0, fn: 0 });
    console.info(`SIG-009 synthetic geometry: n=${CASES.length} TP=${tp} FP=${fp} TN=${tn} FN=${fn} precision=${(tp / (tp + fp)).toFixed(2)} recall=${(tp / (tp + fn)).toFixed(2)}`);
  });
});

describe("SIG-009 the overlay a person sees and the calculation agree", () => {
  // The overlay is drawn from guidePolygon(SAFE_ZONE_GUIDES[id]); the check measures against the same SAFE_ZONE_GUIDES. Content placed
  // exactly on each drawn edge passes; half a point outside it is flagged.
  const poly = guidePolygon(SAFE_ZONE_GUIDES.meta);
  const [topLeft, , , stepCorner, bottomRight] = poly;
  it("top-left corner of the drawn safe area", () => {
    expect(safeZoneCheck(ev(twice([text(topLeft[0], topLeft[1], 10, 5)])), REELS).level).toBe(4);
    expect(safeZoneCheck(ev(twice([text(topLeft[0] - 0.5, topLeft[1], 10, 5)])), REELS).level).toBeLessThan(4);
    expect(safeZoneCheck(ev(twice([text(topLeft[0], topLeft[1] - 0.5, 10, 5)])), REELS).level).toBeLessThan(4);
  });
  it("bottom edge of the drawn safe area", () => {
    expect(safeZoneCheck(ev(twice([text(20, bottomRight[1] - 5, 30, 5)])), REELS).level).toBe(4);
    expect(safeZoneCheck(ev(twice([text(20, bottomRight[1] - 4.5, 30, 5)])), REELS).level).toBeLessThan(4);
  });
  it("the button column's edge below the step", () => {
    expect(safeZoneCheck(ev(twice([text(stepCorner[0] - 10, stepCorner[1] + 1, 10, 3)])), REELS).level).toBe(4);
    expect(safeZoneCheck(ev(twice([text(stepCorner[0] - 9.5, stepCorner[1] + 1, 10, 3)])), REELS).level).toBeLessThan(4);
  });
});

describe("SIG-003/009 the corrective instruction names the element the measurement found", () => {
  it("a disclaimer and a caption in the same frame cannot be confused", () => {
    const check = safeZoneCheck(ev(twice([text(20, 30, 50, 6, "caption", "it actually makes."), text(10, 90, 80, 3, "legal", "Money back guarantee. T&Cs apply.")])), REELS);
    const rec = specificMeasured({ id: "m-framing_safe_zones-safe_zone", title: "Move key content inside the safe zone", edit: "", problem: check.evidence, evidence: ["On-screen text at 0:00: “it actually makes.”", "On-screen text at 0:00: “Money back guarantee. T&Cs apply.”"], timestamps: [0], placements: ["Facebook & Instagram Reels"] });
    expect(`${rec?.title} ${rec?.edit}`).not.toMatch(/it actually makes/);
    expect(rec?.title).toBe("Move the disclaimer inside the safe zone");
    expect(rec?.edit).toMatch(/^Move the disclaimer “Money back guarantee\. T&Cs apply\.” at 0:00 up .*keeping its wording complete and legible\.$/);
  });
});
