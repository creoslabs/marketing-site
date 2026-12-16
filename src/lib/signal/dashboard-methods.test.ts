import { describe, expect, it } from "vitest";
import type { Asset } from "@/app/signal/data";
import { fixtureAssets } from "@/app/qa/signal-fixture";
import { averagesByFormat, averagesNote, currentCohort, health, scoreDistribution } from "./dashboard";
import { buildCohorts } from "./insights";
import { scoredOnly } from "./completeness";

// The population the audit of 2026-12-16 found mislabelled: 14 videos and 2 statics under 3.0.0, 1 static under 3.0.2, 1 legacy
// analysis and 2 incomplete ones. The dashboard read "Video 66 (14) · Static 55 (1) … Method v3.0.0" although the 55 was scored under
// 3.0.2.
const base = fixtureAssets()[0];
let k = 0;
const make = (format: Asset["format"], score: number | null, method: string | null, scored = true): Asset => {
  k++;
  return { ...base, id: `m${k}`, contentHash: `h${k}`, filename: `m${k}`, format, score, methodologyVersion: method, createdAtIso: `2026-12-${String(1 + (k % 15)).padStart(2, "0")}T00:00:00.000Z`, archivedAt: null, revisionOf: null, completeness: { state: scored ? "complete" : "failed", scored } } as Asset;
};
const population: Asset[] = [
  ...Array.from({ length: 14 }, (_, i) => make("video", 60 + (i % 10), "3.0.0")),
  make("static", 63, "3.0.0"),
  make("static", 66, "3.0.0"),
  make("static", 55, "3.0.2"),
  make("video", 56, null),
  make("video", null, "3.0.0", false),
  make("static", null, "3.0.2", false),
];

describe("dashboard figures name the method of the analyses they are made from", () => {
  it("never labels the 3.0.2 static average as 3.0.0", () => {
    const byFormat = averagesByFormat(population);
    const statics = byFormat.find((f) => f.format === "static")!;
    expect(statics).toMatchObject({ average: 55, n: 1, method: "3.0.2" });
    const note = averagesNote(byFormat, (f) => (f === "video" ? "Video" : "Static"));
    expect(note).toMatch(/Static 55 \(1, method v3\.0\.2\)/);
    expect(note).toMatch(/Video \d+ \(14, method v3\.0\.0\)/);
    expect(note).not.toMatch(/Method v3\.0\.0$/);
  });
  it("names one method once when every format shares it", () => {
    const same = averagesByFormat(population.filter((a) => a.methodologyVersion === "3.0.0"));
    expect(averagesNote(same, (f) => f)).toMatch(/\. Method v3\.0\.0$/);
  });
  it("labels the distribution with the method of the cohort it counts, and counts no incomplete or legacy analysis", () => {
    const h = health(population);
    const cohort = currentCohort(population);
    expect(h.method).toBe(cohort.method);
    expect(cohort.assets.every((a) => a.methodologyVersion === h.method && a.score !== null)).toBe(true);
    expect(scoreDistribution(population).reduce((n, b) => n + b.count, 0)).toBe(h.averageN);
  });
  it("Insights compares the same populations: one cohort per method and format, incomplete analyses left out", () => {
    const cohorts = buildCohorts(scoredOnly(population).map((a) => ({ id: a.id, score: a.score, format: a.format, platform: a.platforms[0], placements: a.platforms, objective: a.objective, methodologyVersion: a.methodologyVersion, createdAtIso: a.createdAtIso, revisionOf: a.revisionOf })));
    // Every scored analysis is in exactly one cohort, and each cohort is one format under one method (its key ends with the method).
    expect(cohorts.reduce((n, c) => n + c.n, 0)).toBe(18);
    const statics = cohorts.filter((c) => c.key.startsWith("static|"));
    expect(statics.find((c) => c.key.endsWith("|3.0.2"))?.n).toBe(1);
    expect(statics.find((c) => c.key.endsWith("|3.0.0"))?.n).toBe(2);
    expect(cohorts.some((c) => c.key.startsWith("video|") && c.key.endsWith("|1.0.0") && c.n === 1)).toBe(true);
  });
});
