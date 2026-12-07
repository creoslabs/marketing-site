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

export type CreativeContext = {
  creativeType: CreativeType;
  offering: Offering;
  presentation: Presentation;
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
  return { creativeType, offering, presentation, offeringLabel: text(r.offeringLabel, 60), basis: text(r.basis, 240) };
}

export type Applicability =
  | { applicable: true; assessedAs?: string }
  | { applicable: false; rationale: string };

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

export function applicabilityOf(criterion: string, ctx: CreativeContext | null | undefined): Applicability {
  if (!ctx) return { applicable: true };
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
