import { describe, expect, it } from "vitest";
import { aggregateSafeZone } from "./claude";

describe("aggregateSafeZone with side measurements", () => {
  it("takes the worst frame for each edge separately, with its moment", () => {
    const r = aggregateSafeZone([
      { t: 1, topClearancePct: 10, bottomClearancePct: 30, leftClearancePct: 8, rightClearancePct: 4 },
      { t: 2, topClearancePct: 20, bottomClearancePct: 25, leftClearancePct: 3, rightClearancePct: 9 },
    ]);
    expect(r.measurement).toEqual({ topClearancePct: 10, bottomClearancePct: 25, leftClearancePct: 3, rightClearancePct: 4 });
    expect(r).toMatchObject({ topT: 1, bottomT: 2, leftT: 2, rightT: 1 });
  });

  it("reports no sides when any usable frame lacks them, so a missing frame cannot hide a tight edge", () => {
    const r = aggregateSafeZone([
      { t: 1, topClearancePct: 10, bottomClearancePct: 30, leftClearancePct: 8, rightClearancePct: 8 },
      { t: 2, topClearancePct: 20, bottomClearancePct: 25 },
    ]);
    expect(r.measurement.leftClearancePct).toBeUndefined();
    expect(r.measurement.rightClearancePct).toBeUndefined();
    expect(r.leftT).toBeUndefined();
  });
});
