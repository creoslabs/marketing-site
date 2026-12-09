import { describe, expect, it } from "vitest";
import { revisionLine } from "./revision-line";
import type { VersionStep } from "../../live-data";

const step = (id: string, score: number | null, current = false): VersionStep => ({ id, filename: `${id}.mp4`, score, postedAt: "Dec 6", current });

describe("revisionLine", () => {
  it("says nothing for a creative with one version", () => {
    expect(revisionLine([step("a", 80, true)])).toBeNull();
  });

  it("reports an increase against the previous version, not the first", () => {
    expect(revisionLine([step("a", 60), step("b", 71), step("c", 87, true)])).toBe("Version 3 of 3 · up 16 points from the previous version (71 to 87)");
  });

  it("reports a decrease, and a single point in the singular", () => {
    expect(revisionLine([step("a", 80), step("b", 79, true)])).toBe("Version 2 of 2 · down 1 point from the previous version (80 to 79)");
  });

  it("says there was no change when the scores match", () => {
    expect(revisionLine([step("a", 80), step("b", 80, true)])).toBe("Version 2 of 2 · no change in readiness from the previous version");
  });

  it("never treats a missing score as zero", () => {
    expect(revisionLine([step("a", null), step("b", 80, true)])).toBe("Version 2 of 2");
    expect(revisionLine([step("a", 80), step("b", null, true)])).toBe("Version 2 of 2");
  });

  it("shows only the position on the original of a longer trail", () => {
    expect(revisionLine([step("a", 60, true), step("b", 71)])).toBe("Version 1 of 2");
  });
});
