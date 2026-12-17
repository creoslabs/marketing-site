import { describe, expect, it } from "vitest";
import type { Platform } from "@/app/signal/data";
import { fixtureEvidence } from "./fixtures";
import { elementName, type FrameObservation } from "./evidence";
import { safeZoneCheck } from "./score";
import { specificMeasured } from "./view";

// SIG-020 (owner decision 17 Dec): every element under the interface, most important first, in one recommendation. The level (the
// score) is unchanged: it is still decided by the largest recurring shortfall.

const STORIES: Platform = "Facebook & Instagram Stories";
type Txt = FrameObservation["text"][number];
type El = FrameObservation["elements"][number];
const frame = (t: number, text: Txt[], elements: El[] = []): FrameObservation => ({ t, description: "A frame.", text, elements, brandVisible: false, productVisible: false });
const legal = (y: number): Txt => ({ text: "Results may vary. Terms apply.", role: "legal", box: { x: 10, y, w: 80, h: 3 }, sizePct: 2, contrast: "medium" });
const caption = (y: number): Txt => ({ text: "so good", role: "caption", box: { x: 30, y, w: 40, h: 4 }, sizePct: 4, contrast: "high" });
const product = (y: number): El => ({ kind: "product", box: { x: 35, y, w: 30, h: 10 }, label: "purple product box held upside down" });

function check(frames: FrameObservation[]) {
  const e = fixtureEvidence({ frames, file: { ...fixtureEvidence().file, width: 1080, height: 1920 } });
  return safeZoneCheck(e, STORIES);
}
const rec = (evidence: string) => specificMeasured({ id: "v3-m-framing_safe_zones-safe_zone", title: "", edit: "", evidence: [], timestamps: [10], placements: [STORIES], problem: evidence });

describe("safe zones name what matters most", () => {
  it("lists a disclosure before a product and a caption, and moves them together", () => {
    const c = check([frame(10, [legal(93), caption(90)], [product(85)]), frame(11, [legal(93), caption(90)], [product(85)])]);
    expect(c.evidence).toMatch(/Under the interface, most important first: the disclaimer “Results may vary\. Terms apply\.” \(bottom at 0:10\); the purple product box \(bottom at 0:10\); the caption/);
    const r = rec(c.evidence)!;
    expect(r.title).toBe("Move the disclaimer and the purple product box above the bottom interface");
    expect(r.edit).toMatch(/keeping the disclaimer's wording complete and legible/);
    expect(r.edit).toMatch(/positions are estimated/);
    expect(r.title).not.toMatch(/upside/);
  });
  it("keeps the level the deciding shortfall gives, whatever else is listed", () => {
    const both = check([frame(10, [legal(93)], [product(85)]), frame(11, [legal(93)], [product(85)])]);
    const legalAlone = check([frame(10, [legal(93)]), frame(11, [legal(93)])]);
    const productAlone = check([frame(10, [], [product(85)]), frame(11, [], [product(85)])]);
    expect(both.level).toBe(Math.min(legalAlone.level!, productAlone.level!));
  });
  it("a single element keeps the single-element wording", () => {
    const c = check([frame(10, [legal(93)]), frame(11, [legal(93)])]);
    expect(c.evidence).not.toMatch(/most important first/);
  });
  it("negative control: content inside the safe zone gives no warning", () => {
    const c = check([frame(10, [{ ...caption(40) }], [product(30)]), frame(11, [caption(40)], [product(30)])]);
    expect(c.level).toBe(4);
    expect(c.evidence).not.toMatch(/Under the interface/);
  });
  it("names an element by what it is, not what it is doing", () => {
    expect(elementName("purple product box held upside down")).toBe("purple product box");
    expect(elementName("hismile boxes stacked")).toBe("hismile boxes");
    expect(elementName("can on the counter")).toBe("can");
    expect(elementName("whitening strips box")).toBe("whitening strips box");
  });
});

describe("text the reading could not read", () => {
  it("is named, not quoted", () => {
    const placeholder: Txt = { text: "[small legal disclaimer text, illegible in full]", role: "legal", box: { x: 10, y: 93, w: 80, h: 3 }, sizePct: 2, contrast: "low" };
    const c = check([frame(10, [placeholder, caption(90)]), frame(11, [placeholder, caption(90)])]);
    expect(c.evidence).not.toMatch(/“\[/);
    expect(c.evidence).toMatch(/the disclaimer \(bottom at 0:10\)/);
  });
});

describe("the frame a safe-zone recommendation points to (17 Dec audit)", () => {
  it("is the most important element's frame, not the deepest shortfall's", () => {
    // A caption at 0:02 sits deeper in the interface than a disclaimer at 0:37; the recommendation names the disclaimer first, so it opens at 0:37.
    const c = check([frame(2, [caption(97)]), frame(3, [caption(97)]), frame(37, [legal(92)]), frame(38, [legal(92)])]);
    expect(c.evidence).toMatch(/most important first: the disclaimer/);
    expect(c.evidenceIds[0]).toBe("F@37");
    expect(c.evidenceIds).toContain("F@2");
  });
  it("keeps the level the deciding shortfall gives", () => {
    const deep = check([frame(2, [caption(97)]), frame(3, [caption(97)])]);
    const both = check([frame(2, [caption(97)]), frame(3, [caption(97)]), frame(37, [legal(92)]), frame(38, [legal(92)])]);
    expect(both.level).toBe(deep.level);
  });
});
