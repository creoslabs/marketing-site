// Methodology 3.0.0: the evidence layer.
//
// Evidence is what is true of the FILE, whoever assesses it and for whatever purpose: measurements read by code (size, length,
// codec, sound, cuts, movement, speech with timestamps) and observations read from sampled frames by the model (on-screen text and
// where it sits, faces, products, logos, what each frame shows, when things first appear). It never contains a judgement of quality
// and never knows the objective, the placements or the brand profile, so it is reused whenever the same file is assessed again.
//
// Observations from sampled frames are reported as what they are: "first observed in the frame at 0:04", never "appears at 0:03.6".
// Every item has an id the contextual assessment must cite (assess-validate.ts rejects a judgement that cites nothing real).
//
// Pure types and helpers: no I/O.

import { boundText, boundWords, quoteText } from "../editorial";
import type { AudioEvidence } from "../audio-evidence";
import type { CreativeContext } from "../applicability";
import type { Classification } from "../taxonomy";
import type { Beat, MomentumPoint } from "@/app/signal/data";

// A box in percent of the frame (0-100): left, top, width, height.
export type Box = { x: number; y: number; w: number; h: number };

export const TEXT_ROLES = ["headline", "caption", "subtitle", "offer", "cta", "brand", "price", "legal", "label", "other"] as const;
export type TextRole = (typeof TEXT_ROLES)[number];

export const ELEMENT_KINDS = ["face", "person", "product", "packshot", "logo", "brand_name", "cta_button", "screen_ui", "other"] as const;
export type ElementKind = (typeof ELEMENT_KINDS)[number];

export type TextBlock = {
  text: string;
  role: TextRole;
  box: Box;
  // Approximate height of the text's capital letters, as a percent of the frame's height. An estimate from a sampled frame.
  sizePct: number;
  contrast: "high" | "medium" | "low";
};

export type KeyElement = { kind: ElementKind; box: Box; label: string };

export type FrameObservation = {
  // Seconds into a video; for a static image 0; for a carousel the card number (1, 2, ...).
  t: number;
  description: string;
  text: TextBlock[];
  elements: KeyElement[];
  brandVisible: boolean;
  productVisible: boolean;
};

// When something first appears. `frameT` is the earliest sampled frame that shows it (seen, not measured); `speechAt` is the start of
// the first transcript segment that says it (measured by the transcriber, to its segment precision).
export type Moment = { frameT: number | null; speechAt: number | null; what: string };
export const MOMENT_KEYS = ["firstHook", "firstProduct", "firstBrand", "primaryMessage", "valueProposition", "offer", "cta"] as const;
export type MomentKey = (typeof MOMENT_KEYS)[number];
export const MOMENT_LABEL: Record<MomentKey, string> = {
  firstHook: "First meaningful hook",
  firstProduct: "Product or service first shown",
  firstBrand: "Brand first recognisable",
  primaryMessage: "Primary message introduced",
  valueProposition: "Value proposition introduced",
  offer: "Offer appears",
  cta: "Call to action appears",
};

export const HOOK_TYPES = ["question", "bold_claim", "problem", "curiosity_gap", "striking_visual", "transformation", "humour", "direct_address", "social_proof", "offer_first", "product_reveal", "story_open", "pattern_interrupt", "none", "other"] as const;
export type HookType = (typeof HOOK_TYPES)[number];

export const MESSAGING_ANGLES = ["problem_solution", "benefit_led", "feature_led", "emotional", "aspirational", "social_proof", "comparison", "offer_led", "educational", "brand_values", "urgency", "entertainment", "other"] as const;
export type MessagingAngle = (typeof MESSAGING_ANGLES)[number];

export const NARRATIVES = ["problem_solution", "demonstration", "testimonial_story", "before_after", "listicle", "tease_reveal", "montage", "single_scene", "sequence_of_cards", "single_image", "other"] as const;
export type Narrative = (typeof NARRATIVES)[number];

export const PERSUASION = ["demonstration", "testimonial", "expert_authority", "statistics_specifics", "reviews_ratings", "social_proof", "guarantee", "scarcity", "urgency", "price_value", "comparison", "before_after", "awards_press", "none"] as const;
export type Persuasion = (typeof PERSUASION)[number];

// What the creative is and says, inferred from the asset alone. Every field is an inference and is labelled so wherever shown.
export type Understanding = {
  creativeType: string;
  messagingAngle: MessagingAngle;
  hookType: HookType;
  hookDescription: string;
  offeringKind: CreativeContext["offering"];
  offeringLabel: string;
  brandName: string | null;
  primaryMessage: string | null;
  valueProposition: string | null;
  offer: string | null;
  claims: string[];
  persuasion: Persuasion[];
  narrative: Narrative;
  cta: string | null;
  // Who the creative appears to be for, and why. Inferred, never verified: reported, never scored.
  inferredAudience: { description: string; basis: string } | null;
  confidence: "high" | "medium" | "low";
};

// `heardAs`: what the transcriber wrote, when a recognised brand name in the line was spelled as the brand does (brand-names.ts).
import type { UncertainSpan } from "./speech-quality";
export type SpeechSegment = { start: number; end: number; text: string; heardAs?: string };
export type SpeechEvidenceV3 =
  | { status: "transcribed"; model: string; language: string | null; segments: SpeechSegment[]; words?: { start: number; end: number; word: string }[]; uncertain?: UncertainSpan[] }
  | { status: "no_speech"; model: string; uncertain?: UncertainSpan[] }
  | { status: "not_measured"; reason: string };

export type FileFacts = {
  width: number;
  height: number;
  durationSeconds: number | null;
  sizeBytes: number | null;
  container: string | null;
  videoCodec: string | null;
  audioCodec: string | null;
  pixelFormat: string | null;
  frameRate: number | null;
  bitrateKbps: number | null;
};

// How finely the sampled frames cover each part of a video: the widest gap between neighbouring frames, in seconds.
export type Coverage = { frames: number; openingMaxGap: number | null; bodyMaxGap: number | null; endingMaxGap: number | null };

export type AssetEvidence = {
  // Set when the model's description of the frames could not support an assessment after the bounded retries (evidence-prompt.ts).
  problem?: string;
  evidenceVersion: string;
  aiVersion: string;
  format: "video" | "static" | "carousel";
  file: FileFacts;
  // Per card for a carousel, in order.
  cards?: { width: number; height: number }[];
  audio: AudioEvidence | null;
  speech: SpeechEvidenceV3;
  cuts: { times: number[]; minimum: boolean } | null;
  motionOnsetSeconds: number | null;
  coverage: Coverage;
  frames: FrameObservation[];
  understanding: Understanding | null;
  moments: Record<MomentKey, Moment>;
  beats: Beat[];
  momentum: MomentumPoint[];
  // The 2.x reading of the creative, kept so applicability rules and the library's classification keep working.
  context: CreativeContext | null;
  classification: Classification | null;
  tokens: { input: number; output: number };
};

// ---------------------------------------------------------------------
// Frame plan
// ---------------------------------------------------------------------

export const V3_FRAME_CAP = 16;

// Whole-second frame times for a video. Short clips: one a second. Longer clips: every second through the opening (to the longest
// hook window), two frames in the final seconds where calls to action and brand sign-offs sit, and the body spread evenly, each body
// frame moved onto a nearby detected shot change where there is one, so new shots are seen rather than missed.
export function planFrameTimesV3(durationSeconds: number, hookWindowSeconds: number, cutTimes: number[] = [], cap: number = V3_FRAME_CAP): number[] {
  const d = Math.max(0, durationSeconds);
  const safeEnd = Math.max(0, Math.floor(Math.max(0, d - 0.5)));
  if (safeEnd + 1 <= cap) return Array.from({ length: safeEnd + 1 }, (_, i) => i);
  const window = Math.max(1, Math.min(Math.ceil(hookWindowSeconds), safeEnd));
  const opening: number[] = [];
  // Every second through the opening (up to 5 s, YouTube In-Stream's skip point), so no opening gap exceeds one second.
  for (let s = 0; s <= Math.min(window, 5); s++) opening.push(s);
  const ending = [...new Set([Math.max(opening[opening.length - 1] + 1, safeEnd - 2), safeEnd])];
  const bodyFrom = opening[opening.length - 1];
  const bodyTo = ending[0];
  const slots = Math.max(0, cap - opening.length - ending.length);
  const body: number[] = [];
  if (slots > 0 && bodyTo - bodyFrom > 1) {
    const step = (bodyTo - bodyFrom) / (slots + 1);
    const shots = [...new Set(cutTimes.map((c) => Math.ceil(c)))].filter((c) => c > bodyFrom && c < bodyTo).sort((a, b) => a - b);
    for (let i = 1; i <= slots; i++) {
      const target = bodyFrom + step * i;
      const near = shots.find((c) => Math.abs(c - target) <= step * 0.4 && !body.includes(c));
      body.push(near ?? Math.round(target));
    }
  }
  return [...new Set([...opening, ...body, ...ending])].filter((t) => t >= 0 && t <= safeEnd).sort((a, b) => a - b).slice(0, cap);
}

export function coverageOf(frameTimes: number[], durationSeconds: number | null, hookWindowSeconds: number): Coverage {
  const ts = [...new Set(frameTimes)].sort((a, b) => a - b);
  if (durationSeconds == null || durationSeconds <= 0 || ts.length === 0) return { frames: ts.length, openingMaxGap: null, bodyMaxGap: null, endingMaxGap: null };
  const gaps = (from: number, to: number) => {
    const inside = ts.filter((t) => t >= from && t <= to);
    const points = [from, ...inside, to];
    let worst = 0;
    for (let i = 1; i < points.length; i++) worst = Math.max(worst, points[i] - points[i - 1]);
    return Math.round(worst * 10) / 10;
  };
  const end = durationSeconds;
  const w = Math.min(hookWindowSeconds, end);
  const tailFrom = Math.max(w, end - 3);
  return { frames: ts.length, openingMaxGap: gaps(0, w), bodyMaxGap: tailFrom > w ? gaps(w, tailFrom) : null, endingMaxGap: gaps(tailFrom, end) };
}

// ---------------------------------------------------------------------
// Reading the evidence
// ---------------------------------------------------------------------

// When a moment first happens, combining what was heard and what was seen. Speech is measured to the transcriber's segment start,
// a frame only says "by this frame", so the earlier of the two is the best available bound.
export function momentAt(m: Moment | undefined): { at: number | null; basis: "speech" | "frames" | "none" } {
  if (!m) return { at: null, basis: "none" };
  const a = m.speechAt;
  const b = m.frameT;
  if (a == null && b == null) return { at: null, basis: "none" };
  if (a != null && (b == null || a <= b)) return { at: a, basis: "speech" };
  return { at: b, basis: "frames" };
}

// The clear space between each edge of the frame and the nearest key content (text that is not legal fine print, logos, products,
// packshots, faces, CTA buttons), as percentages. Null when nothing key is in the frame.
const KEY_KINDS: ElementKind[] = ["face", "product", "packshot", "logo", "brand_name", "cta_button"];
export function clearanceOf(f: FrameObservation): { top: number; bottom: number; left: number; right: number } | null {
  const boxes = [...f.text.filter((t) => t.role !== "legal").map((t) => t.box), ...f.elements.filter((e) => KEY_KINDS.includes(e.kind)).map((e) => e.box)];
  if (boxes.length === 0) return null;
  const top = Math.min(...boxes.map((b) => b.y));
  const left = Math.min(...boxes.map((b) => b.x));
  const bottom = Math.min(...boxes.map((b) => 100 - (b.y + b.h)));
  const right = Math.min(...boxes.map((b) => 100 - (b.x + b.w)));
  const c = (n: number) => Math.max(0, Math.min(100, Math.round(n * 10) / 10));
  return { top: c(top), bottom: c(bottom), left: c(left), right: c(right) };
}

// From 3.0.1: only content a viewer would miss if the interface covered it. Headlines, captions, subtitles, offers, calls to action,
// brand names, prices and legal lines count (a disclaimer under the interface is a real problem); incidental text read off packaging or
// signage ("label", "other") does not. Products, packshots, logos, brand names and CTA buttons count, unless they fill most of the frame
// (intentional full-bleed imagery stays recognisable when an edge is covered). A face or person is framing, not content at risk.
const MEANINGFUL_TEXT = new Set(["headline", "caption", "subtitle", "offer", "cta", "brand", "price", "legal"]);
const MEANINGFUL_KINDS: ElementKind[] = ["product", "packshot", "logo", "brand_name", "cta_button"];
// How much it matters that an element is covered (SIG-020, owner decision 17 Dec): 1 mandatory disclosures, 2 the headline (claims and
// the primary message), 3 offers, prices and calls to action, 4 the product and brand, 5 supporting captions and subtitles, 6 anything else.
export type KeyBox = { box: Box; what: string; name: string; priority: 1 | 2 | 3 | 4 | 5 | 6 };
const TEXT_PRIORITY: Record<string, KeyBox["priority"]> = { legal: 1, headline: 2, offer: 3, price: 3, cta: 3, brand: 4, caption: 5, subtitle: 5 };
const KIND_PRIORITY: Partial<Record<ElementKind, KeyBox["priority"]>> = { cta_button: 3, product: 4, packshot: 4, logo: 4, brand_name: 4 };
// An element's own name, without what it is doing in the frame ("the purple product box held upside down" → "the purple product box"),
// so a heading never stacks a pose with a direction.
export function elementName(label: string): string {
  return label
    .replace(/\s+(?:held|shown|placed|positioned|sitting|stacked|upside[- ]down|seen|appearing|lying|propped|being|tilted|angled|turned|facing|visible|partly|partially|cropped|in (?:the|a|her|his|their) (?:hand|hands|frame|corner|background|foreground)|on (?:the|a) (?:table|counter|shelf|sink|screen)|at (?:the )?(?:bottom|top|left|right|edge)|near (?:the )?(?:bottom|top|edge)|with\b|beside\b|next to\b)\b.*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}
export function meaningfulBoxes(f: FrameObservation): KeyBox[] {
  const text = f.text
    .filter((t) => MEANINGFUL_TEXT.has(t.role) && t.text.trim().length > 0)
    .map((t) => {
      const noun = t.role === "cta" ? "call to action" : t.role === "legal" ? "disclaimer" : t.role;
      // A placeholder the reading wrote for text it could not read ("[small legal text, illegible]") is not a quotation.
      const placeholder = /^\s*\[[^\]]*\]\s*$/.test(t.text);
      return { box: t.box, what: placeholder ? `the ${noun}` : `the ${noun} “${quoteText(t.text)}”`, name: `the ${noun}`, priority: TEXT_PRIORITY[t.role] ?? 6 };
    });
  const els = f.elements
    .filter((e) => MEANINGFUL_KINDS.includes(e.kind) && e.box.w * e.box.h < 5000)
    .map((e) => {
      const name = `the ${elementName(e.label ? e.label : e.kind.replace("_", " "))}`;
      return { box: e.box, what: name, name, priority: KIND_PRIORITY[e.kind] ?? 6 };
    });
  return [...text, ...els];
}

export function hasOnScreenText(e: AssetEvidence): boolean {
  return e.frames.some((f) => f.text.some((t) => t.role !== "legal" && t.text.trim().length > 0));
}

export function hasSpeech(e: AssetEvidence): boolean {
  return e.speech.status === "transcribed" && e.speech.segments.some((s) => s.text.trim().length > 0);
}

export function isSilentFile(e: AssetEvidence): boolean {
  return e.audio?.status === "no_track" || e.audio?.status === "silent";
}

// Ids the assessment may cite. F@<t> a frame; T@<t>#<n> a text block in it; S<n> a speech segment; M:<moment>; X:<measure>.
export function evidenceIds(e: AssetEvidence): Set<string> {
  const ids = new Set<string>();
  for (const f of e.frames) {
    ids.add(`F@${f.t}`);
    f.text.forEach((_, i) => ids.add(`T@${f.t}#${i + 1}`));
  }
  if (e.speech.status === "transcribed") e.speech.segments.forEach((_, i) => ids.add(`S${i + 1}`));
  for (const k of MOMENT_KEYS) ids.add(`M:${k}`);
  for (const x of ["file", "audio", "speech", "cuts", "motion", "understanding"]) ids.add(`X:${x}`);
  return ids;
}

// The timestamp an evidence id points at, when it points at one.
export function timeOfEvidence(id: string, e: AssetEvidence): number | null {
  const f = id.match(/^[FT]@(\d+(?:\.\d+)?)/);
  if (f) return Number(f[1]);
  const s = id.match(/^S(\d+)$/);
  if (s && e.speech.status === "transcribed") return e.speech.segments[Number(s[1]) - 1]?.start ?? null;
  const m = id.match(/^M:(\w+)$/);
  if (m && (MOMENT_KEYS as readonly string[]).includes(m[1])) return momentAt(e.moments[m[1] as MomentKey]).at;
  return null;
}

// ---------------------------------------------------------------------
// Sanitising what the model returned
// ---------------------------------------------------------------------

const clampPct = (n: unknown) => (typeof n === "number" && Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : 0);
const pick = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T => (typeof v === "string" && (allowed as readonly string[]).includes(v) ? (v as T) : fallback);
// Labels and verbatim text are cut at a word boundary; descriptions a person reads are bounded by whole sentences (lib/signal/editorial.ts).
const str = (v: unknown, max = 300) => boundWords(v, max);
const prose = (v: unknown, max = 300) => boundText(v, max);
const strOrNull = (v: unknown, max = 300) => {
  const s = str(v, max);
  return s && !/^(none|null|n\/a|not (?:present|shown|stated))\.?$/i.test(s) ? s : null;
};

function box(raw: unknown): Box {
  const r = (raw ?? {}) as Record<string, unknown>;
  const x = clampPct(r.x);
  const y = clampPct(r.y);
  return { x, y, w: Math.min(100 - x, clampPct(r.w)), h: Math.min(100 - y, clampPct(r.h)) };
}

// The frame an observation is about. The model is asked for the exact time it was given, but answers sometimes carry it as a string
// ("12"), as a near miss (12.4 for 12) or, for a single image, as anything at all. Each of those is still the same frame; dropping it
// left a static creative with no evidence (no text, no product) while the rest of the analysis described it. Anything that cannot be
// matched to a frame within half a second is not guessed.
export function frameTimeOf(raw: unknown, frameTimes: number[]): number | null {
  if (frameTimes.length === 1) return frameTimes[0];
  const n = typeof raw === "number" ? raw : typeof raw === "string" && raw.trim() !== "" ? Number(raw.replace(/s$/i, "")) : NaN;
  if (!Number.isFinite(n)) return null;
  let best: number | null = null;
  for (const t of frameTimes) if (Math.abs(t - n) <= 0.5 && (best === null || Math.abs(t - n) < Math.abs(best - n))) best = t;
  return best;
}

// A list, or a list the model wrote as a JSON string. Anything else is no list.
export function asList(v: unknown): unknown[] {
  if (Array.isArray(v)) return v;
  if (typeof v === "string") {
    try {
      const parsed: unknown = JSON.parse(v);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

export function sanitiseFrames(raw: unknown, frameTimes: number[]): FrameObservation[] {
  const allowed = new Set(frameTimes);
  const list = asList(raw);
  const out = new Map<number, FrameObservation>();
  for (const item of list) {
    const r = (item ?? {}) as Record<string, unknown>;
    const t = frameTimeOf(r.t, frameTimes);
    if (t === null || !allowed.has(t) || out.has(t)) continue;
    const text = asList(r.text)
      .map((x) => {
        const b = (x ?? {}) as Record<string, unknown>;
        return { text: str(b.text, 200), role: pick(b.role, TEXT_ROLES, "other"), box: box(b.box), sizePct: Math.round(clampPct(b.sizePct) * 10) / 10, contrast: pick(b.contrast, ["high", "medium", "low"] as const, "medium") };
      })
      .filter((x) => x.text.length > 0)
      .slice(0, 12);
    const elements = asList(r.elements)
      .map((x) => {
        const b = (x ?? {}) as Record<string, unknown>;
        return { kind: pick(b.kind, ELEMENT_KINDS, "other"), box: box(b.box), label: str(b.label, 80) };
      })
      .slice(0, 12);
    out.set(t, { t, description: prose(r.description, 240), text, elements, brandVisible: r.brandVisible === true, productVisible: r.productVisible === true });
  }
  return [...out.values()].sort((a, b) => a.t - b.t);
}

export function sanitiseUnderstanding(raw: unknown): Understanding | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const list = <T extends string>(v: unknown, allowed: readonly T[]) => (Array.isArray(v) ? [...new Set(v.filter((x): x is T => typeof x === "string" && (allowed as readonly string[]).includes(x)))] : []);
  const audience = r.inferredAudience && typeof r.inferredAudience === "object" ? (r.inferredAudience as Record<string, unknown>) : null;
  const OFFERINGS = ["physical_product", "software", "service", "employer_role", "brand_only", "event", "content", "other"] as const;
  return {
    creativeType: str(r.creativeType, 60) || "other",
    messagingAngle: pick(r.messagingAngle, MESSAGING_ANGLES, "other"),
    hookType: pick(r.hookType, HOOK_TYPES, "other"),
    hookDescription: prose(r.hookDescription, 240),
    offeringKind: pick(r.offeringKind, OFFERINGS, "other"),
    offeringLabel: str(r.offeringLabel, 80),
    brandName: strOrNull(r.brandName, 80),
    primaryMessage: strOrNull(r.primaryMessage),
    valueProposition: strOrNull(r.valueProposition),
    offer: strOrNull(r.offer),
    claims: (Array.isArray(r.claims) ? r.claims : []).map((c) => str(c, 160)).filter(Boolean).slice(0, 8),
    persuasion: list(r.persuasion, PERSUASION).filter((p) => p !== "none"),
    narrative: pick(r.narrative, NARRATIVES, "other"),
    cta: strOrNull(r.cta, 160),
    inferredAudience: audience && str(audience.description) ? { description: str(audience.description, 200), basis: prose(audience.basis, 240) } : null,
    confidence: pick(r.confidence, ["high", "medium", "low"] as const, "medium"),
  };
}

// A moment is kept only if it points at a frame that was provided, or a transcript segment that exists.
export function sanitiseMoments(raw: unknown, frameTimes: number[], speech: SpeechEvidenceV3): Record<MomentKey, Moment> {
  const r = (raw ?? {}) as Record<string, unknown>;
  const frames = new Set(frameTimes);
  const segments = speech.status === "transcribed" ? speech.segments : [];
  const out = {} as Record<MomentKey, Moment>;
  for (const k of MOMENT_KEYS) {
    const m = (r[k] ?? {}) as Record<string, unknown>;
    const frameT = typeof m.frameT === "number" && frames.has(m.frameT) ? m.frameT : null;
    const seg = typeof m.speechSegment === "number" && Number.isInteger(m.speechSegment) ? segments[m.speechSegment - 1] : undefined;
    out[k] = { frameT, speechAt: seg ? Math.round(seg.start * 10) / 10 : null, what: prose(m.what, 200) };
  }
  return out;
}

export function emptyMoments(): Record<MomentKey, Moment> {
  const out = {} as Record<MomentKey, Moment>;
  for (const k of MOMENT_KEYS) out[k] = { frameT: null, speechAt: null, what: "" };
  return out;
}
