import { describe, expect, it } from "vitest";
import { DURATION_THRESHOLDS, type Platform } from "@/app/signal/data";
import { durationLevel } from "./config";
import { durationAdvice } from "./duration-advice";

// SIG-033: every boundary the audit named, for each placement alone and in the combinations Signal offers. The trigger is the scored
// level (unchanged: level 2 or below, and YouTube Shorts beyond the 60 seconds its feed plays); what is tested is what the advice says.

const STORIES: Platform = "Facebook & Instagram Stories";
const REELS: Platform = "Facebook & Instagram Reels";
const TIKTOK: Platform = "TikTok";
const SHORTS: Platform = "YouTube Shorts";
const DURATIONS = [6, 10, 14, 15, 16, 30, 33, 34, 35, 45, 48, 59, 60, 61, 62, 75, 90, 120];
const SETS: Record<string, Platform[]> = { stories: [STORIES], reels: [REELS], tiktok: [TIKTOK], shorts: [SHORTS], "meta only": [STORIES, REELS], "tiktok only": [TIKTOK], "youtube only": [SHORTS], "all four": [STORIES, REELS, TIKTOK, SHORTS] };

// Which placements the length check falls short on (the scoring rule, unchanged).
const shortOn = (placements: Platform[], d: number) =>
  placements.filter((p) => {
    const t = DURATION_THRESHOLDS[p];
    return durationLevel(d, t.passSeconds, t.partialSeconds) <= 2 || (p === SHORTS && d > 60);
  });

describe("duration advice at every boundary", () => {
  for (const [name, set] of Object.entries(SETS)) {
    for (const d of DURATIONS) {
      it(`${name}, ${d} seconds`, () => {
        const hits = shortOn(set, d);
        const a = durationAdvice(hits, d);
        if (hits.length === 0) {
          expect(a).toBeNull();
          return;
        }
        expect(a).not.toBeNull();
        // Attributed to exactly the placements that fell short, each with its own figure, never one placement's figure for all.
        expect(new Set(a!.placements)).toEqual(new Set(hits));
        for (const p of hits) expect(a!.problem).toContain(`${DURATION_THRESHOLDS[p].passSeconds} seconds or less`);
        const shortest = Math.min(...hits.map((p) => DURATION_THRESHOLDS[p].passSeconds));
        expect(a!.title).toMatch(new RegExp(`^Cut a ${shortest}-second version for `));
        expect(shortest).toBeLessThan(d);
        // Signal's figures are guidance, said as such; platform behaviour only where it applies.
        expect(a!.problem).toMatch(/Signal's length guideline \(its own, not a platform rule\)/);
        expect(a!.problem).not.toMatch(/\brequire/i);
        if (/Shorts plays only/.test(a!.problem)) expect(d).toBeGreaterThan(60);
      });
    }
  }
});

describe("no jump at 60 and 61 seconds", () => {
  it("gives the same targets either side of the boundary", () => {
    const at = (d: number) => durationAdvice([STORIES, REELS, TIKTOK, SHORTS], d)!;
    expect(at(60).title).toBe(at(61).title);
    expect(at(48).title).toBe(at(75).title);
    expect(at(61).problem).toContain("Shorts plays only the first 60 seconds");
    expect(at(60).problem).not.toContain("Shorts plays only");
  });
  it("never targets a length at or above the creative's own", () => {
    expect(durationAdvice([STORIES], 15)).toBeNull();
    expect(durationAdvice([REELS], 30)).toBeNull();
  });
  it("a TikTok-only reason is never given to Meta or YouTube", () => {
    const a = durationAdvice([TIKTOK], 34)!;
    expect(a.placements).toEqual([TIKTOK]);
    expect(a.problem).not.toMatch(/Meta|YouTube/);
  });
});

describe("pace advice never repeats the length advice", async () => {
  const { WHOLE_LENGTH } = await import("./recommendations");
  it("recognises an instruction to shorten the whole ad", () => {
    for (const t of ["Cut the ad to 30 seconds.", "Shorten the overall runtime.", "Reduce the video's length by a third.", "Trim the whole edit down.", "Cut a shorter version for Stories."]) expect(WHOLE_LENGTH.test(t), t).toBe(true);
  });
  it("keeps advice about pace inside the ad", () => {
    for (const t of ["Tighten the pause before the reveal.", "Trim the repeated reaction shots at 0:16.", "Cut the second product spin."]) expect(WHOLE_LENGTH.test(t), t).toBe(false);
  });
});

describe("the cut names what this creative must keep (17 Dec audit: one generic instruction on 14 of 15 videos)", () => {
  it("names the moments the evidence has, with their times", () => {
    const a = durationAdvice(["TikTok"], 45, { hook: 0, product: 19, message: 13, cta: 41 })!;
    expect(a.edit).toMatch(/keeping the opening hook \(at 0:00\), the product's first appearance \(at 0:19\), the main message \(at 0:13\) and the call to action \(at 0:41\)/);
  });
  it("never tells the editor to keep a call to action the creative does not have", () => {
    const a = durationAdvice(["TikTok"], 45, { hook: 1, product: 5, message: null, cta: null })!;
    expect(a.edit).not.toMatch(/call to action/);
  });
  it("keeps the general wording when no moments are known", () => {
    expect(durationAdvice(["TikTok"], 45)!.edit).toMatch(/the opening hook, the core message and the closing call to action/);
  });
});
