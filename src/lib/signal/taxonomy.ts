// A controlled taxonomy for describing creative: the same labels for every asset, so a workspace can be filtered and summarised
// without free-text variants ("social proof", "Social-Proof", "testimonials"). It can be extended by adding a value here (and
// bumping TAXONOMY_VERSION); stored values that are no longer in the list are shown as they were, never rewritten.
//
// What the analysis infers is stored with the analysis and is never edited. A person's correction is stored separately and wins
// in the interface; the inferred value stays visible so a disagreement can be seen. Nothing here is forced: "unclear" is a valid
// answer and is the right one when the evidence does not support a label.

export const TAXONOMY_VERSION = 1;

export type Dimension = {
  key: string;
  label: string;
  // Values the model may choose from. The model may always answer "unclear".
  values: { value: string; label: string }[];
  // Dimensions whose answer should come with the evidence it rests on.
  evidence: boolean;
};

const v = (value: string, label: string) => ({ value, label });

export const DIMENSIONS: Dimension[] = [
  {
    key: "visualFormat",
    label: "Visual format",
    evidence: true,
    values: [
      v("talking_head", "Talking head"), v("product_demo", "Product demonstration"), v("testimonial", "Testimonial"), v("ugc", "UGC"), v("montage", "Montage"),
      v("lifestyle", "Lifestyle"), v("screen_recording", "Screen recording"), v("expert_explainer", "Expert explainer"), v("founder_led", "Founder-led"),
      v("animation", "Animation"), v("text_led_static", "Text-led static"), v("product_led_static", "Product-led static"), v("comparison", "Comparison"), v("storytelling", "Storytelling"),
    ],
  },
  {
    key: "messagingAngle",
    label: "Messaging angle",
    evidence: true,
    values: [
      v("price_value", "Price and value"), v("convenience", "Convenience"), v("social_proof", "Social proof"), v("problem_solution", "Problem and solution"),
      v("product_benefits", "Product benefits"), v("product_features", "Product features"), v("quality", "Quality"), v("trust_credibility", "Trust and credibility"),
      v("education", "Education"), v("emotional_appeal", "Emotional appeal"), v("lifestyle", "Lifestyle"), v("brand_differentiation", "Brand differentiation"),
    ],
  },
  {
    key: "hookTactic",
    label: "Hook tactic",
    evidence: true,
    values: [
      v("question", "Question"), v("curiosity", "Curiosity"), v("direct_benefit", "Direct benefit"), v("problem_statement", "Problem statement"), v("contrarian", "Contrarian statement"),
      v("personal_story", "Personal story"), v("visual_demonstration", "Visual demonstration"), v("social_proof", "Social proof"), v("announcement", "Announcement"),
      v("offer_led", "Offer-led"), v("pattern_interruption", "Pattern interruption"),
    ],
  },
  { key: "funnelStage", label: "Funnel stage", evidence: false, values: [v("awareness", "Awareness"), v("consideration", "Consideration"), v("conversion", "Conversion"), v("retention", "Retention")] },
  { key: "offerType", label: "Offer type", evidence: false, values: [v("none", "No offer"), v("discount", "Discount"), v("free_trial", "Free trial or sample"), v("bundle", "Bundle"), v("limited_time", "Limited time"), v("guarantee", "Guarantee"), v("free_shipping", "Free shipping"), v("other", "Other offer")] },
  { key: "toneOfVoice", label: "Tone of voice", evidence: false, values: [v("friendly", "Friendly"), v("authoritative", "Authoritative"), v("playful", "Playful"), v("urgent", "Urgent"), v("inspirational", "Inspirational"), v("informative", "Informative"), v("premium", "Premium"), v("empathetic", "Empathetic")] },
  { key: "ctaType", label: "CTA type", evidence: false, values: [v("none", "No call to action"), v("shop", "Shop or buy"), v("learn_more", "Learn more"), v("sign_up", "Sign up"), v("book", "Book or enquire"), v("download", "Download"), v("apply", "Apply"), v("visit", "Visit")] },
  { key: "seasonality", label: "Seasonality", evidence: false, values: [v("evergreen", "Evergreen"), v("seasonal", "Seasonal or event")] },
];

export const DIMENSION_KEYS = DIMENSIONS.map((d) => d.key);

export const dimensionOf = (key: string) => DIMENSIONS.find((d) => d.key === key) ?? null;

export const UNCLEAR = "unclear";

// What the analysis stored for one dimension.
export type Inferred = {
  value: string;
  confidence: "high" | "medium" | "low";
  evidence?: string;
};

export type Classification = {
  taxonomyVersion: number;
  inferred: Partial<Record<string, Inferred>>;
};

export const CLASSIFICATION_SCHEMA = {
  type: "object" as const,
  description:
    "Describe the creative with the controlled labels. Choose 'unclear' whenever the frames do not support a label; never guess. Give the evidence (what is visible or on screen, in a few words) for the three dimensions that ask for it. " +
    "visualFormat 'founder_led' needs evidence that the person IS the brand's founder or owner (a title card, 'I started this company', 'our founder'); someone on camera talking about a product, wearing branded clothing or speaking for the brand is not evidence of that. " +
    "A dentist, doctor, dermatologist or other professional explaining is 'expert_explainer'; a customer describing their own experience is 'testimonial'; a creator filming themselves is 'ugc'.",
  properties: Object.fromEntries(
    DIMENSIONS.map((d) => [
      d.key,
      {
        type: "object" as const,
        properties: {
          value: { type: "string", enum: [...d.values.map((x) => x.value), UNCLEAR] },
          confidence: { type: "string", enum: ["high", "medium", "low"] },
          ...(d.evidence ? { evidence: { type: "string", description: "At most twelve words naming what supports this label." } } : {}),
        },
        required: d.evidence ? ["value", "confidence", "evidence"] : ["value", "confidence"],
      },
    ])
  ),
  required: DIMENSION_KEYS,
};

// Whatever came back is checked against the taxonomy. A value outside it, or "unclear", is no classification for that dimension.
export function sanitiseClassification(raw: unknown): Classification | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const inferred: Classification["inferred"] = {};
  for (const d of DIMENSIONS) {
    const x = r[d.key];
    if (!x || typeof x !== "object") continue;
    const o = x as Record<string, unknown>;
    if (typeof o.value !== "string" || o.value === UNCLEAR || !d.values.some((val) => val.value === o.value)) continue;
    const confidence = o.confidence === "high" || o.confidence === "medium" || o.confidence === "low" ? o.confidence : "low";
    const evidence = typeof o.evidence === "string" && o.evidence.trim() ? o.evidence.trim().slice(0, 120) : undefined;
    inferred[d.key] = guardInferred(d.key, { value: o.value, confidence, ...(evidence ? { evidence } : {}) });
  }
  return Object.keys(inferred).length ? { taxonomyVersion: TAXONOMY_VERSION, inferred } : null;
}

// Labels that need their own evidence. Founder-led is a claim about who the person is: without evidence that they founded or own the
// brand, the label falls back to what the evidence does support (an expert, a customer, a creator), or to the broader "Talking head",
// at no more than medium confidence. Applied to new and stored readings alike; a person's correction always wins (resolveClassification).
const FOUNDER = /\b(?:founder|co-?founder|founded|ceo|owner|i (?:started|created|built|made) (?:this|the|my|our)|my (?:company|brand|business)|our (?:founder|ceo))\b/i;
const EXPERT = /\b(?:dentist|doctor|dr\.?|dermatologist|clinician|pharmacist|nurse|scientist|specialist|hygienist|orthodontist|expert|professional|physio\w*|nutritionist|surgeon|vet)\b/i;
const CUSTOMER = /\b(?:customer|review|testimonial|user|client|patient)\b/i;
const CREATOR = /\b(?:creator|influencer|affiliate|ugc|selfie|filming (?:themselves|herself|himself))\b/i;
const atMost = (c: Inferred["confidence"], cap: Inferred["confidence"]): Inferred["confidence"] => (c === "high" && cap !== "high" ? cap : c === "medium" && cap === "low" ? "low" : c);
export function guardInferred(dimension: string, x: Inferred): Inferred {
  if (dimension !== "visualFormat" || x.value !== "founder_led") return x;
  const ev = x.evidence ?? "";
  if (FOUNDER.test(ev)) return x;
  const value = EXPERT.test(ev) ? "expert_explainer" : CUSTOMER.test(ev) ? "testimonial" : CREATOR.test(ev) ? "ugc" : "talking_head";
  return { value, confidence: atMost(x.confidence, value === "talking_head" ? "low" : "medium"), evidence: ev ? `${ev} (no evidence the person founded the brand)` : "No evidence the person founded the brand." };
}

// A saved classification has the shape sanitiseClassification returns ({ taxonomyVersion, inferred: { dimension: label } }), not the model's
// raw answer ({ dimension: label }). Its labels are checked again, so a value since taken out of the taxonomy reads as none. The raw shape is
// still accepted in case a record was ever saved unsanitised.
export function readStoredClassification(stored: unknown): Classification | null {
  if (!stored || typeof stored !== "object") return null;
  const inferred = (stored as { inferred?: unknown }).inferred;
  return sanitiseClassification(inferred && typeof inferred === "object" ? inferred : stored);
}

export function labelFor(dimension: string, value: string | null | undefined): string {
  if (!value) return "Unclear";
  const d = dimensionOf(dimension);
  return d?.values.find((x) => x.value === value)?.label ?? value;
}

// The analysis's own labels, with any dimension it left unclear filled from a later classification of the kept frames
// (classify-run.ts). The analysis's own labels always win; a later pass only adds what was missing. Without own labels, the later ones.
export function combineClassifications(own: Classification | null, later: Classification | null): Classification | null {
  if (!own) return later;
  if (!later) return own;
  const inferred: Classification["inferred"] = { ...own.inferred };
  for (const [k, v] of Object.entries(later.inferred)) if (v && !inferred[k]) inferred[k] = v;
  return { taxonomyVersion: own.taxonomyVersion, inferred };
}

// Whether a classification has what an insight needs: a messaging angle and a visual format (library-filter.ts classificationState).
export const hasAngleAndFormat = (c: Classification | null): boolean => Boolean(c?.inferred.messagingAngle && c?.inferred.visualFormat);

// The value to show for a dimension: a person's correction when there is one, otherwise what was inferred.
export type Resolved = { value: string; source: "user" | "inferred"; confidence?: Inferred["confidence"]; evidence?: string; inferredValue?: string };

export function resolveClassification(classification: Classification | null | undefined, overrides: Record<string, string | null> | null | undefined): Partial<Record<string, Resolved>> {
  const out: Partial<Record<string, Resolved>> = {};
  for (const d of DIMENSIONS) {
    const inf = classification?.inferred[d.key];
    const over = overrides && d.key in overrides ? overrides[d.key] : undefined;
    if (over !== undefined) {
      // An empty correction means "this is not known": the dimension is cleared, and the inference is kept for reference.
      if (over) out[d.key] = { value: over, source: "user", ...(inf ? { inferredValue: inf.value } : {}) };
    } else if (inf) {
      out[d.key] = { value: inf.value, source: "inferred", confidence: inf.confidence, evidence: inf.evidence };
    }
  }
  return out;
}

// How often a value appears, never reported without its sample size.
export function distribution(dimension: string, resolved: Partial<Record<string, Resolved>>[]): { value: string; label: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const r of resolved) {
    const x = r[dimension];
    if (x) counts.set(x.value, (counts.get(x.value) ?? 0) + 1);
  }
  return [...counts.entries()].map(([value, count]) => ({ value, label: labelFor(dimension, value), count })).sort((a, b) => b.count - a.count);
}
