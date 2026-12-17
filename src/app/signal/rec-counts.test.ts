import { describe, expect, it } from "vitest";
import { recCountText, recCounts, type Recommendation } from "./presentation";

// One count for every surface (17 Dec audit: "6 recommended changes" over 4 changes and 2 optional refinements; "7" over 6 and 1).
const rec = (id: string, over: Partial<Recommendation> = {}) => ({ id, kind: "edit", optional: false, placements: [], ...over }) as Recommendation;

describe("recommendation counts", () => {
  it("never counts an optional refinement as a recommended change", () => {
    const c = recCounts([rec("a"), rec("b"), rec("c"), rec("d"), rec("e", { optional: true }), rec("f", { optional: true })]);
    expect(c).toMatchObject({ changes: 4, optional: 2, total: 6 });
    expect(recCountText(c)).toBe("4 recommended changes · 2 optional");
  });
  it("counts a recommendation once however many placements it names", () => {
    const c = recCounts([rec("a", { placements: ["TikTok", "Facebook & Instagram Reels", "YouTube Shorts"] as never }), rec("b", { placements: ["TikTok"] as never })]);
    expect(c.changes).toBe(2);
  });
  it("counts the same recommendation listed twice once", () => {
    expect(recCounts([rec("a"), rec("a"), rec("b", { optional: true })])).toMatchObject({ changes: 1, optional: 1 });
  });
  it("splits technical and creative changes, optional ones apart", () => {
    const c = recCounts([rec("t", { kind: "technical" }), rec("t2", { kind: "technical", optional: true }), rec("c"), rec("top", { kind: "top" })]);
    expect(c).toMatchObject({ changes: 3, technical: 1, creative: 2, optional: 1 });
  });
  it("words one and none correctly", () => {
    expect(recCountText({ changes: 1, optional: 0 })).toBe("1 recommended change");
    expect(recCountText({ changes: 0, optional: 3 })).toBe("0 recommended changes · 3 optional");
    expect(recCountText({ changes: 2, optional: 0 }, "creative change is", "creative changes are")).toBe("2 creative changes are");
  });
});
