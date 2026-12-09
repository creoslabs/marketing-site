import { criterionLabel } from "./criterion-registry";
import type { PlacementState } from "./placement-state";
import { MIN_ASSESSED_STRATEGIC } from "@/app/signal/methodology";

// The one-line conclusion at the top of the overview, written from what the placement's assessment actually found: its
// strongest verified result and its most important gap. Fixed phrases keyed by criterion, never chosen at random and never
// written by a model, so the same assessment always reads the same way and cannot claim what it did not find.

const POSITIVE: Record<string, string> = {
  "Hook window motion detected": "Strong opening motion",
  "Hook window face detected": "Strong human presence",
  "Hook window text on screen": "Clear opening text",
  "Hook window audio onset": "Strong opening audio",
  "Message clarity in hook window": "Clear opening message",
  "On-screen text coverage": "Good text coverage",
  "Sound-off redundancy": "Works without sound",
  "Text legibility & hold time": "Legible on-screen text",
  "Product first appearance": "Early product introduction",
  "Product visible duration": "Product stays in view",
  "Cut frequency vs platform pacing": "Well-paced editing",
  "Native feel vs polished ad": "Platform-native style",
  "Duration": "Suitable length",
  "Safe-zone overlap across full runtime": "Content clear of interface overlays",
  "Safe-zone overlap": "Content clear of interface overlays",
  "Aspect ratio fit": "Right shape for the placement",
  "Resolution quality": "Sharp resolution",
  "On-screen text legibility": "Legible text",
  "Product framing & legibility": "Clear product framing",
  "Scroll-stopping composition": "Scroll-stopping composition",
  "Message clarity at a glance": "Message reads at a glance",
};
const NEGATIVE: Record<string, { weak: string; opportunity: string }> = {
  "Hook window motion detected": { weak: "Little opening motion", opportunity: "Opening motion could be stronger" },
  "Hook window face detected": { weak: "No person in the opening", opportunity: "Late human presence" },
  "Hook window text on screen": { weak: "No opening text", opportunity: "Late opening text" },
  "Hook window audio onset": { weak: "Late opening audio", opportunity: "Opening audio could start sooner" },
  "Message clarity in hook window": { weak: "Unclear opening message", opportunity: "Opening message could be clearer" },
  "On-screen text coverage": { weak: "Limited text support", opportunity: "Text support could be fuller" },
  "Sound-off redundancy": { weak: "Weak without sound", opportunity: "Sound-off experience could be clearer" },
  "Text legibility & hold time": { weak: "Hard-to-read text", opportunity: "Text could be easier to read" },
  "Product first appearance": { weak: "Late product introduction", opportunity: "Product could appear sooner" },
  "Product visible duration": { weak: "Product seen too briefly", opportunity: "Product could stay in view longer" },
  "Cut frequency vs platform pacing": { weak: "Slow editing pace", opportunity: "Pace could be tighter" },
  "Native feel vs polished ad": { weak: "Feels polished rather than native", opportunity: "Style could feel more native" },
  "Duration": { weak: "Longer than the placement favours", opportunity: "Slightly long for the placement" },
  "Safe-zone overlap across full runtime": { weak: "Content under interface overlays", opportunity: "Content close to interface overlays" },
  "Safe-zone overlap": { weak: "Content under interface overlays", opportunity: "Content close to interface overlays" },
  "Aspect ratio fit": { weak: "Shape not suited to the placement", opportunity: "Shape not ideal for the placement" },
  "Resolution quality": { weak: "Resolution below guidance", opportunity: "Resolution below guidance" },
  "On-screen text legibility": { weak: "Hard-to-read text", opportunity: "Text could be easier to read" },
  "Product framing & legibility": { weak: "Product framing needs work", opportunity: "Product framing could be clearer" },
  "Scroll-stopping composition": { weak: "Composition may not stop the scroll", opportunity: "Composition could stop the scroll more" },
  "Message clarity at a glance": { weak: "Message unclear at a glance", opportunity: "Message could read faster" },
};

const positive = (name: string) => POSITIVE[name] ?? `Strong ${criterionLabel(name).toLowerCase()}`;
const negative = (name: string, status: "weak" | "opportunity") => NEGATIVE[name]?.[status] ?? `${criterionLabel(name)} needs attention`;

export type Headline = { headline: string; summary: string };

export function strategicHeadline(state: PlacementState, topAction: string | null): Headline {
  const s = state.strategic;
  const best = state.strengths[0];
  const gap = state.improvements[0];
  // Too little scored to draw a conclusion: say so rather than dress it up.
  if (s.scored < MIN_ASSESSED_STRATEGIC) {
    return { headline: "Too little could be assessed to draw a firm conclusion.", summary: `Only ${s.scored} strategic check${s.scored === 1 ? " was" : "s were"} scored for this placement, so the readiness score should be read as provisional.` };
  }
  const parts: string[] = [];
  if (best) parts.push(`${positive(best.name)}.`);
  if (gap) parts.push(`${negative(gap.name, gap.status as "weak" | "opportunity")}.`);
  const headline = parts.length > 0 ? parts.join(" ") : "Assessed, with nothing flagged to change.";
  const tally = `${s.strong} of ${s.scored} scored checks are strong${s.weak > 0 ? `, ${s.weak} ${s.weak === 1 ? "is" : "are"} weak` : ""}${s.opportunity > 0 ? `, and ${s.opportunity} ${s.opportunity === 1 ? "is an opportunity" : "are opportunities"}` : ""}.`;
  const summary = [tally, topAction ? `The change most worth making first: ${topAction.charAt(0).toLowerCase()}${topAction.slice(1).replace(/[.]+$/, "")}.` : ""].filter(Boolean).join(" ");
  return { headline, summary };
}

// The same two findings the headline is made of, kept apart so a screen can label them: the strongest verified result and the most
// important gap, in the same fixed phrases. Null where there is nothing to say (too little was assessed, or nothing was found). It reads
// the same state as strategicHeadline and adds no judgement of its own.
export type HeadlineParts = { strength: string | null; gap: string | null };

export function headlineParts(state: PlacementState): HeadlineParts | null {
  if (state.strategic.scored < MIN_ASSESSED_STRATEGIC) return null;
  const best = state.strengths[0];
  const gap = state.improvements[0];
  if (!best && !gap) return null;
  return { strength: best ? positive(best.name) : null, gap: gap ? negative(gap.name, gap.status as "weak" | "opportunity") : null };
}
