// Signal methodology 3.0.0: the versioned configuration.
//
// Everything a 3.0.0 score depends on that is a choice rather than a fact lives here, in one object, so a score can always be
// explained and any change to it is a version bump. Nothing else in the app hard-codes a weight, a rubric anchor or a threshold
// for 3.0.0: the scorer (score.ts), the prompts (assess-prompt.ts) and the report all read this file.
//
// The weights are INITIAL, UNVALIDATED HYPOTHESES (owner brief, 2026-12-14). They have not been fitted to human ratings or to
// outcomes. docs/signal-methodology-3.0.md records them, the reasoning, and what validation would change them.
//
// Pure data and pure helpers only: imported by server and client code alike.

import type { Format, Platform } from "@/app/signal/data";
import type { Objective } from "@/app/signal/methodology";

// 3.0.1 (2026-12-15): safe zones count only meaningful content and a single-frame shortfall no longer decides the level (score.ts
// safeZoneCheck). 3.0.0 analyses keep their stored scores and are re-derived under 3.0.0's rules.
// 3.0.2 (2026-12-16): Meta's Reels and Stories and TikTok are measured against their safe-zone layouts (app/signal/safe-zone-guides.ts),
// the stepped shape the report draws, instead of top, bottom and side percentages. 3.0.0 and 3.0.1 analyses keep their own rules.
export const V3_VERSION = "3.0.2";
// Every 3.x version the rollout switch accepts as "run methodology 3" (an environment or setting naming an earlier 3.x still runs the current one).
export const V3_SWITCH_VALUES = ["3", "3.0.0", "3.0.1", "3.0.2"];

// True for an analysis scored under 3.0.0 or a later 3.x. Analyses made under 2.x and 1.0.0 are read under their own rules.
export function isV3(version: string | null | undefined): boolean {
  if (!version) return false;
  const major = parseInt(version.split(".")[0] ?? "", 10);
  return Number.isFinite(major) && major >= 3;
}

// ---------------------------------------------------------------------
// Components and categories
// ---------------------------------------------------------------------

export type Component = "platform" | "strategy";
export const COMPONENT_LABEL: Record<Component, string> = { platform: "Platform suitability", strategy: "Creative strategy" };

export type CategoryId =
  // Platform suitability (placement-specific)
  | "opening_window"
  | "framing_safe_zones"
  | "text_legibility"
  | "sound_experience"
  | "pacing_duration"
  | "platform_native"
  // Creative strategy (one result for the creative, read against the objective)
  | "hook"
  | "message_clarity"
  | "value_proposition"
  | "product_brand"
  | "audience_relevance"
  | "credibility"
  | "cta_objective"
  | "narrative";

// How a category's level is obtained.
//   measured  computed by Signal from measurements of the file and the evidence (no model judgement)
//   rubric    a rubric level the model gives, citing evidence; validated and scored by Signal
//   mixed     both: measured checks and a rubric level, averaged by fixed shares (see `checks`)
export type CategorySource = "measured" | "rubric" | "mixed";

export type CategoryDef = {
  id: CategoryId;
  label: string;
  component: Component;
  // Share of the component, in percent. Within a component they sum to 100.
  weight: number;
  source: CategorySource;
  // True when the result differs by placement (it is computed per placement).
  perPlacement: boolean;
  // What the category is for, and what it is NOT for: the boundary that stops one weakness being scored twice. The prompt
  // quotes both, and the scorer never lets a category be scored down for something another category owns.
  scope: string;
  excludes: string;
  // Fixed shares of the checks a mixed or measured category averages. Sum to 1.
  checks?: Record<string, number>;
};

export const CATEGORIES: CategoryDef[] = [
  // --- Platform suitability: 40% of creative readiness -----------------------------------------------------------------------
  {
    id: "opening_window",
    label: "Opening window and timing",
    component: "platform",
    weight: 20,
    source: "measured",
    perPlacement: true,
    scope: "WHEN the first meaningful hook and the core message land, measured against the placement's own opening window.",
    excludes: "How good the hook is (Hook effectiveness) and how clear the message is (Message clarity). Product and brand timing (Product and brand presence).",
    checks: { hook_timing: 0.6, message_timing: 0.4 },
  },
  {
    id: "framing_safe_zones",
    label: "Placement framing and safe zones",
    component: "platform",
    weight: 25,
    source: "measured",
    perPlacement: true,
    scope: "Whether key content (text, logo, product, faces) stays clear of the placement's interface and survives how the placement renders the creative's shape.",
    excludes: "Text size and contrast (Text presentation). Whether the creative feels native (Platform-native execution).",
    checks: { safe_zone: 0.65, shape_fit: 0.35 },
  },
  {
    id: "text_legibility",
    label: "Text presentation and legibility",
    component: "platform",
    weight: 15,
    source: "rubric",
    perPlacement: false,
    scope: "Whether on-screen text can be read on a phone: size, contrast, density, and how long each line stays up.",
    excludes: "Where text sits relative to platform interface (Framing and safe zones). Whether the words say the right thing (Message clarity, Value proposition).",
  },
  {
    id: "sound_experience",
    label: "Sound-on and sound-off experience",
    component: "platform",
    weight: 15,
    source: "rubric",
    perPlacement: true,
    scope: "Sound-off: whether information carried only by audio is also available to a muted viewer. Sound-on: whether the audio is clear and supports the picture. Weighted by how each placement is usually watched.",
    excludes: "How clear the message is overall (Message clarity). Text legibility (Text presentation).",
    checks: { sound_off: 0.5, sound_on: 0.5 },
  },
  {
    id: "pacing_duration",
    label: "Pacing and duration suitability",
    component: "platform",
    weight: 15,
    source: "mixed",
    perPlacement: true,
    scope: "Whether the length suits the placement (Signal's guideline) and whether the pace suits both the placement and the kind of creative it is.",
    excludes: "Story order (Narrative structure). The opening's timing (Opening window).",
    checks: { duration: 0.5, pacing: 0.5 },
  },
  {
    id: "platform_native",
    label: "Platform-native execution",
    component: "platform",
    weight: 10,
    source: "rubric",
    perPlacement: true,
    scope: "Whether the execution fits how each placement is consumed (vertical full-screen, feed card, pre-roll) rather than reading as an asset made for somewhere else.",
    excludes: "Safe zones and shape (Framing). Sound (Sound experience). A polished or animated style is never a deficiency here in itself.",
  },
  // --- Creative strategy: 60% of creative readiness --------------------------------------------------------------------------
  {
    id: "hook",
    label: "Hook effectiveness",
    component: "strategy",
    weight: 15,
    source: "rubric",
    perPlacement: false,
    scope: "Whether the opening gives this audience a reason to keep watching or looking: tension, curiosity, relevance, a striking visual, a bold claim.",
    excludes: "When the hook lands against a placement's window (Opening window). The presence of a face, text or sound is an observation, not evidence of an effective hook.",
  },
  {
    id: "message_clarity",
    label: "Message clarity",
    component: "strategy",
    weight: 20,
    source: "rubric",
    perPlacement: false,
    scope: "Whether a viewer would come away knowing the one thing the creative wants them to know, with sound on.",
    excludes: "Whether a muted viewer gets it (Sound experience). Whether the benefit is compelling (Value proposition).",
  },
  {
    id: "value_proposition",
    label: "Value proposition",
    component: "strategy",
    weight: 15,
    source: "rubric",
    perPlacement: false,
    scope: "Whether the creative makes clear why this offering is worth the viewer's attention: a benefit, an outcome, a reason to choose it. For a brand creative, the brand's promise.",
    excludes: "Proof for the claim (Credibility). The ask (CTA and objective alignment).",
  },
  {
    id: "product_brand",
    label: "Product and brand presence",
    component: "strategy",
    weight: 10,
    source: "rubric",
    perPlacement: false,
    scope: "Whether the offering and the brand are shown or named clearly enough, and early enough for this objective, to be recognised and remembered.",
    excludes: "Placement-window timing (Opening window). Packaging of the offer (Value proposition).",
  },
  {
    id: "audience_relevance",
    label: "Audience relevance",
    component: "strategy",
    weight: 10,
    source: "rubric",
    perPlacement: false,
    scope: "Whether the creative speaks to the audience the approved brand profile names. Only assessed against verified context; an audience inferred from the creative is reported, never scored.",
    excludes: "General message quality (Message clarity).",
  },
  {
    id: "credibility",
    label: "Credibility and persuasion",
    component: "strategy",
    weight: 10,
    source: "rubric",
    perPlacement: false,
    scope: "Whether the claims the creative makes are supported to the degree its objective needs (demonstration, specifics, testimony, authority), and whether its persuasion is believable.",
    excludes: "The absence of social proof is never in itself a weakness. The claim itself (Value proposition).",
  },
  {
    id: "cta_objective",
    label: "CTA and objective alignment",
    component: "strategy",
    weight: 15,
    source: "rubric",
    perPlacement: false,
    scope: "Whether the close asks for what the campaign objective needs, in the way that objective needs it.",
    excludes: "An awareness creative is not expected to carry a hard call to action; a memorable brand sign-off can fully meet that objective.",
  },
  {
    id: "narrative",
    label: "Narrative structure",
    component: "strategy",
    weight: 5,
    source: "rubric",
    perPlacement: false,
    scope: "Whether the parts of the creative follow an order that builds (problem to resolution, tease to reveal, card to card) and nothing stalls it.",
    excludes: "Edit pace (Pacing). The opening (Hook effectiveness).",
  },
];

export const CATEGORY_BY_ID = new Map(CATEGORIES.map((c) => [c.id, c]));
export const categoryDef = (id: CategoryId): CategoryDef => CATEGORY_BY_ID.get(id)!;
export const categoriesOf = (component: Component): CategoryDef[] => CATEGORIES.filter((c) => c.component === component);
export const RUBRIC_CATEGORIES: CategoryId[] = CATEGORIES.filter((c) => c.source !== "measured").map((c) => c.id);

// Share of creative readiness each component carries. Technical compliance is a gate, never a share (see TECHNICAL below).
export const COMPONENT_WEIGHTS: Record<Component, number> = { platform: 0.4, strategy: 0.6 };

// When a category inside a component cannot be scored (not applicable, or unable to verify) the remaining categories of that
// component share its weight in proportion. A component with nothing scored contributes nothing, and readiness is then the other
// component alone, and provisional.

// ---------------------------------------------------------------------
// Rubric levels
// ---------------------------------------------------------------------

export type Level = 0 | 1 | 2 | 3 | 4;
export const LEVEL_POINTS: Record<Level, number> = { 0: 0, 1: 25, 2: 50, 3: 75, 4: 100 };
export const LEVEL_LABEL: Record<Level, string> = { 4: "Excellent", 3: "Good", 2: "Adequate", 1: "Weak", 0: "Missing" };

// The generic meaning of each level. Every category's own anchors (below) refine it.
export const LEVEL_MEANING: Record<Level, string> = {
  4: "Clearly achieves this category's purpose for this creative's own approach and objective; nothing material to change.",
  3: "Achieves it, with one specific minor refinement available.",
  2: "Partly achieves it; a material, specific improvement is available.",
  1: "Largely misses its purpose; a significant change is needed.",
  0: "What this category needs is absent where it is needed, or works against the creative.",
};

// Category anchors: what 4, 2 and 0 look like. 3 and 1 sit between. Written for any kind of creative.
export const ANCHORS: Partial<Record<CategoryId, { 4: string; 2: string; 0: string }>> = {
  text_legibility: {
    4: "Every line reads comfortably on a phone: large, high contrast, short, on screen long enough to read twice.",
    2: "Most text is readable but some is small, low-contrast, dense, or leaves before it can be read.",
    0: "Key text cannot be read: too small, too faint, too dense or too brief.",
  },
  sound_experience: {
    4: "Sound-off: everything carried by speech or sound is also carried visually. Sound-on: audio is clear and adds to the picture.",
    2: "Some meaning is lost muted, or the audio is muddy, competing or disconnected from the picture.",
    0: "Muted, the creative makes no sense; or the audio actively undermines it.",
  },
  pacing_duration: {
    4: "The pace suits the content and the placement: nothing drags and nothing is rushed past.",
    2: "Stretches drag or rush, or the pace fights the content's natural rhythm.",
    0: "The pace makes the creative hard to follow or gives no reason to keep watching.",
  },
  platform_native: {
    4: "Built for how this placement is watched: framing, rhythm and conventions feel at home there.",
    2: "Works there but reads as adapted from another placement (letterboxed, small type for a large screen, slow pre-roll rhythm in a fast feed).",
    0: "Clearly made for somewhere else and works against the placement.",
  },
  hook: {
    4: "The opening creates a specific reason to keep watching for the likely viewer (curiosity, tension, relevance, a striking visual, a bold claim).",
    2: "The opening is pleasant or on-brand but gives no particular reason to stay.",
    0: "The opening gives a reason to leave: confusing, empty or off-putting.",
  },
  message_clarity: {
    4: "A viewer would come away able to say the one thing the creative wants them to know.",
    2: "The message is there but competes with other ideas, arrives late, or needs effort to work out.",
    0: "There is no discernible message, or it contradicts itself.",
  },
  value_proposition: {
    4: "A specific, relevant reason to care: a benefit or outcome stated or shown concretely. For a brand creative, a distinct promise.",
    2: "A benefit is implied or generic ('high quality', 'the best') rather than specific.",
    0: "No reason to care is offered.",
  },
  product_brand: {
    4: "The offering and the brand are unmistakable and memorable, shown or named as this objective needs.",
    2: "One of them is easy to miss, appears only briefly, or is hard to identify.",
    0: "A viewer could not say what was advertised or by whom.",
  },
  audience_relevance: {
    4: "Speaks directly to the approved audience: their situation, language and motivations.",
    2: "Compatible with the approved audience but generic to it.",
    0: "Speaks to a different audience from the approved one.",
  },
  credibility: {
    4: "Every claim is supported in a way this objective needs, and the persuasion is believable.",
    2: "Some claims are asserted without support the objective would need, or the persuasion feels forced.",
    0: "Claims are implausible or undermined by the creative itself.",
  },
  cta_objective: {
    4: "The close asks for exactly what the objective needs, clearly and at the right moment.",
    2: "The ask is present but vague, late, crowded, or mismatched to the objective.",
    0: "The close works against the objective (a hard sell for awareness, nothing to do for a conversion objective).",
  },
  narrative: {
    4: "Each part leads to the next and the creative builds to its close.",
    2: "The order works but a stretch stalls or repeats.",
    0: "No discernible order; the parts do not connect.",
  },
};

// What the objective changes about the rubric. Weights do not change by objective in 3.0.0 (one set, stated, unvalidated); what
// "good" looks like does.
export const OBJECTIVE_RUBRIC: Record<Objective, string> = {
  general:
    "No objective was chosen. Judge each category against what the creative itself appears to be trying to do. Do not assume it is a direct-response ad: a creative with no explicit ask is not penalised for lacking one unless it is plainly selling.",
  awareness:
    "Awareness: success is attention and memory. Weight distinctiveness and brand recall. A hard call to action is not expected; a clear brand sign-off or memorable line fully meets CTA and objective alignment. Credibility matters only for the claims actually made.",
  engagement:
    "Engagement: success is watch time, reactions and shares. Weight the hook, entertainment value and a reason to interact. A conversion CTA is not expected; an invitation to watch, comment or follow meets it.",
  traffic:
    "Traffic: success is a click. The viewer needs a clear reason to visit and a clear, single next step. Weight message clarity and the CTA.",
  leads:
    "Lead generation: success is someone trusting the brand with their details. Weight credibility, clarity of what they get and a low-friction ask.",
  sales:
    "Sales and conversions: success is a purchase. The product, the offer (if any), proof proportionate to the price, and a direct ask all matter.",
  retargeting:
    "Retargeting: the viewer already knows the brand. Reminding, removing objections and a direct ask matter more than an elaborate introduction.",
};

// What the format changes about the rubric.
export const FORMAT_RUBRIC: Record<"video" | "static" | "carousel", string> = {
  video: "A video. Judge the opening as the first seconds, the close as the final seconds, and structure across the runtime.",
  static: "A single still image. The 'opening' is the first glance: what the eye lands on. There is no timeline, sound or edit, and a still image is never marked down for having no movement.",
  carousel: "A carousel of cards seen in order. The opening is the first card, the close is the last card, and structure is the sequence across cards.",
};

// Creative types are judged as themselves. The prompt quotes the line for the type the evidence identified.
export const TYPE_RUBRIC: Record<string, string> = {
  testimonial: "A testimonial: judge credibility of the speaker and specificity of their experience, not production polish. A measured pace is deliberate.",
  ugc: "UGC: judge authenticity and relatability. Lo-fi production is the point, not a flaw.",
  animation: "Animation or motion graphics: judge clarity of the visual idea and motion. A human face is not expected.",
  product_demonstration: "A product demonstration: judge whether the product visibly does what is claimed, and whether the benefit is obvious.",
  lifestyle: "Lifestyle: judge whether the world shown makes the offering desirable for the viewer; the product may sit in context rather than centre frame.",
  brand_storytelling: "Brand storytelling or awareness: judge distinctiveness, emotion and brand memory. Urgency and hard offers are not expected.",
  direct_response: "Direct response: judge offer clarity, proof, urgency (if real) and a direct ask.",
  static: "A static image: judge hierarchy, the first-glance read, and copy economy.",
  carousel: "A carousel: judge the first card as the hook, each card's single idea, and the flow to the last card's ask.",
};

// Techniques whose absence is never in itself scored down (owner brief, 3.0.0). The prompt quotes this list, and a judgement whose
// only stated reason is one of these is rejected by the validator (assess-validate.ts).
export const NEVER_PENALISE_ABSENCE_OF = [
  "a human face",
  "movement (for a still image)",
  "continuous on-screen text",
  "frequent cuts",
  "social proof",
  "an aggressive call to action (for awareness creative)",
];

// ---------------------------------------------------------------------
// Placement profiles (Signal's guidelines, not platform requirements)
// ---------------------------------------------------------------------

// How a placement is usually watched. `soundOffShare` is the share of the sound category given to the muted experience. These are
// Signal's working guidelines, labelled as such wherever they are shown, and part of the unvalidated hypothesis set.
export type PlacementProfile = { soundOffShare: number; consumption: string };

const FEED: PlacementProfile = { soundOffShare: 0.7, consumption: "A scrolling feed, often watched muted, judged in a glance as it passes." };
const VERTICAL_SOUND_ON: PlacementProfile = { soundOffShare: 0.4, consumption: "Full-screen vertical video, usually watched with sound, swiped away quickly." };
const PRE_ROLL: PlacementProfile = { soundOffShare: 0.3, consumption: "Pre-roll before chosen video, watched with sound, skippable after 5 seconds." };
const FEED_CARD: PlacementProfile = { soundOffShare: 0.7, consumption: "A feed or search result card chosen from its thumbnail; plays muted on hover or scroll." };

export const PLACEMENT_PROFILES: Partial<Record<Platform, PlacementProfile>> = {
  "Facebook & Instagram Feed": FEED,
  "Facebook & Instagram Stories": { soundOffShare: 0.5, consumption: "Full-screen vertical stories, tapped through quickly; sound is common but not assumed." },
  "Facebook & Instagram Reels": VERTICAL_SOUND_ON,
  TikTok: { soundOffShare: 0.3, consumption: "The For You feed: full-screen vertical, sound-on by default, swiped away quickly." },
  "YouTube Shorts": VERTICAL_SOUND_ON,
  "YouTube In-Stream": PRE_ROLL,
  "YouTube In-Feed": FEED_CARD,
};
export const DEFAULT_PROFILE: PlacementProfile = { soundOffShare: 0.5, consumption: "Watched in a feed." };
export const profileOf = (p: Platform): PlacementProfile => PLACEMENT_PROFILES[p] ?? DEFAULT_PROFILE;

// The core message should be established within this many seconds, or the placement's hook window if longer (TikTok's guidance:
// the proposition in the first 3 seconds; In-Stream: before the 5-second skip). A Signal guideline.
export const MESSAGE_WINDOW_MIN_SECONDS = 3;

// ---------------------------------------------------------------------
// Measured-check grading
// ---------------------------------------------------------------------

// Timing against a window (seconds). Earlier is better; never seen with dense frames is 0; a time the sampled frames cannot place
// either side of the window's edge is "unable to verify" (decided in score.ts from the evidence, not here).
export function timingLevel(atSeconds: number, windowSeconds: number): Level {
  if (atSeconds <= windowSeconds / 2) return 4;
  if (atSeconds <= windowSeconds) return 3;
  if (atSeconds <= windowSeconds * 2) return 2;
  return 1;
}

// Safe-zone shortfall (percentage points the worst edge falls short of its margin) to a level.
export function safeZoneLevel(worstShortfallPct: number): Level {
  if (worstShortfallPct <= 0) return 4;
  if (worstShortfallPct <= 2) return 3;
  if (worstShortfallPct <= 5) return 2;
  if (worstShortfallPct <= 10) return 1;
  return 0;
}

// Duration against Signal's guideline for the placement. A guideline, so never 0.
export function durationLevel(seconds: number, passSeconds: number, partialSeconds: number): Level {
  const s = Math.round(seconds);
  if (s <= passSeconds) return 4;
  if (s <= (passSeconds + partialSeconds) / 2) return 3;
  if (s <= partialSeconds) return 2;
  return 1;
}

// ---------------------------------------------------------------------
// Technical compliance
// ---------------------------------------------------------------------

// Technical compliance is reported per placement and never blended into creative readiness. A placement with any failing mandatory
// requirement is "Not technically ready" whatever its readiness score.
export const TECHNICAL = {
  // Requirements checked, in the order shown.
  checks: ["Aspect ratio", "Minimum resolution", "Video length limits", "File size", "Bitrate", "File format", "Encoding"] as const,
};

// ---------------------------------------------------------------------
// Evidence coverage and provisional scores
// ---------------------------------------------------------------------

export const PROVISIONAL = {
  // Share of applicable readiness weight that was actually scored (the rest could not be verified).
  minCoverage: 0.75,
  // Fewest scored creative strategy categories for the strategy score to stand on its own.
  minStrategyCategories: 4,
  // Fewest scored platform suitability categories, per placement.
  minPlatformCategories: 2,
};

// ---------------------------------------------------------------------
// Recommendations
// ---------------------------------------------------------------------

export type FindingClass = "mandatory" | "strategic" | "execution" | "alternative";
export const FINDING_CLASS_LABEL: Record<FindingClass, string> = {
  mandatory: "Mandatory publishing issues",
  strategic: "Strategic improvements",
  execution: "Execution refinements",
  alternative: "Alternative creative tests",
};
export const FINDING_CLASS_ORDER: FindingClass[] = ["mandatory", "strategic", "execution", "alternative"];

// Phrases a recommendation or summary may never contain: predicted performance Signal has no evidence for.
export const FORBIDDEN_CLAIMS = /\b(roas|return on ad spend|conversion rates?|cvr|ctr|click[- ]through rates?|cpa|cpm|cost per|uplift|lift (?:in|of)|increase (?:sales|conversions|revenue) by|will (?:convert|perform|go viral)|guarantee[sd]?|\d+\s?% (?:more|higher|better|increase))\b/i;

// Advice too generic to act on. A recommendation made only of these is not published as one.
export const GENERIC_ADVICE = /^(?:make (?:it|the (?:ad|creative|video)) (?:more )?(?:engaging|compelling|interesting|eye[- ]catching|impactful|better)|improve (?:the )?(?:hook|message|cta|branding|quality)|consider (?:improving|adding) (?:more )?(?:engagement|impact))\.?$/i;

// ---------------------------------------------------------------------
// Versions that key the caches
// ---------------------------------------------------------------------

// Bump when the evidence prompt, schema, frame plan or transcription changes in a way that alters evidence.
// 2: video frames are decoded at the shape the video is shown (non-square pixels, ../media.ts); evidence read from squashed frames is not reused.
export const EVIDENCE_VERSION = "2";
// Bump when the assessment prompt or schema changes in a way that alters judgements.
// 2: recommendation safeguards and plain-language references (prompt-safeguards.ts).
// 3: wider claim families, no performance promises, absence said as what the sampled evidence covers (prompt-safeguards.ts).
// 5 (2026-12-17): each issue also gives its action as a heading and what must stay as it is (SIG-030).
export const ASSESS_PROMPT_VERSION = "5";

export function formatRubricKey(format: Format | "carousel"): "video" | "static" | "carousel" {
  return format;
}
