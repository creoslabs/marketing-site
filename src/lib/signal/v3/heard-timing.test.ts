import { describe, expect, it } from "vitest";
import { evidenceExtrasOf, segmentAt } from "./view";

// When something was heard, never more precise than the evidence, and never the line before the one that says it.
const LABELS = { cta: "Call to action", firstBrand: "Brand" };
const segments = [
  { start: 45, end: 49, text: "It honestly made my teeth look brighter." },
  { start: 49, end: 53, text: "I've been using it for two weeks now." },
  { start: 53, end: 57.5, text: "Use code SMILE at checkout for twenty percent off." },
];
const evidence = (moments: Record<string, { frameT?: number | null; speechAt?: number | null; what?: string }>, extra: Record<string, unknown> = {}) => ({ speech: { status: "transcribed", segments, ...extra }, moments, understanding: { brandName: "HiSmile", offeringLabel: "whitening strips" } });

describe("transcript timing", () => {
  it("puts a phrase that begins exactly at a boundary in the line that starts there", () => {
    expect(segmentAt(segments, 53)).toBe(2);
    expect(segmentAt(segments, 52.5)).toBe(1);
    expect(segmentAt(segments, 57.5)).toBe(2);
  });

  it("moves a spoken CTA attributed to the line before to the line that says it", () => {
    const { moments } = evidenceExtrasOf(evidence({ cta: { speechAt: 49, what: "Says “use code SMILE at checkout”" } }), LABELS);
    const cta = moments!.find((m) => m.key === "cta")!;
    expect(cta.heardAt).toBe(53);
    expect(cta.heardWithin).toEqual({ start: 53, end: 57.5 });
    expect(cta.heardBasis).toBe("line");
  });

  it("times the phrase by its first word when word timing exists, and says so", () => {
    const words = [{ start: 53.4, end: 53.6, word: "Use" }, { start: 53.6, end: 53.8, word: "code" }];
    const { moments } = evidenceExtrasOf(evidence({ cta: { speechAt: 49, what: "Says “use code SMILE”" } }, { words }), LABELS);
    const cta = moments!.find((m) => m.key === "cta")!;
    expect(cta.heardAt).toBe(53.4);
    expect(cta.heardWithin).toBeNull();
    expect(cta.heardBasis).toBe("word");
  });

  it("keeps the line when the words do not point elsewhere, a phrase spanning two lines stays with the first", () => {
    const { moments } = evidenceExtrasOf(evidence({ firstProduct: { speechAt: 49, what: "Says they have been using it for two weeks, which runs into the next line" } }), { ...LABELS, firstProduct: "Product" });
    expect(moments!.find((m) => m.key === "firstProduct")!.heardAt).toBe(49);
  });

  it("reports nothing heard without audio or speech, and a visual-only moment as seen only", () => {
    const silent = evidenceExtrasOf({ speech: { status: "no_speech" }, moments: { cta: { frameT: 54, speechAt: null, what: "End card reading Shop now" } } }, LABELS);
    const cta = silent.moments!.find((m) => m.key === "cta")!;
    expect(cta.heardAt).toBeNull();
    expect(cta.seenAt).toBe(54);
  });
});
