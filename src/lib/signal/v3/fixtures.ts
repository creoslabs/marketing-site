// Synthetic 3.0.0 evidence and judgements for tests and the dev-only QA report. NOT real results: no model produced these, and they
// describe no real creative. Every string here is invented for testing and is labelled as a fixture wherever it is shown.
import type { Platform } from "@/app/signal/data";
import { EVIDENCE_VERSION, type Level } from "./config";
import { emptyMoments, type AssetEvidence, type FrameObservation } from "./evidence";
import type { Judgement, JudgementKey, Judgements } from "./judgements";

const frame = (t: number, description: string, text: FrameObservation["text"] = [], elements: FrameObservation["elements"] = [], brand = false, product = false): FrameObservation => ({ t, description, text, elements, brandVisible: brand, productVisible: product });

export function fixtureEvidence(over: Partial<AssetEvidence> = {}): AssetEvidence {
  const moments = emptyMoments();
  moments.firstHook = { frameT: 0, speechAt: 0.4, what: "Presenter holds up a cracked phone screen and asks a question" };
  moments.firstProduct = { frameT: 3, speechAt: null, what: "Screen protector packet" };
  moments.firstBrand = { frameT: 12, speechAt: null, what: "Logo on the packet" };
  moments.primaryMessage = { frameT: 2, speechAt: 1.8, what: "This protector survives drops" };
  moments.valueProposition = { frameT: 6, speechAt: 5.5, what: "Survives a 2 m drop" };
  moments.offer = { frameT: null, speechAt: null, what: "" };
  moments.cta = { frameT: 21, speechAt: 20.6, what: "Shop now" };
  return {
    evidenceVersion: EVIDENCE_VERSION,
    aiVersion: "fixture",
    format: "video",
    file: { width: 1080, height: 1920, durationSeconds: 23.5, sizeBytes: 18 * 1024 * 1024, container: "mov,mp4,m4a,3gp,3g2,mj2", videoCodec: "h264", audioCodec: "aac", pixelFormat: "yuv420p", frameRate: 30, bitrateKbps: 6400 },
    audio: { status: "detected", onsetSeconds: 0.1, peakDb: -3 },
    speech: { status: "transcribed", model: "fixture", language: "en", segments: [
      { start: 0.4, end: 1.7, text: "Ever dropped your phone face down?" },
      { start: 1.8, end: 4.9, text: "This protector survives drops that crack glass." },
      { start: 5.5, end: 9.0, text: "We tested it from two metres, fifty times." },
      { start: 20.6, end: 22.8, text: "Shop now at the link." },
    ] },
    cuts: { times: [2.9, 6.1, 9.4, 12.0, 15.2, 18.4, 20.5], minimum: true },
    motionOnsetSeconds: 0.2,
    coverage: { frames: 16, openingMaxGap: 1, bodyMaxGap: 2, endingMaxGap: 2 },
    frames: [
      frame(0, "A presenter holds a phone with a cracked screen up to the camera.", [{ text: "Dropped it again?", role: "headline", box: { x: 10, y: 8, w: 80, h: 7 }, sizePct: 4, contrast: "high" }], [{ kind: "face", box: { x: 30, y: 20, w: 40, h: 25 }, label: "presenter" }]),
      frame(1, "Close-up of the cracked screen.", [{ text: "Dropped it again?", role: "headline", box: { x: 10, y: 8, w: 80, h: 7 }, sizePct: 4, contrast: "high" }]),
      frame(2, "Presenter speaks to camera.", [{ text: "This survives drops", role: "caption", box: { x: 8, y: 70, w: 84, h: 6 }, sizePct: 3, contrast: "high" }], [{ kind: "face", box: { x: 30, y: 20, w: 40, h: 25 }, label: "presenter" }]),
      frame(3, "The presenter opens the protector packet.", [{ text: "Protector", role: "label", box: { x: 30, y: 85, w: 40, h: 5 }, sizePct: 2, contrast: "medium" }], [{ kind: "product", box: { x: 30, y: 50, w: 40, h: 30 }, label: "screen protector packet" }], false, true),
      frame(6, "A phone falls onto concrete in slow motion.", [{ text: "2 m drop test", role: "caption", box: { x: 10, y: 72, w: 80, h: 6 }, sizePct: 3, contrast: "high" }], [], false, true),
      frame(12, "The packet is shown with its logo.", [], [{ kind: "logo", box: { x: 35, y: 40, w: 30, h: 8 }, label: "brand logo" }, { kind: "packshot", box: { x: 25, y: 35, w: 50, h: 40 }, label: "packet" }], true, true),
      frame(21, "End card with a button reading Shop now.", [{ text: "Shop now", role: "cta", box: { x: 25, y: 80, w: 50, h: 8 }, sizePct: 5, contrast: "high" }], [{ kind: "logo", box: { x: 35, y: 30, w: 30, h: 8 }, label: "brand logo" }], true, true),
      frame(23, "End card held.", [{ text: "Shop now", role: "cta", box: { x: 25, y: 80, w: 50, h: 8 }, sizePct: 5, contrast: "high" }], [], true, true),
    ],
    understanding: {
      creativeType: "UGC-style product demonstration",
      messagingAngle: "problem_solution",
      hookType: "question",
      hookDescription: "A presenter holds up a cracked phone and asks whether the viewer has dropped theirs.",
      offeringKind: "physical_product",
      offeringLabel: "phone screen protector",
      brandName: "Fixture Brand",
      primaryMessage: "This protector survives drops that crack glass.",
      valueProposition: "Survives a 2 m drop.",
      offer: null,
      claims: ["Survives drops that crack glass", "Tested from two metres, fifty times"],
      persuasion: ["demonstration", "statistics_specifics"],
      narrative: "problem_solution",
      cta: "Shop now",
      inferredAudience: { description: "smartphone owners who have broken a screen", basis: "Opening question about dropping a phone" },
      confidence: "high",
    },
    moments,
    beats: [
      { name: "Hook", start: 0, end: 3, score: 80, summary: "Cracked phone and a direct question." },
      { name: "Demonstration", start: 3, end: 15, score: 75, summary: "Packet opened, drop test shown." },
      { name: "Call to action", start: 15, end: 23.5, score: 60, summary: "End card with Shop now." },
    ],
    momentum: [{ t: 0, momentum: 80 }, { t: 6, momentum: 75 }, { t: 21, momentum: 50 }],
    context: { creativeType: "product", offering: "physical_product", presentation: "people_led", offeringLabel: "phone screen protector", basis: "fixture", archetype: "product_demonstration", productionStyle: "live_action", confidence: "high" },
    classification: null,
    tokens: { input: 0, output: 0 },
    ...over,
  };
}

const j = (key: JudgementKey, level: Level | null, over: Partial<Judgement> = {}): Judgement => ({
  key, placement: null, status: level === null ? "insufficient_evidence" : "assessed", level, evidenceIds: ["F@0"], observation: `Fixture observation for ${key}.`, rationale: `Fixture rationale for ${key}.`, issues: [], adjustments: [], ...over,
});

export function fixtureJudgements(placements: Platform[], over: Partial<Record<JudgementKey, Partial<Judgement> & { level?: Level | null }>> = {}): Judgements {
  const base: Record<Exclude<JudgementKey, "platform_native">, Level> = { text_legibility: 3, sound_off: 3, sound_on: 4, pacing: 3, hook: 3, message_clarity: 4, value_proposition: 3, product_brand: 2, audience_relevance: 3, credibility: 3, cta_objective: 3, narrative: 3 };
  const items: Judgement[] = (Object.keys(base) as (keyof typeof base)[]).map((k) => {
    const o = over[k] ?? {};
    return j(k, o.level !== undefined ? o.level : base[k], o);
  });
  items.find((x) => x.key === "product_brand")!.issues = over.product_brand?.issues ?? [{ problem: "The brand is first recognisable at 0:12, late for a sales objective.", edit: "Add the logo to the packet close-up at 0:03 so the brand is seen with the product.", evidenceIds: ["F@3", "M:firstBrand"], severity: "major" }];
  for (const p of placements) items.push(j("platform_native", over.platform_native?.level !== undefined ? over.platform_native.level : 3, { placement: p, ...(over.platform_native ?? {}) }));
  return { items, alternativeTests: [{ idea: "Test a version that opens on the drop test instead of the presenter.", rationale: "The drop test at 0:06 is the most striking moment.", evidenceIds: ["F@6"] }], summary: "Fixture summary: a clear problem-solution demonstration; the brand arrives late.", tokens: { input: 0, output: 0 } };
}
