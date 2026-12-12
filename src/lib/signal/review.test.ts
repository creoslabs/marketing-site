import { describe, expect, it } from "vitest";
import { normaliseStatus, validateTransition } from "./review";
import { isCompleteReview } from "./portfolio";

describe("status", () => {
  it("reads every older value as what it means now", () => {
    expect(normaliseStatus("approved_for_testing")).toBe("analysis_complete");
    expect(normaliseStatus("analysis_complete")).toBe("analysis_complete");
    // The old default only meant the AI had finished.
    for (const old of ["assessment_complete", "revision_required", "awaiting_revised", "ready_for_review", "uploaded", "analysing", "archived"]) expect(normaliseStatus(old)).toBe("in_progress");
    expect(normaliseStatus(null)).toBe("in_progress");
    expect(normaliseStatus("something else")).toBe("in_progress");
  });

  it("lets anyone who can change a creative mark it complete or reopen it, and nobody else", () => {
    expect(validateTransition("in_progress", "analysis_complete", "member")).toEqual({ ok: true });
    expect(validateTransition("analysis_complete", "in_progress", "member")).toEqual({ ok: true });
    expect(validateTransition("in_progress", "analysis_complete", "viewer").ok).toBe(false);
    expect(validateTransition("in_progress", "in_progress", "owner").ok).toBe(false);
  });

  it("counts only a person marking an analysis complete, not a reopening", () => {
    const e = (kind: string, from: string | null, to: string | null) => ({ assetId: "a", actorId: null, kind, from, to, createdAt: "2026-12-01T00:00:00Z" });
    expect(isCompleteReview(e("status", "in_progress", "analysis_complete"))).toBe(true);
    expect(isCompleteReview(e("approval", "ready_for_review", "approved_for_testing"))).toBe(true);
    expect(isCompleteReview(e("status", "analysis_complete", "in_progress"))).toBe(false);
    expect(isCompleteReview(e("status", "assessment_complete", "ready_for_review"))).toBe(false);
  });
});
