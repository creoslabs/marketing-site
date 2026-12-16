import { describe, expect, it } from "vitest";
import { specificMeasured } from "./view";

// Measured findings name the element, the moment and the placements their own evidence recorded, and nothing it did not.
describe("specific measured instructions", () => {
  const base = { title: "Move key content inside the safe zone", edit: "Move the affected text, logo or product inward so it sits inside the placement's safe zone; the evidence names the tightest moment and edge." };

  it("names the call to action, its moment and the placement for a safe-zone finding", () => {
    const s = specificMeasured({ ...base, id: "m-framing_safe_zones-safe_zone", evidence: ["On-screen text at 0:53: “Shop now at hismile.com”"], timestamps: [53], placements: ["Instagram Stories"] });
    expect(s).toEqual({ title: "Move the call to action inside the safe zone", edit: "Move the call to action “Shop now at hismile.com” at 0:53 up and inward so it sits inside the Instagram Stories safe zone, clear of the placement's interface." });
  });

  it("falls back to the moment alone, and to the stored instruction when there is no evidence", () => {
    expect(specificMeasured({ ...base, id: "m-framing_safe_zones-safe_zone", evidence: [], timestamps: [12], placements: [] })?.edit).toBe("Move the text, logo or product at 0:12 up and inward so it sits inside the safe zone, clear of the placement's interface.");
    expect(specificMeasured({ ...base, id: "m-framing_safe_zones-safe_zone", evidence: [], timestamps: [], placements: [] })).toBeNull();
  });

  it("says where the hook and message currently arrive, and which placements need a shorter cut", () => {
    expect(specificMeasured({ ...base, id: "m-opening_window-hook_timing", evidence: [], timestamps: [4], placements: ["TikTok"] })?.title).toBe("Bring the hook at 0:04 into the opening");
    expect(specificMeasured({ ...base, id: "m-opening_window-message_timing", evidence: [], timestamps: [9], placements: [] })?.edit).toMatch(/^The main message first appears at 0:09\./);
    // Placements are listed beside the instruction; a sentence ending on them read ",." once the list was taken out.
    expect(specificMeasured({ ...base, id: "m-opening_window-message_timing", evidence: [], timestamps: [9], placements: ["Meta Stories"] })?.edit).toBe("The main message first appears at 0:09. State it in the opening seconds, on screen or in the first spoken line.");
    expect(specificMeasured({ ...base, id: "m-pacing_duration-duration", evidence: [], timestamps: [], placements: ["Instagram Stories", "Facebook Stories"] })?.title).toBe("Cut a shorter version");
  });

  it("reads the measurement from the finding's problem as well as its evidence (live, second check)", () => {
    expect(specificMeasured({ ...base, id: "m-pacing_duration-duration", problem: "1:18; Signal's guideline for Meta Stories is 15s or less, and up to 60s is workable.", evidence: ["the file measurements"], timestamps: [], placements: ["Meta Stories"] })?.title).toBe("Cut a version of 60 seconds or less");
    expect(specificMeasured({ ...base, id: "m-framing_safe_zones-safe_zone", problem: "Closest key content is 3% from the bottom (frame at 0:00), 32 points inside the 35% margin.", evidence: ["Frame at 0:00: Close-up of an older woman holding a purple product."], timestamps: [0], placements: ["Meta Stories"] })?.title).toBe("Move content clear of the bottom interface margin");
  });

  // From the live 984539801068114 and 809976442137003 reports.
  it("cuts to the length the evidence names, and names the on-screen words or the edge a frame recorded", () => {
    expect(specificMeasured({ ...base, id: "m-pacing_duration-duration", evidence: ["1:18; Signal's guideline for Meta Stories is 15s or less, and up to 60s is workable."], timestamps: [], placements: ["Meta Stories", "Meta", "TikTok"] })).toEqual({
      title: "Cut a version of 60 seconds or less",
      edit: "The creative runs 1:18; Meta Stories works best at 15 seconds or less, and up to 60 is workable. Cut a version of 60 seconds or less by shortening the middle, keeping the opening hook, the core message and the closing call to action.",
    });
    const at53 = specificMeasured({ ...base, id: "m-framing_safe_zones-safe_zone", evidence: ["Closest key content is 10% from the bottom (frame at 0:53), 25 points inside the 35% margin.", "Frame at 0:53: Extreme close-up of a patient's mouth, text overlay reads 'I recommend trying'."], timestamps: [53], placements: ["Meta Stories"] });
    expect(at53?.title).toBe("Move “I recommend trying” inside the safe zone");
    expect(at53?.edit).toMatch(/^Move the on-screen text “I recommend trying” at 0:53 up and inward/);
    const edge = specificMeasured({ ...base, id: "m-framing_safe_zones-safe_zone", evidence: ["Closest key content is 3% from the bottom (frame at 0:00), 32 points inside the 35% margin.", "Frame at 0:00: Close-up of an older woman holding a purple product."], timestamps: [0], placements: ["Meta Stories"] });
    expect(edge?.title).toBe("Move content clear of the bottom interface margin");
    expect(edge?.edit).toBe("Move the content closest to the bottom edge at 0:00 up so it sits inside the Meta Stories safe zone, clear of the placement's interface.");
  });
});

describe("measured safe-zone findings from the layouts (3.0.2)", () => {
  const base = { title: "Move key content inside the safe zone", edit: "Move the affected text, logo or product inward so it sits inside the placement's safe zone; the evidence names the tightest moment and edge." };
  it("reads pixel distances and names the button column", () => {
    const s = specificMeasured({ ...base, id: "m-framing_safe_zones-safe_zone", problem: "The logo sits 54px from the right, beside the buttons at 0:21, inside the 230px Meta Reels keeps clear there.", evidence: ["Frame at 0:21: A logo in the lower right."], timestamps: [21], placements: ["Meta"] });
    // The measurement names the logo, so the edit moves the logo (SIG-003), still to the left, clear of the buttons.
    expect(s?.title).toBe("Move the logo clear of the button column");
    expect(s?.edit).toMatch(/^Move the logo at 0:21 to the left .*clear of the placement's buttons\.$/);
    const b = specificMeasured({ ...base, id: "m-framing_safe_zones-safe_zone", problem: "The caption sits 120px from the bottom at 0:30, inside the 660px TikTok keeps clear there.", evidence: ["Frame at 0:30: A person speaking."], timestamps: [30], placements: ["TikTok"] });
    expect(b?.title).toBe("Move the caption clear of the bottom interface margin");
    expect(b?.edit).toMatch(/^Move the caption at 0:30 up /);
  });
});
