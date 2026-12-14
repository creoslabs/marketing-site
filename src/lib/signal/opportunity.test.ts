import { describe, expect, it } from "vitest";
import type { Asset } from "@/app/signal/data";
import { opportunityMap } from "./opportunity";

const NOW = Date.parse("2026-12-15T00:00:00Z");
const make = (i: number, angle: string, format: string) =>
  ({ id: `a${i}`, createdAtIso: "2026-12-01T00:00:00Z", archivedAt: null, format: "static", classification: { messagingAngle: { value: angle, source: "inferred" }, visualFormat: { value: format, source: "inferred" } } }) as unknown as Asset;

// 10 creatives: product benefits is the most-used angle and product-led static the most-used format.
const PAIRS: [string, string][] = [
  ["product_benefits", "product_led_static"], ["product_benefits", "product_led_static"], ["product_benefits", "product_led_static"],
  ["product_benefits", "testimonial"], ["social_proof", "testimonial"], ["social_proof", "testimonial"],
  ["price_value", "text_led_static"], ["social_proof", "product_led_static"], ["price_value", "product_led_static"], ["product_benefits", "ugc"],
];
const assets = PAIRS.map(([a, f], i) => make(i, a, f));

describe("opportunityMap", () => {
  it("lists untried pairs with the most-used angle and format first, and exposes the frequent threshold", () => {
    const map = opportunityMap(assets, {}, NOW);
    expect(map.enough).toBe(true);
    expect(map.frequentAt).toBe(3);
    // product_benefits (5) with text_led_static (1) = 6 beats social_proof (3) with ugc (1) = 4.
    expect(map.gaps[0]).toEqual({ angle: "product_benefits", format: "text_led_static" });
    for (const g of map.gaps) expect(map.cells.find((c) => c.angle === g.angle && c.format === g.format)?.count).toBe(0);
    const weight = (g: { angle: string; format: string }) => (map.angles.find((x) => x.value === g.angle)?.total ?? 0) + (map.formats.find((x) => x.value === g.format)?.total ?? 0);
    for (let i = 1; i < map.gaps.length; i++) expect(weight(map.gaps[i - 1])).toBeGreaterThanOrEqual(weight(map.gaps[i]));
    expect(map.unusedAngles.map((x) => x.value)).not.toContain("product_benefits");
    expect(map.unusedAngles.length + map.angles.length).toBe(12);
  });

  it("calls nothing missing below the minimum", () => {
    const map = opportunityMap(assets.slice(0, 4), {}, NOW);
    expect(map.enough).toBe(false);
    expect(map.gaps).toEqual([]);
    expect(map.unusedAngles).toEqual([]);
    expect(map.cells.every((c) => c.state === "insufficient")).toBe(true);
  });
});
