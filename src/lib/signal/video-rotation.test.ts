import { describe, expect, it } from "vitest";
import { displaySize, matchFrameOrientation, pixelAspectOf, rotationOf } from "./video-rotation";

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

describe("matchFrameOrientation", () => {
  it("swaps a landscape size when the decoded frame is portrait", () => {
    expect(matchFrameOrientation({ width: 3413, height: 1920 }, { width: 160, height: 284 })).toEqual({ width: 1920, height: 3413 });
  });
  it("keeps a size that already matches the frame", () => {
    expect(matchFrameOrientation({ width: 1920, height: 3413 }, { width: 160, height: 284 })).toEqual({ width: 1920, height: 3413 });
    expect(matchFrameOrientation({ width: 1920, height: 1080 }, { width: 160, height: 90 })).toEqual({ width: 1920, height: 1080 });
  });
  it("leaves squares and a missing frame alone", () => {
    expect(matchFrameOrientation({ width: 1080, height: 1080 }, { width: 160, height: 284 })).toEqual({ width: 1080, height: 1080 });
    expect(matchFrameOrientation({ width: 1920, height: 1080 }, null)).toEqual({ width: 1920, height: 1080 });
  });
});

describe("non-square pixels", () => {
  it("shows a 1920×1080 file with tall pixels as 9:16, the way browsers report it", () => {
    expect(displaySize({ width: 1920, height: 1080, sample_aspect_ratio: "81:256" })).toEqual({ width: 1920, height: 3413 });
  });
  it("widens wide pixels", () => {
    expect(displaySize({ width: 1440, height: 1080, sample_aspect_ratio: "4:3" })).toEqual({ width: 1920, height: 1080 });
  });
  it("ignores square and meaningless pixel shapes", () => {
    expect(displaySize({ width: 1080, height: 1920, sample_aspect_ratio: "1:1" })).toEqual({ width: 1080, height: 1920 });
    expect(displaySize({ width: 1080, height: 1920, sample_aspect_ratio: "0:1" })).toEqual({ width: 1080, height: 1920 });
    expect(pixelAspectOf({})).toBe(1);
  });
  it("applies the pixel shape before a rotation", () => {
    expect(displaySize({ width: 1440, height: 1080, sample_aspect_ratio: "4:3", tags: { rotate: "90" } })).toEqual({ width: 1080, height: 1920 });
  });
});
