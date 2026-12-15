// The one place that says what each criterion is. Every report surface (the
// app, the client report, the PDF, comparisons, dashboards) names a criterion
// through this registry, so the same check never appears under two names.
//
// `name` is the stable internal identifier. Stored analyses refer to it, so it
// is never renamed and never shown to customers. `label` is what customers
// read. Adding a criterion means adding one entry here.

export type CriterionKind = "strategic" | "technical";
export type CriterionCategory = "Hook" | "Message" | "Product" | "Pacing" | "Sound-off" | "Craft" | "Platform fit";
export type CriterionFormat = "video" | "static" | "carousel";
// Where in the creative the criterion is judged. "opening" criteria are about the first seconds only.
export type CriterionWindow = "opening" | "closing" | "whole" | "file";
export type CriterionTreatment =
  | "scored" // contributes to the strategic score
  | "scored-capped" // contributes, but can reach Opportunity at most
  | "requirement"; // a technical requirement: pass, fail or unable to verify
export type CriterionSource = "measured from the file" | "observed in sampled frames" | "AI judgement" | "Signal guideline" | "published platform requirement";

export type CriterionDef = {
  name: string;
  kind: CriterionKind;
  label: string;
  description: string;
  category: CriterionCategory;
  formats: CriterionFormat[];
  window: CriterionWindow;
  // What must exist for a verdict to be reached. Without it the result is "unable to verify", never a failure.
  evidence: string;
  treatment: CriterionTreatment;
  source: CriterionSource;
  // First methodology version in which the criterion exists in this form.
  since: string;
};

const V = "1.0.0";

export const CRITERION_REGISTRY: CriterionDef[] = [
  { name: "Hook window audio onset", kind: "strategic", label: "Opening audio", description: "Whether sound (music, voice or effects) starts in the first seconds.", category: "Hook", formats: ["video"], window: "opening", evidence: "An audio track that can be read from the file.", treatment: "scored", source: "measured from the file", since: V },
  { name: "Hook window motion detected", kind: "strategic", label: "Opening motion", description: "Whether the picture moves in the first seconds.", category: "Hook", formats: ["video"], window: "opening", evidence: "Sampled frames inside the opening window.", treatment: "scored-capped", source: "measured from the file", since: V },
  { name: "Hook window face detected", kind: "strategic", label: "Opening human presence", description: "Whether a person appears on screen in the first seconds. Set aside for animation, screen recordings and product-only creative.", category: "Hook", formats: ["video"], window: "opening", evidence: "Sampled frames inside the opening window.", treatment: "scored-capped", source: "observed in sampled frames", since: V },
  { name: "Hook window text on screen", kind: "strategic", label: "Opening text", description: "Whether readable text appears in the first seconds.", category: "Hook", formats: ["video"], window: "opening", evidence: "Sampled frames inside the opening window.", treatment: "scored-capped", source: "observed in sampled frames", since: V },
  { name: "Message clarity in hook window", kind: "strategic", label: "Opening message clarity", description: "Whether the main message is clear in the first seconds.", category: "Message", formats: ["video"], window: "opening", evidence: "Sampled frames inside the opening window.", treatment: "scored", source: "observed in sampled frames", since: V },
  { name: "On-screen text coverage", kind: "strategic", label: "Caption and text coverage", description: "How much of the spoken or key message is also on screen as text.", category: "Sound-off", formats: ["video"], window: "whole", evidence: "Sampled frames across the runtime.", treatment: "scored", source: "observed in sampled frames", since: V },
  { name: "Sound-off redundancy", kind: "strategic", label: "Sound-off experience", description: "Whether the ad still makes sense with the sound off.", category: "Sound-off", formats: ["video"], window: "whole", evidence: "Sampled frames across the runtime.", treatment: "scored", source: "AI judgement", since: V },
  { name: "Text legibility & hold time", kind: "strategic", label: "Text legibility", description: "Whether on-screen text is large and contrasting enough, and stays up long enough to read.", category: "Craft", formats: ["video"], window: "whole", evidence: "Sampled frames containing text.", treatment: "scored", source: "observed in sampled frames", since: V },
  { name: "Product first appearance", kind: "strategic", label: "Product introduction", description: "How soon the product, service or offer first appears.", category: "Product", formats: ["video"], window: "whole", evidence: "Sampled frames across the runtime.", treatment: "scored", source: "observed in sampled frames", since: V },
  { name: "Product visible duration", kind: "strategic", label: "Product visibility", description: "How much of the runtime the product stays in view. Set aside for brand-only and information creative.", category: "Product", formats: ["video"], window: "whole", evidence: "Sampled frames across the runtime.", treatment: "scored", source: "observed in sampled frames", since: V },
  { name: "Cut frequency vs platform pacing", kind: "strategic", label: "Editing pace", description: "How often the picture changes compared with what the placement tends to reward.", category: "Pacing", formats: ["video"], window: "whole", evidence: "Scene changes counted in the file.", treatment: "scored", source: "measured from the file", since: V },
  { name: "Native feel vs polished ad", kind: "strategic", label: "Platform-native style", description: "Whether the style suits the platform's organic content.", category: "Craft", formats: ["video"], window: "whole", evidence: "Sampled frames across the runtime.", treatment: "scored", source: "AI judgement", since: V },
  { name: "Duration", kind: "strategic", label: "Duration", description: "Running time against what the placement favours (a guideline, not a platform rule).", category: "Platform fit", formats: ["video"], window: "file", evidence: "A recorded duration.", treatment: "scored-capped", source: "Signal guideline", since: V },
  { name: "Safe-zone overlap across full runtime", kind: "strategic", label: "Placement safe zones", description: "Whether key content sits clear of the areas the placement's interface usually covers. An estimate, not a measurement of every device.", category: "Platform fit", formats: ["video"], window: "whole", evidence: "Sampled frames across the runtime.", treatment: "scored", source: "Signal guideline", since: V },
  { name: "Safe-zone overlap", kind: "strategic", label: "Placement safe zones", description: "Whether key content sits clear of the areas the placement's interface usually covers. An estimate, not a measurement of every device.", category: "Platform fit", formats: ["static", "carousel"], window: "whole", evidence: "The image.", treatment: "scored", source: "Signal guideline", since: V },
  { name: "Aspect ratio fit", kind: "strategic", label: "Aspect ratio suitability", description: "How well the shape of the creative suits the placement.", category: "Platform fit", formats: ["video", "static", "carousel"], window: "file", evidence: "Recorded dimensions.", treatment: "scored-capped", source: "Signal guideline", since: V },
  { name: "Resolution quality", kind: "strategic", label: "Resolution quality", description: "Whether the resolution is high enough to look sharp on the placement.", category: "Craft", formats: ["video", "static", "carousel"], window: "file", evidence: "Recorded dimensions.", treatment: "scored-capped", source: "Signal guideline", since: V },
  { name: "On-screen text legibility", kind: "strategic", label: "Text legibility", description: "Whether the text in the image is large and contrasting enough to read.", category: "Craft", formats: ["static", "carousel"], window: "whole", evidence: "The image.", treatment: "scored", source: "observed in sampled frames", since: V },
  { name: "Product framing & legibility", kind: "strategic", label: "Product framing", description: "Whether the product or offer is framed clearly and large enough.", category: "Product", formats: ["static", "carousel"], window: "whole", evidence: "The image.", treatment: "scored", source: "AI judgement", since: V },
  { name: "Scroll-stopping composition", kind: "strategic", label: "Scroll-stopping composition", description: "Whether the composition would draw the eye in a feed.", category: "Hook", formats: ["static"], window: "whole", evidence: "The image.", treatment: "scored", source: "AI judgement", since: V },
  { name: "Message clarity at a glance", kind: "strategic", label: "Message clarity", description: "Whether the main message reads at a glance.", category: "Message", formats: ["static"], window: "whole", evidence: "The image.", treatment: "scored", source: "AI judgement", since: V },
  // Carousel: judged across the slides in order, or measured from the slide files. (The still-image checks for text, product framing,
  // safe zones, aspect ratio and resolution also apply to a carousel, slide by slide, under their own names above.)
  { name: "Opening slide", kind: "strategic", label: "Opening slide", description: "Whether the first slide works on its own: a clear benefit, offer or question that gives a reason to swipe.", category: "Hook", formats: ["carousel"], window: "opening", evidence: "The first slide.", treatment: "scored", source: "AI judgement", since: V },
  { name: "Sequence flow", kind: "strategic", label: "Sequence flow", description: "Whether each slide gives a reason to see the next, and the slides follow a sensible order.", category: "Message", formats: ["carousel"], window: "whole", evidence: "All slides, in order.", treatment: "scored", source: "AI judgement", since: V },
  { name: "Closing action", kind: "strategic", label: "Closing action", description: "Whether the last slide makes the next step clear and readable.", category: "Message", formats: ["carousel"], window: "closing", evidence: "The last slide.", treatment: "scored", source: "AI judgement", since: V },
  { name: "Message per slide", kind: "strategic", label: "Message per slide", description: "Whether each slide carries one idea that reads at a glance.", category: "Message", formats: ["carousel"], window: "whole", evidence: "Each slide.", treatment: "scored", source: "AI judgement", since: V },
  { name: "Visual consistency", kind: "strategic", label: "Visual consistency", description: "Whether type, colour, logo and product treatment carry across the slides so they read as one sequence.", category: "Craft", formats: ["carousel"], window: "whole", evidence: "All slides, in order.", treatment: "scored", source: "AI judgement", since: V },
  { name: "Slides share one shape", kind: "strategic", label: "Slides share one shape", description: "Whether every slide is the same aspect ratio. A guideline, not a platform rule.", category: "Platform fit", formats: ["carousel"], window: "file", evidence: "The pixel dimensions of every slide.", treatment: "scored-capped", source: "Signal guideline", since: V },
  { name: "Slide count", kind: "strategic", label: "Slide count", description: "Whether the number of slides is within the range the placement takes (2 to 10). A guideline, not a platform rule.", category: "Platform fit", formats: ["carousel"], window: "file", evidence: "The number of slides.", treatment: "scored-capped", source: "Signal guideline", since: V },
  // Technical requirements: objectively checkable against a published source, or unable to verify.
  { name: "Aspect ratio", kind: "technical", label: "Aspect ratio", description: "The file's shape against the placement's published requirement.", category: "Platform fit", formats: ["video", "static", "carousel"], window: "file", evidence: "Recorded dimensions and a published requirement.", treatment: "requirement", source: "published platform requirement", since: V },
  { name: "Minimum resolution", kind: "technical", label: "Minimum resolution", description: "The file's size against the placement's published minimum.", category: "Platform fit", formats: ["video", "static", "carousel"], window: "file", evidence: "Recorded dimensions and a published requirement.", treatment: "requirement", source: "published platform requirement", since: V },
  { name: "Video length limits", kind: "technical", label: "Platform length limits", description: "The running time against the placement's published limits.", category: "Platform fit", formats: ["video"], window: "file", evidence: "A recorded duration and a published requirement.", treatment: "requirement", source: "published platform requirement", since: V },
];

const BY_NAME = new Map(CRITERION_REGISTRY.map((c) => [c.name, c]));

export const criterionDef = (name: string): CriterionDef | null => BY_NAME.get(name) ?? null;

// Words that mark an internal identifier rather than something to show.
const INTERNAL = /\b(hook window|detected|onset|vs platform|across full runtime)\b/i;

// What a customer reads. An unregistered name is shown in plain sentence case
// and never as the raw identifier.
const ACRONYMS = new Set(["cta", "ugc", "ui", "ai", "url", "qr"]);
export function criterionLabel(name: string): string {
  const def = BY_NAME.get(name);
  if (def) return def.label;
  const plain = name.replace(/[_-]+/g, " ").replace(INTERNAL, "").replace(/\s+/g, " ").trim();
  if (!plain) return "Assessment check";
  // Sentence case, but an acronym stays one ("CTA and objective alignment", never "Cta and objective alignment").
  const words = plain.split(" ").map((w, i) => (/^[A-Z0-9]{2,}$/.test(w) || ACRONYMS.has(w.toLowerCase()) ? w.toUpperCase() : i === 0 ? `${w.charAt(0).toUpperCase()}${w.slice(1).toLowerCase()}` : w.toLowerCase()));
  return words.join(" ");
}

export const criteriaFor = (format: CriterionFormat): CriterionDef[] => CRITERION_REGISTRY.filter((c) => c.formats.includes(format));
