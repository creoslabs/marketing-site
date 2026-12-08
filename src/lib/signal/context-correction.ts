import { ARCHETYPES, AUDIO_INTENTS, OFFERINGS, PRODUCTION_STYLES, type Archetype, type AudioIntent, type CreativeContext, type Offering, type Presentation, type ProductionStyle } from "./applicability";

// A person's correction of how Signal read their creative. It changes what the creative is understood to be, so which techniques
// are expected of it. It can never touch a technical requirement (those are checked against the file and published sources, and
// the assessment's technical side takes no creative context at all), and it cannot switch an outcome off: the strategic outcome is
// always assessed whatever the creative is called.

export type Correction = {
  archetype?: Archetype;
  productionStyle?: ProductionStyle;
  offering?: Offering;
  audioIntent?: AudioIntent;
  // Free text for the team's own record. It is shown, never sent to a model.
  note?: string;
};

export const MAX_NOTE = 500;

export type StoredCorrection = { current: Correction; by: string; at: string; history: { correction: Correction; by: string; at: string }[] };

const pick = <T extends string>(v: unknown, allowed: readonly T[]): T | undefined => (typeof v === "string" && (allowed as readonly string[]).includes(v) ? (v as T) : undefined);

export function parseCorrection(raw: unknown): { ok: true; correction: Correction } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") return { ok: false, error: "Nothing to save." };
  const r = raw as Record<string, unknown>;
  const out: Correction = {};
  for (const [key, allowed] of [["archetype", ARCHETYPES], ["productionStyle", PRODUCTION_STYLES], ["offering", OFFERINGS], ["audioIntent", AUDIO_INTENTS]] as const) {
    if (r[key] === undefined || r[key] === null || r[key] === "") continue;
    const v = pick(r[key], allowed as readonly string[]);
    if (!v) return { ok: false, error: `That isn’t a recognised ${key === "productionStyle" ? "production style" : key === "audioIntent" ? "audio approach" : key}.` };
    (out as Record<string, string>)[key] = v;
  }
  if (typeof r.note === "string") {
    const note = r.note.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, MAX_NOTE);
    if (note) out.note = note;
  }
  if (!out.archetype && !out.productionStyle && !out.offering && !out.audioIntent && !out.note) return { ok: false, error: "Choose at least one thing to correct." };
  return { ok: true, correction: out };
}

// The picture style implied by a production style, for the older single `presentation` field that earlier rules read.
const PRESENTATION_FOR: Partial<Record<ProductionStyle, Presentation>> = {
  animation: "animation_graphic", motion_graphics: "animation_graphic", stop_motion: "animation_graphic", typography_led: "animation_graphic",
  screen_recording: "screen_recording", live_action: "people_led", photography: "mixed", mixed_media: "mixed", cinematic: "mixed", documentary: "people_led", ai_generated: "mixed", other: "mixed",
};

// The inferred reading with the person's corrections laid over it, each corrected dimension recorded as theirs. With no inferred
// reading at all the correction still stands on its own, with the fields it doesn't cover left unknown.
export function applyCorrection(base: CreativeContext | null | undefined, c: Correction | null | undefined): CreativeContext | null {
  if (!c) return base ?? null;
  const touched = c.archetype || c.productionStyle || c.offering || c.audioIntent;
  if (!touched) return base ?? null;
  const start: CreativeContext = base ?? { creativeType: "other", offering: "other", presentation: "mixed", offeringLabel: "", basis: "Described by your team.", confidence: "high" };
  const confirmed = { ...(start.confirmed ?? {}) };
  const next: CreativeContext = { ...start };
  if (c.archetype) { next.archetype = c.archetype; confirmed.archetype = true; }
  if (c.productionStyle) {
    next.productionStyle = c.productionStyle;
    confirmed.productionStyle = true;
    next.presentation = PRESENTATION_FOR[c.productionStyle] ?? next.presentation;
  }
  if (c.offering) { next.offering = c.offering; confirmed.offering = true; }
  if (c.audioIntent) { next.audioIntent = c.audioIntent; confirmed.audioIntent = true; }
  // A person's statement is not uncertain: the reading is now confident, and confirmed.
  next.confidence = "high";
  next.confirmed = confirmed;
  return next;
}

// Whether a correction changes anything the rules read, so the person is told reassessment is needed only when it is.
export function correctionChangesReading(base: CreativeContext | null | undefined, c: Correction): boolean {
  const merged = applyCorrection(base, c);
  if (!merged) return false;
  const keys = ["archetype", "productionStyle", "offering", "audioIntent", "presentation"] as const;
  return keys.some((k) => (merged[k] ?? null) !== ((base ?? null)?.[k] ?? null));
}

// Appends to the record, keeping the previous corrections so what changed, and who changed it, stays visible.
export function recordCorrection(existing: StoredCorrection | null | undefined, c: Correction, by: string, at: string): StoredCorrection {
  const history = [...(existing?.history ?? []), ...(existing ? [{ correction: existing.current, by: existing.by, at: existing.at }] : [])].slice(-20);
  // Corrections accumulate: a new one changes only what it names.
  return { current: { ...(existing?.current ?? {}), ...c }, by, at, history };
}

// What is read back from storage is untrusted until it has been through the same checks.
export function sanitiseStored(raw: unknown): StoredCorrection | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const cur = parseCorrection(r.current);
  if (!cur.ok) return null;
  const hist = Array.isArray(r.history) ? r.history.flatMap((h) => { const p = parseCorrection((h as { correction?: unknown })?.correction); return p.ok ? [{ correction: p.correction, by: String((h as { by?: unknown }).by ?? ""), at: String((h as { at?: unknown }).at ?? "") }] : []; }) : [];
  return { current: cur.correction, by: typeof r.by === "string" ? r.by : "", at: typeof r.at === "string" ? r.at : "", history: hist.slice(-20) };
}
