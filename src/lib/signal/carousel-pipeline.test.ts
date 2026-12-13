import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Criterion } from "@/app/signal/data";
import { CAROUSEL_STANDARD_CHECKS, combineSlideVerdicts } from "./carousel-assess";
import { carouselSafeZone, runCarouselPipeline, slideCriteria } from "./carousel-pipeline";
import type { JudgedCarousel, JudgedSlide } from "./claude";

// The model is replaced by a fixed, realistic answer: this tests everything around it (reading the files, the cache, combining, scoring)
// without a key or a network.
const judge = vi.hoisted(() => vi.fn());
vi.mock("./claude", async (importOriginal) => ({ ...(await importOriginal<typeof import("./claude")>()), judgeCarouselCriteria: judge }));

const v = (verdict: Criterion["verdict"] | null, evidence = "e") => ({ verdict, evidence });
const slide = (n: number, over: Partial<JudgedSlide> = {}): JudgedSlide => ({ slide: n, message: v("pass"), legibility: v("pass"), product: v("pass"), topClearancePct: 14, bottomClearancePct: 16, ...over });
const judgement = (slides: JudgedSlide[]): JudgedCarousel => ({
  sequence: ["Opening slide", "Sequence flow", "Closing action", "Visual consistency"].map((name) => ({ name, tier: 2 as const, verdict: "pass" as const, evidence: `${name} evidence` })),
  slides,
  findings: [{ id: "f-0", slide: 2, marker: "B", criterion: "Message per slide", tier: 2, body: "Too much copy", region: { top: 10, left: 10, width: 50, height: 30 } }],
  topFix: { title: "Lead with the benefit", body: "Because", addressesCriteria: ["Opening slide"], timestamps: [], benefit: "Clearer", priority: "high" },
  assessment: "A clear carousel.",
  creativeContext: null,
  classification: null,
  fixPlan: { changes: [{ target: "Headline", instruction: "Shorten it" }], hookLines: ["a", "b", "c"] } as JudgedCarousel["fixPlan"],
  tokens: { input: 1200, output: 600 } as JudgedCarousel["tokens"],
});

let dir: string;
const files: string[] = [];
beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "carousel-test-"));
  for (const [i, [w, h, rgb]] of ([[1080, 1080, [200, 80, 60]], [1080, 1080, [60, 120, 200]], [1080, 1080, [70, 170, 110]]] as const).entries()) {
    const file = path.join(dir, `s${i}.png`);
    await sharp({ create: { width: w, height: h, channels: 3, background: { r: rgb[0], g: rgb[1], b: rgb[2] } } }).png().toFile(file);
    files.push(file);
  }
});
afterAll(async () => rm(dir, { recursive: true, force: true }));
beforeEach(() => {
  judge.mockReset();
  judge.mockResolvedValue(judgement([slide(1), slide(2), slide(3)]));
});

describe("running a carousel analysis", () => {
  it("reads every slide, asks the model once, and returns a scored result with every standard check", async () => {
    const r = await runCarouselPipeline(files, ["Meta Feed"], { objective: "general" });
    expect(judge).toHaveBeenCalledTimes(1);
    expect(judge.mock.calls[0][0].slides).toHaveLength(3);
    expect(judge.mock.calls[0][0].slides[0]).toMatchObject({ width: 1080, height: 1080 });
    expect(r.width).toBe(1080);
    expect(r.carousel!.slides).toHaveLength(3);
    expect(r.platformResults).toHaveLength(1);
    expect(r.score).toBeGreaterThan(85);
    const names = r.criteria.map((c) => c.name);
    for (const name of CAROUSEL_STANDARD_CHECKS) expect(names, name).toContain(name);
    expect(r.findings[0]).toMatchObject({ slide: 2 });
    expect(r.meta.cached).toBe(false);
    expect(r.meta.tokens).toEqual({ input: 1200, output: 600 });
  });

  it("scores lower when the model finds a weak opening in the sequence", async () => {
    const good = await runCarouselPipeline(files, ["Meta Feed"]);
    const bad = judgement([slide(1), slide(2), slide(3)]);
    bad.sequence[0] = { ...bad.sequence[0], verdict: "fail" };
    judge.mockResolvedValue(bad);
    expect((await runCarouselPipeline(files, ["Meta Feed"])).score).toBeLessThan(good.score);
  });

  it("reuses a saved judgement for the same slides in the same order, at no cost", async () => {
    const store = new Map<string, unknown>();
    const cache = { get: async (h: string) => (store.get(h) as never) ?? null, set: async (h: string, j: unknown) => void store.set(h, j) };
    const first = await runCarouselPipeline(files, ["Meta Feed"], { cache });
    const second = await runCarouselPipeline(files, ["Meta Feed"], { cache });
    expect(judge).toHaveBeenCalledTimes(1);
    expect(second.meta.cached).toBe(true);
    expect(second.meta.tokens).toEqual({ input: 0, output: 0 });
    expect(second.score).toBe(first.score);
    expect(second.contentHash).toBe(first.contentHash);
  });

  it("treats a different order as a different carousel", async () => {
    const a = await runCarouselPipeline(files, ["Meta Feed"]);
    const b = await runCarouselPipeline([files[1], files[0], files[2]], ["Meta Feed"]);
    expect(b.contentHash).not.toBe(a.contentHash);
  });

  it("does not trust a saved judgement made under other prompts", async () => {
    const stale = { ...judgement([slide(1), slide(2), slide(3)]), promptVersion: "old", carouselPromptVersion: "0" };
    const cache = { get: async () => stale as never, set: async () => undefined };
    const r = await runCarouselPipeline(files, ["Meta Feed"], { cache });
    expect(judge).toHaveBeenCalledTimes(1);
    expect(r.meta.cached).toBe(false);
  });
});

describe("combining the slide checks", () => {
  it("makes one criterion per check with the slides that fell short named in the evidence", () => {
    const c = slideCriteria([slide(1), slide(2, { legibility: v("fail", "Tiny grey caption") }), slide(3)]);
    const legibility = c.find((x) => x.name === "On-screen text legibility")!;
    expect(legibility.verdict).toBe(combineSlideVerdicts(["pass", "fail", "pass"]));
    expect(legibility.evidence).toMatch(/Slide 2: Tiny grey caption/);
    expect(legibility.evidence).toMatch(/Strong on 2 of 3/);
  });
  it("leaves out a check no slide could be assessed for", () => {
    const c = slideCriteria([slide(1, { product: v(null) }), slide(2, { product: v(null) })]);
    expect(c.map((x) => x.name)).not.toContain("Product framing & legibility");
  });
});

describe("safe zones across slides", () => {
  it("lets the slide closest to an edge decide and names it", () => {
    const c = carouselSafeZone([slide(1), slide(2, { topClearancePct: 1 }), slide(3)], "Meta Feed");
    expect(c.verdict).not.toBe("pass");
    expect(c.evidence).toMatch(/^Slide 2:/);
  });
  it("passes when every slide clears the edges", () => {
    expect(carouselSafeZone([slide(1, { topClearancePct: 40, bottomClearancePct: 40 })], "Meta Feed").verdict).toBe("pass");
  });
});
