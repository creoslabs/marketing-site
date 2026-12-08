import type { Archetype, AudioIntent, CreativeContext, ProductionStyle } from "./applicability";
import { criterionLabel } from "./criterion-registry";

// What the report says about how Signal read the creative, in customer words. Pure, and built only from the saved
// context and the saved assessment: nothing here is written by a model and nothing is a demonstration.

export const ARCHETYPE_LABEL: Record<Archetype, string> = {
  ugc: "UGC", talking_head: "Talking head", testimonial: "Testimonial", product_demonstration: "Product demonstration", product_transformation: "Product transformation",
  lifestyle: "Lifestyle", founder_led: "Founder-led", expert_explainer: "Expert explainer", educational: "Educational", brand_storytelling: "Brand storytelling",
  recruitment: "Recruitment", offer_led: "Offer-led", problem_solution: "Problem and solution", comparison: "Comparison", case_study: "Case study", humour: "Humour or entertainment",
  event_promotion: "Event promotion", service_demonstration: "Service demonstration", static_product: "Static product advertisement", static_testimonial: "Static testimonial", other: "Other",
};
export const STYLE_LABEL: Record<ProductionStyle, string> = {
  live_action: "Live action", animation: "Animation", motion_graphics: "Motion graphics", stop_motion: "Stop motion", screen_recording: "Screen recording", photography: "Photography",
  mixed_media: "Mixed media", ai_generated: "AI-generated imagery", typography_led: "Typography-led", cinematic: "Cinematic", documentary: "Documentary", other: "Other",
};
export const AUDIO_LABEL: Record<AudioIntent, string> = {
  spoken_dialogue: "Spoken dialogue", voiceover: "Voiceover", music_led: "Music-led", sound_effects: "Sound effects", mixed: "Mixed audio", silent_visual: "Silent, visually driven", unknown: "Not determined",
};
export const OFFERING_LABEL: Record<string, string> = {
  physical_product: "Physical product", software: "Software", service: "Service", employer_role: "Employer or role", brand_only: "Brand", event: "Event", content: "Information or content", other: "Other",
};

export type ContextRow = { label: string; value: string; how: "inferred" | "confirmed" };

// One row per dimension Signal actually read. A dimension it did not read is left out, never filled in.
export function contextRows(ctx: CreativeContext | null | undefined, objective: string | null): { rows: ContextRow[]; confidence: "high" | "medium" | "low" | null } {
  if (!ctx) return { rows: [], confidence: null };
  const how = (k: "archetype" | "productionStyle" | "offering" | "audioIntent") => (ctx.confirmed?.[k] ? ("confirmed" as const) : ("inferred" as const));
  const rows: ContextRow[] = [];
  if (ctx.archetype) rows.push({ label: "Creative type", value: [ARCHETYPE_LABEL[ctx.archetype], ...(ctx.secondaryArchetypes ?? []).map((a) => ARCHETYPE_LABEL[a].toLowerCase())].join(", "), how: how("archetype") });
  if (ctx.productionStyle) rows.push({ label: "Production style", value: STYLE_LABEL[ctx.productionStyle], how: how("productionStyle") });
  rows.push({ label: "Advertises", value: ctx.offeringLabel ? `${OFFERING_LABEL[ctx.offering] ?? "Other"}: ${ctx.offeringLabel}` : (OFFERING_LABEL[ctx.offering] ?? "Other"), how: how("offering") });
  // The objective is the one the person chose, never an inference.
  if (objective) rows.push({ label: "Objective", value: objective, how: "confirmed" });
  if (ctx.audioIntent && ctx.audioIntent !== "unknown") rows.push({ label: "Audio approach", value: AUDIO_LABEL[ctx.audioIntent], how: how("audioIntent") });
  return { rows, confidence: ctx.confidence ?? null };
}

type Row = { name: string; status: string; applicability?: "optional"; evidence: string };

export type SetAside = { name: string; label: string; kind: "optional" | "not_applicable"; reason: string };

// The checks that were not scored for this creative, each with the reason that was recorded, strongest reason first.
export function setAsideCriteria(strategic: Row[]): SetAside[] {
  return strategic
    .filter((r) => r.status === "na")
    .map((r) => ({ name: r.name, label: criterionLabel(r.name), kind: r.applicability === "optional" ? ("optional" as const) : ("not_applicable" as const), reason: r.evidence }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

// "Assessment adapted to this creative": one honest sentence from the checks actually set aside, or null when nothing was.
export function adaptationNote(strategic: Row[]): string | null {
  const set = setAsideCriteria(strategic);
  if (set.length === 0) return null;
  const names = set.map((s) => s.label.toLowerCase());
  const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  return `${list.charAt(0).toUpperCase()}${list.slice(1)} ${names.length === 1 ? "is" : "are"} not required for this execution, so ${names.length === 1 ? "it does" : "they do"} not affect the score. The assessment weighs the outcomes the creative is aiming for: attention, a clear message, and a next step suited to the objective.`;
}
