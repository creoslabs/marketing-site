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
    expect(specificMeasured({ ...base, id: "m-pacing_duration-duration", evidence: [], timestamps: [], placements: ["Instagram Stories", "Facebook Stories"] })?.title).toBe("Cut a shorter version for Instagram Stories and Facebook Stories");
  });
});
