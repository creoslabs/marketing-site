import { execFileSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Criterion, Platform } from "@/app/signal/data";
import { assess, METHODOLOGY_VERSION } from "@/app/signal/methodology";
import type { JudgedStatic, JudgedVideo, JudgedCarousel } from "./claude";
import { runStaticPipeline, runVideoPipeline, type PipelineResult } from "./pipeline";
import { runCarouselPipeline } from "./carousel-pipeline";
import { consolidateFindings } from "./report-facts";

// The whole analysis for each placement, on real files (ffmpeg and sharp make them), with only the model's answer fixed. This is the
// proof that the placements a person chooses, and only those, govern what a creative is assessed against.
const judgeVideo = vi.hoisted(() => vi.fn());
const judgeStatic = vi.hoisted(() => vi.fn());
const judgeCarousel = vi.hoisted(() => vi.fn());
vi.mock("./claude", async (importOriginal) => ({ ...(await importOriginal<typeof import("./claude")>()), judgeVideoCriteria: judgeVideo, judgeStaticCriteria: judgeStatic, judgeCarouselCriteria: judgeCarousel }));

const pass = (name: string, tier: 1 | 2 = 2): Criterion => ({ name, tier, verdict: "pass", evidence: `${name} is clear.` });
const topFix = { title: "Tighten the opening", body: "Because", addressesCriteria: ["Product first appearance"], timestamps: [1], benefit: "Clearer", priority: "medium" as const };
const fixPlan = { changes: [{ target: "Opening", instruction: "Cut to the product" }], hookLines: ["a"], ctaLines: ["b"] };

// A testimonial: a face and captions from the first second; key content sits 10% from the bottom of its own frame (a lower third).
const videoJudgement = (): JudgedVideo => ({
  criteria: ["On-screen text coverage", "Product first appearance", "Product visible duration", "Native feel vs polished ad", "Text legibility & hold time", "Sound-off redundancy"].map((n) => pass(n, n === "On-screen text coverage" ? 1 : 2)),
  findings: [],
  topFix,
  assessment: "A clear testimonial.",
  safeZoneFrames: [
    { t: 0.5, topClearancePct: 18, bottomClearancePct: 10 },
    { t: 3, topClearancePct: 20, bottomClearancePct: 12 },
  ],
  hookMeasurements: { faceTimestampSeconds: 0, textOnScreenTimestampSeconds: 0, messageClarityTimestampSeconds: 0 },
  creativeContext: null,
  classification: null,
  beats: [],
  momentum: [],
  fixPlan,
});
const staticJudgement = (): JudgedStatic => ({
  criteria: ["On-screen text legibility", "Product framing & legibility", "Scroll-stopping composition", "Message clarity at a glance"].map((n) => pass(n, n === "On-screen text legibility" ? 1 : 2)),
  findings: [],
  topFix,
  assessment: "A clear still.",
  safeZoneMeasurement: { topClearancePct: 16, bottomClearancePct: 22 },
  creativeContext: null,
  classification: null,
  fixPlan,
});

let dir: string;
const file: Record<string, string> = {};
function makeVideo(name: string, w: number, h: number, seconds: number) {
  const out = path.join(dir, `${name}.mp4`);
  execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", `testsrc=size=${w}x${h}:rate=10:duration=${seconds}`, "-f", "lavfi", "-i", `sine=frequency=440:duration=${seconds}`, "-shortest", "-pix_fmt", "yuv420p", "-c:v", "libx264", "-preset", "ultrafast", "-c:a", "aac", "-y", out]);
  file[name] = out;
}
async function makeImage(name: string, w: number, h: number) {
  const out = path.join(dir, `${name}.png`);
  await sharp({ create: { width: w, height: h, channels: 3, background: { r: 200, g: 120, b: 60 } } }).png().toFile(out);
  file[name] = out;
}

beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "placement-test-"));
  makeVideo("landscape", 1280, 720, 8);
  makeVideo("vertical", 720, 1280, 8);
  await Promise.all([makeImage("square", 1080, 1080), makeImage("portrait45", 1080, 1350), makeImage("vertical916", 1080, 1920)]);
}, 120_000);
afterAll(async () => rm(dir, { recursive: true, force: true }));
beforeEach(() => {
  judgeVideo.mockReset().mockResolvedValue(videoJudgement());
  judgeStatic.mockReset().mockResolvedValue(staticJudgement());
});

const mentions = (r: PipelineResult, word: string) => JSON.stringify({ c: r.criteria, p: r.platformResults }).includes(word);
const result = (r: PipelineResult, p: Platform) => r.platformResults.find((x) => x.platform === p)!;
const criterion = (r: PipelineResult, p: Platform, name: string) => result(r, p).criteria.find((c) => c.name === name)!;
const assessOf = (r: PipelineResult, p: Platform, format: "video" | "static") => assess({ platform: p, format, criteria: result(r, p).criteria, width: r.width, height: r.height, durationSeconds: r.durationSeconds, methodologyVersion: METHODOLOGY_VERSION });

describe("16:9 video for YouTube In-Stream only", () => {
  it("is assessed for In-Stream alone, and nothing about Shorts reaches the result", async () => {
    const r = await runVideoPipeline(file.landscape, ["YouTube In-Stream"]);
    expect(r.platformResults.map((p) => p.platform)).toEqual(["YouTube In-Stream"]);
    expect(mentions(r, "Shorts")).toBe(false);
    expect(mentions(r, "Demand Gen")).toBe(false);
    expect(r.meta.methodologyVersion).toBe("2.5.0");
    expect(r.meta.placements?.selected).toEqual(["YouTube In-Stream"]);
    expect(r.meta.placements?.suitability["YouTube In-Stream"]?.level).toBe("recommended");
    // The headline is In-Stream's own readiness.
    expect(r.score).toBe(result(r, "YouTube In-Stream").score);
    expect(r.meta.overall).toEqual({ basis: "primary", placements: 1 });
  });

  it("is not penalised for Shorts requirements: 16:9 fits In-Stream and its technical checks pass", async () => {
    const r = await runVideoPipeline(file.landscape, ["YouTube In-Stream"]);
    expect(criterion(r, "YouTube In-Stream", "Aspect ratio fit").verdict).toBe("pass");
    const a = assessOf(r, "YouTube In-Stream", "video");
    expect(a.technical.find((t) => t.name === "Aspect ratio")?.status).toBe("pass");
    expect(a.technical.find((t) => t.name === "Minimum resolution")?.status).toBe("pass");
    expect(a.technical.some((t) => t.status === "fail")).toBe(false);
    expect(a.strategic.some((s) => s.evidence.includes("Shorts"))).toBe(false);
  });

  it("scores In-Stream the same whether or not Shorts is also chosen; Shorts' own result carries the shape difference", async () => {
    const alone = await runVideoPipeline(file.landscape, ["YouTube In-Stream"]);
    const both = await runVideoPipeline(file.landscape, ["YouTube In-Stream", "YouTube Shorts"]);
    expect(result(both, "YouTube In-Stream")).toEqual(result(alone, "YouTube In-Stream"));
    expect(criterion(both, "YouTube Shorts", "Aspect ratio fit").verdict).toBe("partial");
    // Two placements: the headline is their average, each counting equally.
    const avg = Math.round((result(both, "YouTube In-Stream").score + result(both, "YouTube Shorts").score) / 2);
    expect(both.score).toBe(avg);
    expect(both.meta.overall).toEqual({ basis: "average", placements: 2 });
    expect(both.meta.placements?.suitability["YouTube Shorts"]?.level).toBe("adapt");
  });

  it("measures Shorts' safe zone in the Shorts frame, where Google says a horizontal video is letterboxed", async () => {
    const r = await runVideoPipeline(file.landscape, ["YouTube Shorts"]);
    const sz = criterion(r, "YouTube Shorts", "Safe-zone overlap across full runtime");
    // A 10% lower third in a 16:9 picture letterboxed into 9:16 sits well clear of the Shorts interface.
    expect(sz.verdict).toBe("pass");
    expect(sz.evidence).toMatch(/blurred bars/);
  });
});

describe("9:16 video", () => {
  it("is recommended for Reels and Stories and assessed only for what was chosen", async () => {
    const r = await runVideoPipeline(file.vertical, ["Facebook & Instagram Reels", "Facebook & Instagram Stories"]);
    expect(r.platformResults.map((p) => p.platform)).toEqual(["Facebook & Instagram Reels", "Facebook & Instagram Stories"]);
    expect(criterion(r, "Facebook & Instagram Reels", "Aspect ratio fit").verdict).toBe("pass");
    // The lower third at 10% sits inside the 35% interface of both: the same finding on both, said once when consolidated.
    expect(criterion(r, "Facebook & Instagram Reels", "Safe-zone overlap across full runtime").verdict).toBe("fail");
    const assessments = r.platformResults.map((p) => assessOf(r, p.platform, "video"));
    const { shared, differing } = consolidateFindings(assessments);
    expect(shared.map((s) => s.name)).toContain("Safe-zone overlap across full runtime");
    expect(differing.find((d) => d.name === "Safe-zone overlap across full runtime")).toBeUndefined();
  });

  it("chosen for In-Feed although Google recommends 16:9 or 1:1 there, it is flagged as needing adaptation, not failed", async () => {
    const r = await runVideoPipeline(file.vertical, ["YouTube In-Feed"]);
    expect(r.meta.placements?.suitability["YouTube In-Feed"]?.level).toBe("adapt");
    expect(criterion(r, "YouTube In-Feed", "Aspect ratio fit").verdict).toBe("partial");
    const a = assessOf(r, "YouTube In-Feed", "video");
    expect(a.technical.find((t) => t.name === "Aspect ratio")?.status).toBe("pass");
  });
});

describe("static images", () => {
  it("1:1 for Meta's Feed: recommended, and the requirements of both apps' feeds are met", async () => {
    const r = await runStaticPipeline(file.square, ["Facebook & Instagram Feed"]);
    for (const p of ["Facebook & Instagram Feed"] as const) {
      expect(criterion(r, p, "Aspect ratio fit").verdict).toBe("pass");
      const a = assessOf(r, p, "static");
      expect(a.technical.find((t) => t.name === "Aspect ratio")?.status).toBe("pass");
      expect(a.technical.find((t) => t.name === "Minimum resolution")?.status).toBe("pass");
      expect(a.technical.find((t) => t.name === "Video length limits")?.status).toBe("na");
    }
  });

  it("4:5 for Feed only: one placement, the recommended shape", async () => {
    const r = await runStaticPipeline(file.portrait45, ["Facebook & Instagram Feed"]);
    expect(r.platformResults).toHaveLength(1);
    expect(criterion(r, "Facebook & Instagram Feed", "Aspect ratio fit").verdict).toBe("pass");
  });

  it("an intentionally unsuitable choice (a 9:16 image for Feed) fails the ratios Facebook Feed accepts (the stricter app), and says why", async () => {
    const r = await runStaticPipeline(file.vertical916, ["Facebook & Instagram Feed"]);
    expect(r.meta.placements?.suitability["Facebook & Instagram Feed"]?.level).toBe("adapt");
    const a = assessOf(r, "Facebook & Instagram Feed", "static");
    const aspect = a.technical.find((t) => t.name === "Aspect ratio")!;
    expect(aspect.status).toBe("fail");
    expect(aspect.evidence).toMatch(/1\.91:1, 16:9, 1:1, 4:5/);
  });

  it("4:5 for Stories: the ratio check is not enforced where Meta's own pages disagree", async () => {
    const r = await runStaticPipeline(file.portrait45, ["Facebook & Instagram Stories"]);
    const a = assessOf(r, "Facebook & Instagram Stories", "static");
    expect(a.technical.find((t) => t.name === "Aspect ratio")?.status).toBe("unverified");
    expect(criterion(r, "Facebook & Instagram Stories", "Aspect ratio fit").verdict).toBe("partial");
  });
});

describe("carousels (Meta's feeds)", () => {
  it("are scored for Meta's Feed, the one placement that runs them", async () => {
    const slide = (n: number) => ({ slide: n, message: { verdict: "pass" as const, evidence: "e" }, legibility: { verdict: "pass" as const, evidence: "e" }, product: { verdict: "pass" as const, evidence: "e" }, topClearancePct: 14, bottomClearancePct: 16 });
    judgeCarousel.mockReset().mockResolvedValue({
      sequence: ["Opening slide", "Sequence flow", "Closing action", "Visual consistency"].map((name) => ({ name, tier: 2 as const, verdict: "pass" as const, evidence: "e" })),
      slides: [slide(1), slide(2)],
      findings: [],
      topFix,
      assessment: "A clear carousel.",
      creativeContext: null,
      classification: null,
      fixPlan,
    } as unknown as JudgedCarousel);
    const r = await runCarouselPipeline([file.square, file.square], ["Facebook & Instagram Feed"]);
    expect(r.platformResults.map((p) => p.platform)).toEqual(["Facebook & Instagram Feed"]);
    expect(r.meta.placements?.selected).toEqual(["Facebook & Instagram Feed"]);
    expect(r.score).toBe(r.platformResults[0].score);
  });
});

// 2.4.0: Meta publishes a 6% margin at each side for Stories and Reels. No other placement publishes one, so no other is checked.
describe("side margins (2.4.0)", () => {
  const sided = (left: number, right: number) => ({
    ...videoJudgement(),
    safeZoneFrames: [
      { t: 0.5, topClearancePct: 18, bottomClearancePct: 40, leftClearancePct: 12, rightClearancePct: 12 },
      { t: 3, topClearancePct: 20, bottomClearancePct: 42, leftClearancePct: left, rightClearancePct: right },
    ],
  });
  const SZ = "Safe-zone overlap across full runtime";

  it("passes Reels when every edge is clear, and the evidence names the side margin", async () => {
    judgeVideo.mockResolvedValue(sided(9, 10));
    const r = await runVideoPipeline(file.vertical, ["Facebook & Instagram Reels"]);
    const sz = criterion(r, "Facebook & Instagram Reels", SZ);
    expect(sz.verdict).toBe("pass");
    expect(sz.evidence).toMatch(/9% from the left \(at 0:03\) and 10% from the right \(at 0:03\)/);
    expect(sz.evidence).toMatch(/6% at each side/);
  });

  it("marks Reels partial when content sits a few points inside a side margin, and fails it at the edge", async () => {
    judgeVideo.mockResolvedValue(sided(3, 12));
    expect(criterion(await runVideoPipeline(file.vertical, ["Facebook & Instagram Reels"]), "Facebook & Instagram Reels", SZ).verdict).toBe("partial");
    judgeVideo.mockResolvedValue(sided(12, 0));
    expect(criterion(await runVideoPipeline(file.vertical, ["Facebook & Instagram Stories"]), "Facebook & Instagram Stories", SZ).verdict).toBe("fail");
  });

  it("does not check the sides where no side margin is published (Shorts, TikTok), so the same tight edge costs nothing there", async () => {
    judgeVideo.mockResolvedValue(sided(0, 0));
    const r = await runVideoPipeline(file.vertical, ["YouTube Shorts", "TikTok", "Facebook & Instagram Reels"]);
    const shorts = criterion(r, "YouTube Shorts", SZ);
    expect(shorts.verdict).toBe("pass");
    expect(shorts.evidence).not.toMatch(/left|side/);
    expect(criterion(r, "TikTok", SZ).evidence).not.toMatch(/left|side/);
    expect(criterion(r, "Facebook & Instagram Reels", SZ).verdict).toBe("fail");
  });

  it("reads a judgement without side measurements on top and bottom only, and says the sides were not measured", async () => {
    judgeVideo.mockResolvedValue({ ...videoJudgement(), safeZoneFrames: [{ t: 0.5, topClearancePct: 18, bottomClearancePct: 40 }] });
    const sz = criterion(await runVideoPipeline(file.vertical, ["Facebook & Instagram Reels"]), "Facebook & Instagram Reels", SZ);
    expect(sz.verdict).toBe("pass");
    expect(sz.evidence).toMatch(/side margins were not measured/);
  });

  it("checks a still image's sides the same way", async () => {
    judgeStatic.mockResolvedValue({ ...staticJudgement(), safeZoneMeasurement: { topClearancePct: 16, bottomClearancePct: 38, leftClearancePct: 2, rightClearancePct: 20 } });
    const r = await runStaticPipeline(file.vertical916, ["Facebook & Instagram Stories", "Facebook & Instagram Feed"]);
    expect(criterion(r, "Facebook & Instagram Stories", "Safe-zone overlap").verdict).toBe("partial");
    expect(criterion(r, "Facebook & Instagram Feed", "Safe-zone overlap").verdict).toBe("pass");
  });
});

// 2.5.0: Meta is Feed, Stories and Reels, each covering Facebook and Instagram. Where the two apps state different limits, the
// stricter applies; an analysis made with the per-app placements of 2.3.0 or 2.4.0 is still read as it was.
describe("Meta as three placements (2.5.0)", () => {
  it("Feed takes the stricter ratio list: a 9:16 video Instagram Feed would accept fails Feed, because Facebook Feed does not accept it", async () => {
    const r = await runVideoPipeline(file.vertical, ["Facebook & Instagram Feed"]);
    const a = assessOf(r, "Facebook & Instagram Feed", "video");
    expect(a.technical.find((t) => t.name === "Aspect ratio")?.status).toBe("fail");
  });

  it("Stories takes the shorter length limit (Facebook's 3 minutes, not Instagram's 60)", async () => {
    const a = assess({ platform: "Facebook & Instagram Stories", format: "video", criteria: [], width: 1080, height: 1920, durationSeconds: 200, methodologyVersion: METHODOLOGY_VERSION });
    expect(a.technical.find((t) => t.name === "Video length limits")?.status).toBe("fail");
  });

  it("a stored per-app result keeps reading against that app's own requirements", () => {
    // Instagram Feed accepts 9:16 video; an analysis made for it under 2.4.0 is not re-read against Facebook's list.
    const a = assess({ platform: "Instagram Feed", format: "video", criteria: [], width: 1080, height: 1920, durationSeconds: 15, methodologyVersion: "2.4.0" });
    expect(a.technical.find((t) => t.name === "Aspect ratio")?.status).toBe("pass");
  });
});
