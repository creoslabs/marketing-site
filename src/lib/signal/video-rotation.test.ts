import { describe, expect, it } from "vitest";
import { displaySize, rotationOf } from "./video-rotation";

describe("displaySize", () => {
  it("keeps an unrotated video as stored", () => {
    expect(displaySize({ width: 1080, height: 1920 })).toEqual({ width: 1080, height: 1920 });
  });
  it("swaps a quarter-turn from the display matrix (newer ffprobe)", () => {
    expect(displaySize({ width: 3413, height: 1920, side_data_list: [{ rotation: -90 }] })).toEqual({ width: 1920, height: 3413 });
  });
  it("swaps a quarter-turn from the rotate tag (older ffprobe)", () => {
    expect(displaySize({ width: 3413, height: 1920, tags: { rotate: "90" } })).toEqual({ width: 1920, height: 3413 });
    expect(displaySize({ width: 3413, height: 1920, tags: { rotate: "270" } })).toEqual({ width: 1920, height: 3413 });
  });
  it("does not swap a half turn", () => {
    expect(displaySize({ width: 1920, height: 1080, tags: { rotate: "180" } })).toEqual({ width: 1920, height: 1080 });
    expect(rotationOf({ side_data_list: [{ rotation: -180 }] })).toBe(180);
  });
});
