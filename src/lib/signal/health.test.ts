import { describe, expect, it } from "vitest";
import { isFailureSpike, SPIKE_MIN_FAILED } from "./health";

describe("isFailureSpike", () => {
  it("is quiet when nothing ran", () => {
    expect(isFailureSpike({ runs: 0, failed: 0 })).toBe(false);
  });
  it("ignores one or two bad files among many runs", () => {
    expect(isFailureSpike({ runs: 20, failed: SPIKE_MIN_FAILED - 1 })).toBe(false);
  });
  it("ignores a few failures that are a small share of a busy hour", () => {
    expect(isFailureSpike({ runs: 30, failed: 4 })).toBe(false);
  });
  it("raises when failures are many and a large share of the runs", () => {
    expect(isFailureSpike({ runs: 5, failed: 3 })).toBe(true);
    expect(isFailureSpike({ runs: 3, failed: 3 })).toBe(true);
  });
});
