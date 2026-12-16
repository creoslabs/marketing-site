import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Platform } from "@/app/signal/data";
import { emptyFields, type BrandFields } from "../brand";
import { fixtureEvidence, fixtureJudgements } from "./fixtures";
import type { BrandContext } from "./assess-prompt";
import type { V3Cache } from "./pipeline";

// The same video analysed through a brand profile's whole life (none, approved, changed, cleared) and in other workspaces, through the
// real pipeline with every outside call replaced: which steps are recomputed, which reuse the cache, and whether any brand information
// survives where it should not. Made-up brands; no customer data; no network.

const transcribe = vi.fn();
const extract = vi.fn();
const assess = vi.fn();

vi.mock("./probe", async (orig) => ({ ...(await orig<object>()), probeVideoFile: async () => fixtureEvidence().file }));
vi.mock("../shots", async (orig) => ({ ...(await orig<object>()), analyseShots: async () => ({ cuts: [2.9, 6.1], motionOnsetSeconds: 0.2 }) }));
vi.mock("../criteria", async (orig) => ({ ...(await orig<object>()), detectAudioEvidence: async () => ({ status: "detected", onsetSeconds: 0.1, peakDb: -3 }) }));
vi.mock("../media", async (orig) => ({ ...(await orig<object>()), extractFrames: async (_p: string, times: number[]) => times.map((t) => ({ t, buffer: Buffer.from(`frame ${t}`) })) }));
vi.mock("../pipeline", async (orig) => ({ ...(await orig<object>()), hashFile: async () => "same-file-hash" }));
vi.mock("./transcribe", async (orig) => ({ ...(await orig<object>()), transcribeSpeech: (...a: unknown[]) => transcribe(...a) }));
vi.mock("./evidence-prompt", async (orig) => ({ ...(await orig<object>()), extractEvidence: (...a: unknown[]) => extract(...a) }));
vi.mock("./assess-prompt", async (orig) => ({ ...(await orig<object>()), assessWithModel: (...a: unknown[]) => assess(...a) }));

const REELS: Platform = "Facebook & Instagram Reels";
const fields = (over: Partial<BrandFields>): BrandFields => ({ ...emptyFields(), ...over });

// The organisation-wide cache, as run-analysis.ts keeps it: scope (the organisation), key, version.
function memoryCache(store: Map<string, unknown>, scope: string, versions: { evidence: string; assess: string }): V3Cache {
  const k = (key: string, v: string) => `${scope}|${key}|${v}`;
  return {
    getEvidence: async (key) => (structuredClone(store.get(k(key, versions.evidence))) as never) ?? null,
    setEvidence: async (key, e) => void store.set(k(key, versions.evidence), structuredClone(e)),
    getAssessment: async (key) => (structuredClone(store.get(k(key, versions.assess))) as never) ?? null,
    setAssessment: async (key, j, context) => void store.set(k(key, versions.assess), structuredClone({ ...j, context })),
  };
}

beforeEach(() => {
  transcribe.mockReset();
  extract.mockReset();
  assess.mockReset();
  // The fake recogniser "hears" its hint over the music, as Whisper did (SIG-001), so a transcript made with a hint carries it.
  transcribe.mockImplementation(async (_file: string, _hasAudio: boolean, vocabulary: string[] = []) => ({
    status: "transcribed",
    model: "fake",
    language: "en",
    segments: [{ start: 0.4, end: 1.7, text: "Ever dropped your phone face down?" }, ...(vocabulary.length ? [{ start: 50, end: 78, text: vocabulary.join(", ") }] : [])],
  }));
  extract.mockImplementation(async () => {
    const e = fixtureEvidence();
    return { frames: e.frames, understanding: e.understanding, moments: e.moments, beats: e.beats, momentum: e.momentum, context: e.context, classification: null, tokens: { input: 1000, output: 200 } };
  });
  assess.mockImplementation(async (a: { brand: BrandContext }) => ({ ...fixtureJudgements([REELS]), tokens: { input: 500, output: 100 }, brandSeen: a.brand ? a.brand.fields.productsServices.join(", ") : "none" }));
});

describe("one video through a brand profile's life", () => {
  it("recomputes exactly the brand-dependent steps, reuses the rest, and never carries brand information across", async () => {
    const { runV3Pipeline } = await import("./pipeline");
    const { EVIDENCE_AI_VERSION } = await import("./evidence-prompt");
    const { ASSESS_AI_VERSION } = await import("./assess-prompt");
    const versions = { evidence: EVIDENCE_AI_VERSION, assess: ASSESS_AI_VERSION };
    const store = new Map<string, unknown>();
    const orgCache = memoryCache(store, "org-1", versions);
    const run = (brand: BrandContext, cache: V3Cache = orgCache) => runV3Pipeline({ format: "video", filePath: "/tmp/fixture.mp4" }, [REELS], { objective: "sales", cache, brand });
    const heard = (r: Awaited<ReturnType<typeof run>>) => (r.evidence.speech.status === "transcribed" ? r.evidence.speech.segments.map((s) => s.text).join(" | ") : "");
    const calls = () => ({ transcribe: transcribe.mock.calls.length, evidence: extract.mock.calls.length, assess: assess.mock.calls.length });
    const step = async (brand: BrandContext, cache?: V3Cache) => {
      const before = calls();
      const r = await run(brand, cache);
      const after = calls();
      return { r, ran: { transcribe: after.transcribe - before.transcribe, evidence: after.evidence - before.evidence, assess: after.assess - before.assess } };
    };

    // A. No brand profile: everything is computed; no hint is sent.
    const a = await step(null);
    expect(a.ran).toEqual({ transcribe: 1, evidence: 1, assess: 1 });
    expect(transcribe.mock.calls[0][2]).toEqual([]);
    expect(heard(a.r)).not.toMatch(/Acme/);
    const recordA = structuredClone(a.r.v3);

    // B. An approved profile: the hint changes the transcript, so transcription and the evidence reading run again; so does the assessment.
    const p1: BrandContext = { version: 1, fields: fields({ productsServices: ["Acme Rocket"], categories: ["Rocketry, Desert supplies"], audiences: ["Coyotes"] }) };
    const b = await step(p1);
    expect(b.ran).toEqual({ transcribe: 1, evidence: 1, assess: 1 });
    expect(transcribe.mock.calls.at(-1)?.[2]).toEqual(["Acme Rocket"]);
    expect(heard(b.r)).toMatch(/Acme Rocket/);
    // Categories never reach the recogniser.
    expect(heard(b.r)).not.toMatch(/Rocketry|Desert/);
    const recordB = structuredClone(b.r.v3);

    // C1. The profile changes but its product names do not: the transcript and evidence are reused; only the assessment runs.
    const p2: BrandContext = { version: 2, fields: { ...p1!.fields, audiences: ["Roadrunner fans"] } };
    const c1 = await step(p2);
    expect(c1.ran).toEqual({ transcribe: 0, evidence: 0, assess: 1 });
    // C2. The product names change: the old transcript (made with "Acme Rocket") is not reused.
    const p3: BrandContext = { version: 3, fields: fields({ productsServices: ["Acme Jetpack"], audiences: ["Roadrunner fans"] }) };
    const c2 = await step(p3);
    expect(c2.ran).toEqual({ transcribe: 1, evidence: 1, assess: 1 });
    expect(heard(c2.r)).toMatch(/Acme Jetpack/);
    expect(heard(c2.r)).not.toMatch(/Acme Rocket/);

    // D + E. Cleared (as Clear leaves it: an approved profile with nothing in it, or none at all), then analysed again: no hint, no
    // brand context, and the brand-free evidence and assessment from A are reused. Nothing from B or C survives.
    for (const cleared of [{ version: 3, fields: emptyFields() } as BrandContext, null]) {
      const e = await step(cleared);
      expect(e.ran).toEqual({ transcribe: 0, evidence: 0, assess: 0 });
      expect(heard(e.r)).not.toMatch(/Acme/);
      expect(e.r.v3.brand).toEqual({ profileVersion: null, audienceVerified: false });
      expect(e.r.v3.readiness).toBe(recordA.readiness);
      expect((e.r.judgements as unknown as { brandSeen: string }).brandSeen).toBe("none");
    }

    // F1. Another workspace in another organisation: its own cache scope, so nothing is reused at all.
    const otherOrg = memoryCache(store, "org-2", versions);
    const f1 = await step(null, otherOrg);
    expect(f1.ran).toEqual({ transcribe: 1, evidence: 1, assess: 1 });
    expect(heard(f1.r)).not.toMatch(/Acme/);
    // F2. Another workspace in the same organisation with no profile: only brand-free results are shared (the file's own reading).
    const f2 = await step(null);
    expect(f2.ran).toEqual({ transcribe: 0, evidence: 0, assess: 0 });
    expect(heard(f2.r)).not.toMatch(/Acme/);
    // F3. Another workspace in the same organisation whose profile happens to share workspace A's version number: nothing of A's is reused.
    const f3 = await step({ version: 1, fields: fields({ productsServices: ["Zen Matcha"] }) });
    expect(f3.ran).toEqual({ transcribe: 1, evidence: 1, assess: 1 });
    expect(heard(f3.r)).toMatch(/Zen Matcha/);
    expect(heard(f3.r)).not.toMatch(/Acme/);
    expect((f3.r.judgements as unknown as { brandSeen: string }).brandSeen).toBe("Zen Matcha");

    // Results already made are records: nothing later changed them (the pipeline never rewrites a stored analysis).
    expect(a.r.v3).toEqual(recordA);
    expect(b.r.v3).toEqual(recordB);
  });

  it("a static image's evidence never depends on the brand profile, so a profile change re-runs only the assessment", async () => {
    vi.doMock("./probe", async (orig) => ({ ...(await orig<object>()), probeImageFile: async () => ({ ...fixtureEvidence().file, durationSeconds: null }) }));
    vi.doMock("../media", async (orig) => ({ ...(await orig<object>()), imageToDataUrl: async () => `data:image/png;base64,${Buffer.from("img").toString("base64")}` }));
    vi.resetModules();
    const { runV3Pipeline } = await import("./pipeline");
    const { EVIDENCE_AI_VERSION } = await import("./evidence-prompt");
    const { ASSESS_AI_VERSION } = await import("./assess-prompt");
    const cache = memoryCache(new Map(), "org-1", { evidence: EVIDENCE_AI_VERSION, assess: ASSESS_AI_VERSION });
    const run = (brand: BrandContext) => runV3Pipeline({ format: "static", filePath: "/tmp/fixture.png" }, [REELS], { objective: "sales", cache, brand });
    await run(null);
    await run({ version: 1, fields: fields({ productsServices: ["Acme Rocket"] }) });
    expect(transcribe).not.toHaveBeenCalled();
    expect(extract).toHaveBeenCalledTimes(1);
    expect(assess).toHaveBeenCalledTimes(2);
  });

  it("a correction of how the creative was read is part of the assessment key", async () => {
    const { assessmentKey } = await import("./pipeline");
    const base = { contentHash: "h", placements: [REELS], objective: "sales" as const, brand: null };
    const plain = assessmentKey(base).key;
    expect(assessmentKey({ ...base, correction: null }).key).toBe(plain);
    expect(assessmentKey({ ...base, correction: {} }).key).toBe(plain);
    expect(assessmentKey({ ...base, correction: { archetype: "testimonial" } }).key).not.toBe(plain);
    expect(assessmentKey({ ...base, correction: { archetype: "testimonial", productionStyle: "animation" } }).key).toBe(assessmentKey({ ...base, correction: { productionStyle: "animation", archetype: "testimonial" } }).key);
  });
});
