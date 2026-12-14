// The placements a person can choose for a new analysis (methodology 2.3.0), and what Signal can say about a creative's fit for
// each before anything is analysed. Pure and client-safe: the New analysis screen, the analyse route, the pipeline and the reports
// all read this file, so the selector, the validation and the assessment cannot disagree.
//
// A placement is where an ad is shown (Instagram Reels, YouTube In-Stream). Demand Gen is a Google campaign type that serves across
// several YouTube placements, and Spark Ads is a TikTok ad format inside the For You feed: neither is a placement, so neither is
// offered here. The values a placement is checked against live in specs.ts (requirements stated on an official page) and data.ts
// (Signal's best-practice guidelines); the sources are listed in docs/signal-placements.md.

import { ASPECT_TARGETS, DURATION_THRESHOLDS, PLATFORM_LABEL, type AssetFormat, type Format, type Platform } from "./data";
import { ASPECT_TOLERANCE, specFor } from "./specs";
import { formatClock } from "./format";

export type PlacementFamily = "meta" | "tiktok" | "youtube";

export type PlacementDef = {
  id: Platform;
  family: PlacementFamily;
  // The group the selector shows it under. Null where a platform has one group (every platform from 2.5.0).
  group: string | null;
  // What the selector calls it.
  label: string;
  // The media types the placement runs, as far as an official page says. A type outside this list cannot be assessed for it.
  formats: Format[];
  // Whether Signal assesses a carousel there. Meta's Ads Guide (read 2026-12-14) lists carousel specs for Feed, Stories and Reels on both
  // apps, but outside Feed they are shown differently (one to three cards at a time in Instagram Stories, images only in Facebook
  // Stories and in Reels, product tiles below the ad in Facebook Reels) and several pages contradict themselves. Signal's carousel
  // assessment is built for swiping through cards in a feed, so it is offered for Feed only (docs/signal-placements.md, Carousels).
  carousel: boolean;
  // The shape of the screen the placement draws the creative on, for the preview. Null: the placement takes the creative's own shape
  // within the ratios it accepts (Meta's feeds).
  canvas: { ratio: number; label: string } | null;
  // How the platform says it shows a creative of a different shape, in Signal's words, or null where no official page says. Only an
  // official statement changes how the safe zone is measured (fitInPlacement).
  wider?: string;
  taller?: string;
  // The longest video the placement plays in full, where the platform says a longer one is cut short.
  playsUpTo?: number;
};

const V916 = { ratio: 9 / 16, label: "9:16" };
const H169 = { ratio: 16 / 9, label: "16:9" };

export const PLACEMENT_DEFS: PlacementDef[] = [
  // 2.5.0: Meta is three placements, each covering Facebook and Instagram (the stricter of the two apps' stated limits applies).
  { id: "Facebook & Instagram Feed", family: "meta", group: null, label: "Feed", formats: ["video", "static"], carousel: true, canvas: null, taller: "Facebook Feed does not list 9:16 or 2:3 among the ratios it accepts." },
  { id: "Facebook & Instagram Stories", family: "meta", group: null, label: "Stories", formats: ["video", "static"], carousel: false, canvas: V916 },
  { id: "Facebook & Instagram Reels", family: "meta", group: null, label: "Reels", formats: ["video", "static"], carousel: false, canvas: V916 },
  // TikTok's Auction In-Feed spec covers video only; no official In-Feed image spec could be read.
  { id: "TikTok", family: "tiktok", group: null, label: "For You feed (In-Feed)", formats: ["video"], carousel: false, canvas: V916 },
  {
    id: "YouTube In-Stream",
    family: "youtube",
    group: null,
    label: "In-Stream",
    formats: ["video"],
    carousel: false,
    canvas: H169,
    taller: "Google's player adjusts to ratios between 16:9 and 9:16, so a vertical video shows with bars either side.",
  },
  {
    id: "YouTube In-Feed",
    family: "youtube",
    group: null,
    label: "In-Feed",
    formats: ["video"],
    carousel: false,
    canvas: H169,
    taller: "Google accepts vertical video for in-feed but says some campaign types do not show vertical ads there.",
  },
  {
    id: "YouTube Shorts",
    family: "youtube",
    group: null,
    label: "Shorts",
    formats: ["video"],
    carousel: false,
    canvas: V916,
    wider: "Google serves horizontal video in Shorts with blurred bars above and below.",
    playsUpTo: 60,
  },
];

export const FAMILIES: { id: PlacementFamily; name: string }[] = [
  { id: "meta", name: "Meta" },
  { id: "tiktok", name: "TikTok" },
  { id: "youtube", name: "YouTube" },
];

export const SELECTABLE_PLACEMENTS: Platform[] = PLACEMENT_DEFS.map((d) => d.id);
// Kept so earlier analyses read exactly as they were assessed, never offered for a new one.
export const LEGACY_PLACEMENTS: Platform[] = [
  "Meta", "Meta Stories", "Meta Feed", "YouTube Demand Gen", "Snapchat", "Pinterest",
  // Offered under 2.3.0 and 2.4.0, when Meta was assessed per app.
  "Facebook Feed", "Instagram Feed", "Facebook Stories", "Instagram Stories", "Facebook Reels", "Instagram Reels",
];

// Placements in the order the selector lists them (Meta, TikTok, YouTube), so the first one, which leads the library card, is predictable.
export const inPlacementOrder = (ps: Platform[]): Platform[] => [...ps].sort((a, b) => SELECTABLE_PLACEMENTS.indexOf(a) - SELECTABLE_PLACEMENTS.indexOf(b));
export const isSelectablePlacement = (p: unknown): p is Platform => typeof p === "string" && (SELECTABLE_PLACEMENTS as string[]).includes(p);
export const placementDef = (p: Platform): PlacementDef | null => PLACEMENT_DEFS.find((d) => d.id === p) ?? null;
export const placementsOf = (family: PlacementFamily): PlacementDef[] => PLACEMENT_DEFS.filter((d) => d.family === family);
export function familyOf(p: Platform): PlacementFamily | null {
  const d = placementDef(p);
  if (d) return d.family;
  if (p.startsWith("Meta")) return "meta";
  if (p.startsWith("YouTube")) return "youtube";
  return p === "TikTok" ? "tiktok" : null;
}
// The selector's groups for one platform, in order.
export function groupsOf(family: PlacementFamily): { name: string | null; items: PlacementDef[] }[] {
  const out: { name: string | null; items: PlacementDef[] }[] = [];
  for (const d of placementsOf(family)) {
    const g = out.find((x) => x.name === d.group);
    if (g) g.items.push(d);
    else out.push({ name: d.group, items: [d] });
  }
  return out;
}

// ---------------------------------------------------------------------
// Suitability, from the creative's own facts
// ---------------------------------------------------------------------

export type CreativeSpecs = { format: AssetFormat; width: number | null; height: number | null; durationSeconds?: number | null };

//   recommended   the media type runs there, nothing breaks a stated requirement, and the shape is one the platform recommends
//   adapt         it can be assessed, but it breaks a stated requirement or is not a recommended shape (or plays cut short): it would
//                 need adapting, and the analysis will say how much that costs. A person may still choose it.
//   unsupported   the placement does not run this media type (or a carousel), so it cannot be assessed at all
export type SuitabilityLevel = "recommended" | "adapt" | "unsupported";
export type Suitability = { level: SuitabilityLevel; reasons: string[] };

export const SUITABILITY_LABEL: Record<SuitabilityLevel, string> = { recommended: "Recommended", adapt: "May need adapting", unsupported: "Not supported" };

const near = (a: number, b: number, tol = ASPECT_TOLERANCE) => Math.abs(a - b) / b <= tol;
const ratioText = (r: number) => {
  const known = [
    [9 / 16, "9:16"], [16 / 9, "16:9"], [1, "1:1"], [4 / 5, "4:5"], [2 / 3, "2:3"], [4 / 3, "4:3"], [1.91, "1.91:1"],
  ] as const;
  return known.find(([v]) => near(r, v))?.[1] ?? `${r.toFixed(2)}:1`;
};

export function suitabilityOf(p: Platform, s: CreativeSpecs): Suitability {
  const def = placementDef(p);
  const label = def?.label ?? PLATFORM_LABEL[p];
  const format: Format = s.format === "carousel" ? "static" : s.format;
  if (s.format === "carousel" && !def?.carousel) return { level: "unsupported", reasons: ["Signal assesses carousels for Meta's Feed only."] };
  if (def && !def.formats.includes(format)) return { level: "unsupported", reasons: [format === "static" ? `${label} runs video only.` : `${label} runs images only.`] };
  const reasons: string[] = [];
  let adapt = false;
  const w = s.width ?? 0;
  const h = s.height ?? 0;
  if (w > 0 && h > 0) {
    const ratio = w / h;
    const spec = specFor(p);
    const acc = format === "static" && spec.acceptedAspectStatic !== undefined ? spec.acceptedAspectStatic : spec.acceptedAspect;
    if (spec.formats.includes(format) && acc) {
      const ok = "ratios" in acc ? acc.ratios.some((r) => near(ratio, r.ratio)) : ratio >= acc.between[0] * (1 - ASPECT_TOLERANCE) && ratio <= acc.between[1] * (1 + ASPECT_TOLERANCE);
      if (!ok) {
        adapt = true;
        reasons.push(`${ratioText(ratio)} isn't a ratio ${label} accepts (${"ratios" in acc ? acc.ratios.map((r) => r.label).join(", ") : acc.label}).`);
      }
    }
    const targets = ASPECT_TARGETS[p][format];
    if (targets.length && !targets.some((t) => Math.abs(ratio - t.ratio) < 0.03)) {
      adapt = true;
      const wants = targets.map((t) => t.label).join(" or ");
      if (!reasons.length) reasons.push(`${ratioText(ratio)} isn't the recommended shape for ${label} (${wants}).`);
    }
    if (spec.formats.includes(format)) {
      const minW = spec.minWidth?.[format];
      if (minW != null && w < minW) {
        adapt = true;
        reasons.push(`${w}px wide; ${label} needs at least ${minW}px.`);
      }
    }
  }
  const d = s.durationSeconds;
  if (format === "video" && d != null && d > 0) {
    const spec = specFor(p);
    if (spec.duration?.maxSeconds != null && d > spec.duration.maxSeconds) {
      adapt = true;
      reasons.push(`${formatClock(d)} is longer than the ${formatClock(spec.duration.maxSeconds)} limit for ${label}.`);
    } else if (spec.duration?.minSeconds != null && d < spec.duration.minSeconds) {
      adapt = true;
      reasons.push(`${formatClock(d)} is shorter than the ${formatClock(spec.duration.minSeconds)} minimum for ${label}.`);
    } else if (def?.playsUpTo && d > def.playsUpTo) {
      adapt = true;
      reasons.push(`Only the first ${def.playsUpTo} seconds play in ${label}.`);
    } else if (d > DURATION_THRESHOLDS[p].partialSeconds) {
      // Longer than Signal's guideline is an opportunity in the analysis, not a reason to avoid the placement.
      reasons.push(`Longer than Signal's ${DURATION_THRESHOLDS[p].partialSeconds}s guideline for ${label}.`);
    }
  }
  return { level: adapt ? "adapt" : "recommended", reasons };
}

// The placements of one platform that suit the creative, to pre-select. Never empty for a format the platform runs: when nothing is
// recommended, nothing is pre-selected and the person chooses.
export function recommendedPlacements(family: PlacementFamily, s: CreativeSpecs): Platform[] {
  return placementsOf(family)
    .filter((d) => suitabilityOf(d.id, s).level === "recommended")
    .map((d) => d.id);
}

// What is wrong with a requested set of placements, for the analyse route. Null when it can be analysed. The placements may come from
// several platforms (from 2026-12-14): each is assessed on its own, exactly as before, and the headline stays their average.
export function placementsProblem(placements: Platform[], format: AssetFormat): string | null {
  if (placements.length === 0) return "Choose at least one placement.";
  const bad = placements.find((p) => !isSelectablePlacement(p));
  if (bad) return `${PLATFORM_LABEL[bad]} isn't a placement a new analysis can use.`;
  for (const p of placements) {
    const s = suitabilityOf(p, { format, width: null, height: null });
    if (s.level === "unsupported") return s.reasons[0];
  }
  return null;
}

// ---------------------------------------------------------------------
// How the creative sits in the placement's frame
// ---------------------------------------------------------------------

// The creative is always drawn whole: never stretched and never cropped. Where its shape differs from the placement's screen it sits
// in the middle with bars. `contentTopPct` and `contentHeightPct` place it in the frame (percent of the frame's height), so a safe
// zone measured against the frame can be read against the creative.
//   official  the platform says it shows this shape with bars (Shorts, horizontal video), so measuring against the frame is right
//   assumed   no official page says how this shape is shown; the preview shows it whole, and the safe zone stays measured against
//             the creative's own frame (as Signal always has)
export type PlacementFit = {
  creativeRatio: number;
  frameRatio: number;
  mode: "native" | "letterbox" | "pillarbox";
  basis: "native" | "official" | "assumed";
  note: string | null;
  contentTopPct: number;
  contentHeightPct: number;
  contentLeftPct: number;
  contentWidthPct: number;
};

export function fitInPlacement(p: Platform, width: number, height: number): PlacementFit {
  const def = placementDef(p);
  const creativeRatio = width > 0 && height > 0 ? width / height : 1;
  const spec = specFor(p);
  // A placement with no fixed screen (Meta's feeds) takes the creative's own shape within the ratios it accepts.
  let frameRatio = def?.canvas?.ratio ?? creativeRatio;
  if (!def?.canvas && spec.acceptedAspect && "between" in spec.acceptedAspect) frameRatio = Math.min(Math.max(creativeRatio, spec.acceptedAspect.between[0]), spec.acceptedAspect.between[1]);
  if (!def?.canvas && spec.acceptedAspect && "ratios" in spec.acceptedAspect) {
    const rs = spec.acceptedAspect.ratios.map((r) => r.ratio);
    if (!rs.some((r) => near(creativeRatio, r))) frameRatio = rs.reduce((best, r) => (Math.abs(r - creativeRatio) < Math.abs(best - creativeRatio) ? r : best), rs[0]);
  }
  const base = { creativeRatio, frameRatio };
  if (near(creativeRatio, frameRatio, 0.01)) return { ...base, mode: "native", basis: "native", note: null, contentTopPct: 0, contentHeightPct: 100, contentLeftPct: 0, contentWidthPct: 100 };
  // The full name ("Meta Reels", "YouTube In-Stream"): this note is read on a report, away from the platform card.
  const label = PLATFORM_LABEL[p];
  if (creativeRatio > frameRatio) {
    // Wider than the frame: full width, bars above and below.
    const h = (frameRatio / creativeRatio) * 100;
    const statement = def?.wider ?? null;
    return { ...base, mode: "letterbox", basis: statement ? "official" : "assumed", note: statement ?? `${label} doesn't publish how it shows a creative this wide. Shown whole, with bars, never cropped.`, contentTopPct: (100 - h) / 2, contentHeightPct: h, contentLeftPct: 0, contentWidthPct: 100 };
  }
  const wPct = (creativeRatio / frameRatio) * 100;
  const statement = def?.taller ?? null;
  return { ...base, mode: "pillarbox", basis: statement && p.startsWith("YouTube In-Stream") ? "official" : "assumed", note: statement ?? `${label} doesn't publish how it shows a creative this tall. Shown whole, with bars, never cropped.`, contentTopPct: 0, contentHeightPct: 100, contentLeftPct: (100 - wPct) / 2, contentWidthPct: wPct };
}

// Key content's clearance from the top and bottom of the creative, read against the placement's frame. Only an official letterbox
// changes it (the bars add to the clearance); otherwise the creative's own frame is what the placement's interface covers.
export function clearanceInPlacement(fit: PlacementFit, topPct: number, bottomPct: number): { topPct: number; bottomPct: number; adjusted: boolean } {
  if (fit.mode !== "letterbox" || fit.basis !== "official") return { topPct, bottomPct, adjusted: false };
  const scale = fit.contentHeightPct / 100;
  const round = (n: number) => Math.round(n * 10) / 10;
  return { topPct: round(fit.contentTopPct + topPct * scale), bottomPct: round(fit.contentTopPct + bottomPct * scale), adjusted: true };
}

// ---------------------------------------------------------------------
// What is saved with an analysis
// ---------------------------------------------------------------------

// The placements an analysis was assessed for, and the context they were chosen in, saved with it (analysis_meta.placements and,
// once migration 0042 is applied, signal_assets.placement_selection). Suitability is worked out on the server from the measured
// file, so it records what the file was, not what a browser guessed. Analyses made before 2.3.0 have none: their placements came
// with the platform card (placementContextOf says so).
export type PlacementRecord = {
  version: 1;
  selected: Platform[];
  suitability: Partial<Record<Platform, { level: SuitabilityLevel; reasons: string[] }>>;
  detected: { format: AssetFormat; width: number | null; height: number | null; durationSeconds: number | null };
};

export function placementRecord(selected: Platform[], s: CreativeSpecs): PlacementRecord {
  const suitability: PlacementRecord["suitability"] = {};
  for (const p of selected) suitability[p] = suitabilityOf(p, s);
  return { version: 1, selected: [...selected], suitability, detected: { format: s.format, width: s.width, height: s.height, durationSeconds: s.durationSeconds ?? null } };
}

export function sanitisePlacementRecord(raw: unknown): PlacementRecord | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<PlacementRecord>;
  if (r.version !== 1 || !Array.isArray(r.selected)) return null;
  const selected = r.selected.filter((p): p is Platform => typeof p === "string" && p in PLATFORM_LABEL);
  const suitability: PlacementRecord["suitability"] = {};
  for (const p of selected) {
    const v = r.suitability?.[p];
    if (v && (v.level === "recommended" || v.level === "adapt" || v.level === "unsupported")) suitability[p] = { level: v.level, reasons: Array.isArray(v.reasons) ? v.reasons.filter((x) => typeof x === "string") : [] };
  }
  const d = r.detected;
  return { version: 1, selected, suitability, detected: { format: d?.format ?? "video", width: typeof d?.width === "number" ? d.width : null, height: typeof d?.height === "number" ? d.height : null, durationSeconds: typeof d?.durationSeconds === "number" ? d.durationSeconds : null } };
}

// How the placements of an analysis were decided, in words a report can show.
export function placementContextOf(record: PlacementRecord | null, platforms: Platform[]): { chosen: boolean; text: string } {
  if (record) {
    const adapted = record.selected.filter((p) => record.suitability[p]?.level === "adapt");
    return { chosen: true, text: `Chosen for this analysis: ${record.selected.map((p) => PLATFORM_LABEL[p]).join(", ")}${adapted.length ? `. ${adapted.map((p) => PLATFORM_LABEL[p]).join(", ")} ${adapted.length === 1 ? "was" : "were"} chosen although the creative may need adapting for ${adapted.length === 1 ? "it" : "them"}` : ""}.` };
  }
  return { chosen: false, text: `Assessed for the placements that came with the platform chosen at the time (${platforms.map((p) => PLATFORM_LABEL[p]).join(", ")}), before placements were chosen one by one.` };
}

// A revision of an earlier analysis is assessed for today's equivalents of the placements its original was assessed for: Meta's
// earlier values (the combined ones before 2.3.0, the per-app ones of 2.3.0 and 2.4.0) become Meta's Feed, Stories or Reels; a
// Facebook and an Instagram placement of the same kind become one. Demand Gen (a campaign type), Snapchat and Pinterest have no
// equivalent and are dropped. Selectable placements pass through unchanged.
const LEGACY_EQUIVALENT: Partial<Record<Platform, Platform[]>> = {
  Meta: ["Facebook & Instagram Reels"],
  "Meta Stories": ["Facebook & Instagram Stories"],
  "Meta Feed": ["Facebook & Instagram Feed"],
  "Facebook Feed": ["Facebook & Instagram Feed"],
  "Instagram Feed": ["Facebook & Instagram Feed"],
  "Facebook Stories": ["Facebook & Instagram Stories"],
  "Instagram Stories": ["Facebook & Instagram Stories"],
  "Facebook Reels": ["Facebook & Instagram Reels"],
  "Instagram Reels": ["Facebook & Instagram Reels"],
};
export function currentPlacements(requested: Platform[]): Platform[] {
  const out: Platform[] = [];
  for (const p of requested) for (const q of isSelectablePlacement(p) ? [p] : (LEGACY_EQUIVALENT[p] ?? [])) if (!out.includes(q)) out.push(q);
  return out;
}
