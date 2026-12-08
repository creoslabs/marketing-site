// Which strategic criteria apply to a creative, and how to read them for what it is advertising.
//
// The model reports FACTS about the creative (what it promotes, how it is made). The rules below are code: they decide
// what follows from those facts, always with a stated reason. A criterion is only ever set aside by a rule in this
// file, never because the model said so, and a criterion is only set aside when it cannot be meaningfully applied.
// Where an equivalent exists (a service in place of a physical product) the criterion is kept and read as that.
//
// Applies from methodology 2.1.0 to analyses that recorded a creative context. Earlier analyses have none and are
// unaffected.

export const CREATIVE_TYPES = ["product", "service", "recruitment", "testimonial", "brand_awareness", "ugc", "educational", "lifestyle", "promotional", "b2b", "other"] as const;
export type CreativeType = (typeof CREATIVE_TYPES)[number];

// What the creative is promoting.
export const OFFERINGS = ["physical_product", "software", "service", "employer_role", "brand_only", "event", "content", "other"] as const;
export type Offering = (typeof OFFERINGS)[number];

// How the picture is made, which decides whether a person on screen is expected.
export const PRESENTATIONS = ["people_led", "animation_graphic", "screen_recording", "product_only", "mixed"] as const;
export type Presentation = (typeof PRESENTATIONS)[number];

// From methodology 2.2.0 the context also says how the creative is made and what it is, along several dimensions that
// can all be true at once (an animated product demonstration that is also offer-led). All optional: earlier analyses
// have none of it, and a model that cannot tell leaves it out, which the rules read as "unable to determine".
export const ARCHETYPES = ["ugc", "talking_head", "testimonial", "product_demonstration", "product_transformation", "lifestyle", "founder_led", "expert_explainer", "educational", "brand_storytelling", "recruitment", "offer_led", "problem_solution", "comparison", "case_study", "humour", "event_promotion", "service_demonstration", "static_product", "static_testimonial", "other"] as const;
export type Archetype = (typeof ARCHETYPES)[number];
export const PRODUCTION_STYLES = ["live_action", "animation", "motion_graphics", "stop_motion", "screen_recording", "photography", "mixed_media", "ai_generated", "typography_led", "cinematic", "documentary", "other"] as const;
export type ProductionStyle = (typeof PRODUCTION_STYLES)[number];
export const AUDIO_INTENTS = ["spoken_dialogue", "voiceover", "music_led", "sound_effects", "mixed", "silent_visual", "unknown"] as const;
export type AudioIntent = (typeof AUDIO_INTENTS)[number];
export const CONFIDENCE = ["high", "medium", "low"] as const;
export type Confidence = (typeof CONFIDENCE)[number];

// The creative archetypes where a person on screen, speaking or showing themselves, is the point of the format.
export const HUMAN_LED: Archetype[] = ["ugc", "talking_head", "testimonial", "founder_led", "expert_explainer", "case_study"];
// Where a measured, unhurried edit is a deliberate choice rather than a lack of one.
export const DELIBERATE_PACE: Archetype[] = ["testimonial", "brand_storytelling", "educational", "expert_explainer", "case_study", "static_testimonial"];

export type CreativeContext = {
  creativeType: CreativeType;
  offering: Offering;
  presentation: Presentation;
  // 2.2.0 and later. What the creative is, along independent dimensions.
  archetype?: Archetype | null;
  secondaryArchetypes?: Archetype[];
  productionStyle?: ProductionStyle | null;
  audioIntent?: AudioIntent | null;
  // How sure the reading is. Low confidence never exempts a creative: the rules fall back to assessing it.
  confidence?: Confidence | null;
  // Dimensions a person has corrected. These outrank the inferred reading and are recorded as theirs.
  confirmed?: Partial<Record<"archetype" | "productionStyle" | "offering" | "audioIntent", true>>;
  // What the offering is, in a few words, as the creative shows it ("aged care roles", "a pair of running shoes").
  offeringLabel: string;
  // Why the model chose these, from what is visible.
  basis: string;
};

export const CONTEXT_SCHEMA = {
  type: "object" as const,
  description: "What this creative is, judged only from what is visible. State facts about the creative; do not decide how it should be scored.",
  properties: {
    creativeType: { type: "string", enum: [...CREATIVE_TYPES], description: "The kind of creative it is." },
    offering: { type: "string", enum: [...OFFERINGS], description: "What it promotes: a physical product, software, a service, an employer or role, only a brand, an event, or information/content." },
    presentation: { type: "string", enum: [...PRESENTATIONS], description: "How it is made: led by people on screen, animation or graphics, a screen recording, product only, or a mix." },
    offeringLabel: { type: "string", description: "What the offering is, in at most six words, as the creative itself shows it." },
    basis: { type: "string", description: "One sentence naming what in the frames supports these choices." },
    archetype: { type: "string", enum: [...ARCHETYPES], description: "The main kind of ad it is (a UGC video, a product demonstration, a testimonial, brand storytelling, ...). Pick the one that best fits; use 'other' if none does." },
    secondaryArchetypes: { type: "array", maxItems: 2, items: { type: "string", enum: [...ARCHETYPES] }, description: "Up to two more that also apply (an animated product demonstration can also be offer-led). Leave empty if none." },
    productionStyle: { type: "string", enum: [...PRODUCTION_STYLES], description: "How the picture is made." },
    audioIntent: { type: "string", enum: [...AUDIO_INTENTS], description: "What the sound seems designed to do. Use 'unknown' if you cannot tell from frames alone; you cannot hear it." },
    confidence: { type: "string", enum: [...CONFIDENCE], description: "How sure you are of the reading above. Use 'low' when the frames are ambiguous." },
  },
  required: ["creativeType", "offering", "presentation", "offeringLabel", "basis"],
};

// Whatever came back is checked against the allowed values: anything else is no context, never a guess.
export function sanitiseContext(raw: unknown): CreativeContext | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const pick = <T extends string>(v: unknown, allowed: readonly T[]): T | null => (typeof v === "string" && (allowed as readonly string[]).includes(v) ? (v as T) : null);
  const creativeType = pick(r.creativeType, CREATIVE_TYPES);
  const offering = pick(r.offering, OFFERINGS);
  const presentation = pick(r.presentation, PRESENTATIONS);
  if (!creativeType || !offering || !presentation) return null;
  const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const archetype = pick(r.archetype, ARCHETYPES);
  const productionStyle = pick(r.productionStyle, PRODUCTION_STYLES);
  const audioIntent = pick(r.audioIntent, AUDIO_INTENTS);
  const confidence = pick(r.confidence, CONFIDENCE);
  const secondary = Array.isArray(r.secondaryArchetypes) ? r.secondaryArchetypes.map((x) => pick(x, ARCHETYPES)).filter((x): x is Archetype => !!x && x !== archetype).slice(0, 2) : [];
  const confirmed: NonNullable<CreativeContext["confirmed"]> = {};
  if (r.confirmed && typeof r.confirmed === "object") for (const k of ["archetype", "productionStyle", "offering", "audioIntent"] as const) if ((r.confirmed as Record<string, unknown>)[k] === true) confirmed[k] = true;
  return {
    creativeType, offering, presentation, offeringLabel: text(r.offeringLabel, 60), basis: text(r.basis, 240),
    ...(archetype ? { archetype } : {}), ...(secondary.length ? { secondaryArchetypes: secondary } : {}), ...(productionStyle ? { productionStyle } : {}),
    ...(audioIntent ? { audioIntent } : {}), ...(confidence ? { confidence } : {}), ...(Object.keys(confirmed).length ? { confirmed } : {}),
  };
}

// "optional" is a technique the creative has not used because it reaches the same outcome another way. It is set aside
// like "not applicable" (it carries no weight and asks for no change) but is named for what it is.
export type Applicability =
  | { applicable: true; assessedAs?: string; cap?: boolean }
  | { applicable: false; rationale: string; optional?: boolean };

// What the file itself says, independent of what the model thinks the creative is.
export type FileFacts = { audio?: "detected" | "silent" | "no_track" | string | null };

const OFFERING_FIRST_SHOWN: Record<Offering, string> = {
  physical_product: "product first appearance",
  software: "product first appearance",
  service: "service first shown",
  employer_role: "role or workplace first shown",
  brand_only: "brand first appearance",
  event: "event first shown",
  content: "subject first shown",
  other: "offering first appearance",
};

const OFFERING_FRAMING: Record<Offering, string> = {
  physical_product: "product framing and legibility",
  software: "product framing and legibility",
  service: "service framing and legibility",
  employer_role: "role or workplace framing and legibility",
  brand_only: "brand framing and legibility",
  event: "event framing and legibility",
  content: "subject framing and legibility",
  other: "offering framing and legibility",
};

// A reading that says nothing about the creative, so only the file's own facts can change a rule.
const FACTS_ONLY: CreativeContext = { creativeType: "other", offering: "other", presentation: "mixed", offeringLabel: "", basis: "", confidence: "low" };
const isHumanLed = (ctx: CreativeContext) => (ctx.archetype && HUMAN_LED.includes(ctx.archetype)) || (ctx.secondaryArchetypes ?? []).some((a) => HUMAN_LED.includes(a));
const noSound = (f?: FileFacts) => f?.audio === "no_track" || f?.audio === "silent";

// Methodology 2.2.0. What follows from what the creative IS, never from a model's say-so alone, and never as a way out of
// the strategic outcome: only which technique is expected changes. A low-confidence reading exempts nothing.
function contextual(criterion: string, ctx: CreativeContext | null, facts: FileFacts | undefined): Applicability | null {
  // What the file says needs no reading of the creative: a file with no sound is silent whatever it is.
  if (!ctx) return criterion === "Hook window audio onset" || criterion === "Sound-off redundancy" || criterion === "On-screen text coverage" ? contextual(criterion, FACTS_ONLY, facts) : null;
  const sure = ctx.confidence !== "low" || ctx.confirmed?.archetype;
  switch (criterion) {
    case "Hook window face detected": {
      if (isHumanLed(ctx)) return { applicable: true };
      const nonHuman = ctx.presentation === "animation_graphic" || ctx.presentation === "screen_recording" || ctx.presentation === "product_only" || ["animation", "motion_graphics", "stop_motion", "typography_led", "screen_recording"].includes(ctx.productionStyle ?? "");
      if (nonHuman && sure) return { applicable: false, optional: true, rationale: "A person on screen is one way to capture attention. This execution uses another, so it is an optional technique here, not a requirement." };
      return null;
    }
    case "Hook window audio onset":
      if (noSound(facts) ) return { applicable: false, optional: true, rationale: facts?.audio === "no_track" ? "The file has no audio track, so this is a silent, visually driven creative. Opening audio is not expected." : "The audio is silent throughout, so this is a visually driven creative. Opening audio is not expected." };
      return null;
    case "Sound-off redundancy":
      if (noSound(facts)) return { applicable: false, rationale: "There is no sound to lose: the creative already has to work in silence. How clearly its message reads is assessed under the messaging checks." };
      return null;
    case "On-screen text coverage":
      if (noSound(facts)) return { applicable: true, assessedAs: "how much of the message is carried by on-screen text, with no dialogue to caption" };
      return null;
    case "Native feel vs polished ad": {
      if (ctx.archetype === "ugc" || ctx.productionStyle === "live_action") return { applicable: true, cap: true };
      if (sure) return { applicable: false, optional: true, rationale: "Looking native to the platform is one valid approach, not the only one. Animation, motion graphics and polished production all work in feeds, so a polished style is not counted against this creative." };
      return { applicable: true, cap: true };
    }
    case "Cut frequency vs platform pacing":
      if (sure && ((ctx.archetype && DELIBERATE_PACE.includes(ctx.archetype)) || ["cinematic", "documentary"].includes(ctx.productionStyle ?? ""))) return { applicable: true, cap: true, assessedAs: "pace for this style, where a measured edit can be deliberate" };
      return null;
    default:
      return null;
  }
}

export function applicabilityOf(criterion: string, ctx: CreativeContext | null | undefined, facts?: FileFacts, contextualRules = false): Applicability {
  if (contextualRules) {
    const c = contextual(criterion, ctx ?? null, facts);
    if (c) return c;
  }
  if (!ctx) return { applicable: true };
  // From 2.2.0 an uncertain reading exempts nothing: only a confident (or user-confirmed) one can set a check aside.
  if (contextualRules && ctx.confidence === "low" && !ctx.confirmed?.archetype) {
    const r = legacyApplicability(criterion, ctx);
    return r.applicable ? r : { applicable: true };
  }
  return legacyApplicability(criterion, ctx);
}

function legacyApplicability(criterion: string, ctx: CreativeContext): Applicability {
  switch (criterion) {
    case "Product first appearance":
      // Never set aside: a viewer needs to see what is being offered, whatever it is.
      return ctx.offering === "physical_product" || ctx.offering === "software" ? { applicable: true } : { applicable: true, assessedAs: OFFERING_FIRST_SHOWN[ctx.offering] };
    case "Product visible duration":
      if (ctx.offering === "brand_only") return { applicable: false, rationale: "This creative promotes a brand rather than a specific product or service, so there is nothing specific to keep in view. When the brand first appears is still assessed." };
      if (ctx.offering === "content") return { applicable: false, rationale: "This creative shares information rather than promoting a product or service, so there is no offering to keep in view." };
      return ctx.offering === "physical_product" || ctx.offering === "software" ? { applicable: true } : { applicable: true, assessedAs: OFFERING_FIRST_SHOWN[ctx.offering].replace("first shown", "kept in view").replace("first appearance", "kept in view") };
    case "Product framing & legibility":
      if (ctx.offering === "brand_only" || ctx.offering === "content") return { applicable: true, assessedAs: OFFERING_FRAMING[ctx.offering] };
      return ctx.offering === "physical_product" || ctx.offering === "software" ? { applicable: true } : { applicable: true, assessedAs: OFFERING_FRAMING[ctx.offering] };
    case "Hook window face detected":
      if (ctx.presentation === "animation_graphic") return { applicable: false, rationale: "This creative is animation or graphics, where a human face is not expected." };
      if (ctx.presentation === "screen_recording") return { applicable: false, rationale: "This creative is a screen recording, where a human face is not expected." };
      if (ctx.presentation === "product_only") return { applicable: false, rationale: "This creative shows the product without people, so an early human face is not expected." };
      return { applicable: true };
    default:
      return { applicable: true };
  }
}

// One line for the report: what Signal took this creative to be.
export function describeContext(ctx: CreativeContext): string {
  const t = ctx.creativeType.replace(/_/g, " ");
  const label = ctx.offeringLabel ? ` promoting ${ctx.offeringLabel}` : "";
  return `Read as ${/^[aeiou]/.test(t) ? "an" : "a"} ${t} creative${label}.`;
}
