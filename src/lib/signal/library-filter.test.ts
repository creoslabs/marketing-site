import { describe, expect, it } from "vitest";
import type { Asset } from "@/app/signal/data";
import { activeFilters, applyLibraryFilter, filterToQuery, parseLibraryFilter } from "./library-filter";
import { strategicItems } from "./strategic-insights";

// Twelve synthetic creatives, shaped like library rows. No real data.
const mk = (i: number, over: Partial<Asset> = {}): Asset =>
  ({ id: `a${i}`, filename: `creative-${i}.mp4`, format: "video", platforms: ["Facebook & Instagram Reels"], score: 40 + i * 5, failedChecks: 0, postedAt: "", createdAtIso: `2026-12-${String(i + 1).padStart(2, "0")}T00:00:00Z`, clientId: "c1", criteria: [], objective: "sales", ...over }) as Asset;
const assets = Array.from({ length: 12 }, (_, i) => mk(i, i === 3 ? {} : { classification: { visualFormat: { value: "ugc", source: "inferred" }, messagingAngle: { value: "product_benefits", source: "inferred" } } }));
const safeZoneIds = assets.slice(0, 10).map((a) => a.id);

describe("library URL filters", () => {
  it("?issue= opens only the creatives with that weakness (was: all 12)", () => {
    const f = parseLibraryFilter({ issue: "Placement framing and safe zones" });
    const out = applyLibraryFilter(assets, f, { issueIds: new Set(safeZoneIds) });
    expect(out).toHaveLength(10);
    expect(out.every((a) => safeZoneIds.includes(a.id))).toBe(true);
  });
  it("?issue= for a weakness on 3 creatives opens 3", () => {
    const f = parseLibraryFilter({ issue: "Product and brand presence" });
    expect(applyLibraryFilter(assets, f, { issueIds: new Set(["a1", "a5", "a9"]) })).toHaveLength(3);
  });
  it("an unknown weakness opens nothing rather than everything", () => {
    expect(applyLibraryFilter(assets, parseLibraryFilter({ issue: "Nonexistent" }), { issueIds: new Set() })).toHaveLength(0);
  });
  it("?classified=no opens only the unclassified creative (was: all 12)", () => {
    const out = applyLibraryFilter(assets, parseLibraryFilter({ classified: "no" }));
    expect(out.map((a) => a.id)).toEqual(["a3"]);
  });
  it("sorts by readiness and date, and filters by band, objective, placement and format together with search", () => {
    expect(applyLibraryFilter(assets, parseLibraryFilter({ sort: "highest" }))[0].id).toBe("a11");
    expect(applyLibraryFilter(assets, parseLibraryFilter({ sort: "oldest" }))[0].id).toBe("a0");
    expect(applyLibraryFilter(assets, parseLibraryFilter({ band: "ready" })).every((a) => (a.score ?? 0) >= 85)).toBe(true);
    expect(applyLibraryFilter(assets, parseLibraryFilter({ objective: "awareness" }))).toHaveLength(0);
    expect(applyLibraryFilter(assets, parseLibraryFilter({ q: "creative-1" })).map((a) => a.id).sort()).toEqual(["a1", "a10", "a11"]);
    expect(applyLibraryFilter(assets, parseLibraryFilter({ placement: "TikTok" }))).toHaveLength(0);
  });
  it("reads the dashboard's older ?readiness=revise as 'needs revision' (under 70)", () => {
    const f = parseLibraryFilter({ readiness: "revise" });
    expect(f.band).toBe("needs_revision");
    expect(applyLibraryFilter(assets, f).every((a) => a.score !== null && Math.round(a.score) < 70)).toBe(true);
  });
  it("round-trips through the URL and keeps the client workspace", () => {
    const f = parseLibraryFilter({ issue: "Placement framing and safe zones", sort: "lowest", classified: "no" });
    const q = filterToQuery(f, { client: "c1" });
    expect(q).toContain("client=c1");
    expect(parseLibraryFilter(new URLSearchParams(q.slice(1)))).toEqual(f);
    expect(activeFilters(f).map((x) => x.key)).toEqual(["issue", "classified"]);
  });
  it("ignores values it does not know", () => {
    expect(parseLibraryFilter({ sort: "evil", band: "x", format: "gif", placement: "Nowhere" })).toMatchObject({ sort: "newest", band: null, format: null, placement: null });
  });
});

describe("strategic insights", () => {
  it("turns a widespread weakness and a concentrated angle into one fix and one test, with their basis", () => {
    const { items } = strategicItems({ assets, weaknesses: [{ label: "Placement framing and safe zones", ids: safeZoneIds, applicable: 11 }] });
    const w = items.find((x) => x.kind === "weakness")!;
    expect(w.observed).toMatch(/10 of the 11/);
    expect(w.href).toBe("/signal?issue=Placement%20framing%20and%20safe%20zones");
    const angle = items.find((x) => x.id === "concentration-messagingAngle")!;
    // Every classified creative: "All 11", never "11 of 11".
    expect(angle.observed).toMatch(/^All 11 classified creatives use the product benefits angle/);
    expect(angle.nextKind).toBe("test");
    expect(angle.why).toMatch(/says nothing about how well it works/);
    for (const i of items) expect(`${i.observed} ${i.why} ${i.next}`).not.toMatch(/ROAS|conversion|perform better|more effective/i);
  });
  it("says nothing when there is too little to call a pattern", () => {
    const { items, withheld } = strategicItems({ assets: assets.slice(0, 3), weaknesses: [{ label: "Hook", ids: ["a0", "a1"], applicable: 3 }] });
    expect(items).toHaveLength(0);
    expect(withheld.length).toBeGreaterThan(0);
  });
});
