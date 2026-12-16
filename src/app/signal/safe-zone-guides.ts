import type { Platform } from "./data";

// The safe zones for Meta's Reels and Stories and for TikTok: where each interface sits on a 1080 x 1920 screen, with the step on the
// right where the action-button column is. The report draws them over the creative, and they are
// also what the scored safe-zone check measures for these placements from methodology 3.0.2 (v3/score.ts); analyses made earlier keep
// the margins they were scored with (SAFE_ZONE_THRESHOLDS and SAFE_ZONE_SIDES in data.ts).
//
// Geometry traced to the pixel from the owner's 1080 x 1920 layout files (2026-12-16): Meta Reels keeps 269px clear at the top, 677px at
// the bottom, 63px at the left and 66px at the right, widening to 230px on the right from 1,151px down beside the buttons; TikTok keeps
// 240px at the top, 660px at the bottom and 120px at each side, widening to 300px on the right from 840px down. Meta Stories uses the
// Reels layout.

export type GuideId = "meta" | "tiktok";
export type SafeZoneGuide = {
  id: GuideId;
  label: string;
  // Pixels on the 1080 x 1920 screen the layouts are drawn for.
  top: number;
  bottom: number;
  left: number;
  right: number;
  // From `y` down, the right margin is `right` instead (the button column).
  step: { y: number; right: number };
  // A sentence for an accessible name or tooltip, and the short form for a caption.
  describe: string;
  short: string;
};

export const GUIDE_W = 1080;
export const GUIDE_H = 1920;

export const SAFE_ZONE_GUIDES: Record<GuideId, SafeZoneGuide> = {
  meta: {
    id: "meta",
    label: "Meta",
    top: 269,
    bottom: 677,
    left: 63,
    right: 66,
    step: { y: 1151, right: 230 },
    describe: "Meta Reels and Stories on a 1080 × 1920 screen: 269px clear at the top, 677px at the bottom, 63px at the left, 66px at the right and 230px on the right beside the buttons",
    short: "269px top, 677px bottom, 63px left, 66px right, 230px beside the buttons (1080 × 1920)",
  },
  tiktok: {
    id: "tiktok",
    label: "TikTok",
    top: 240,
    bottom: 660,
    left: 120,
    right: 120,
    step: { y: 840, right: 300 },
    describe: "TikTok on a 1080 × 1920 screen: 240px clear at the top, 660px at the bottom, 120px at each side and 300px on the right beside the buttons",
    short: "240px top, 660px bottom, 120px sides, 300px beside the buttons (1080 × 1920)",
  },
};

export const GUIDE_ORDER: GuideId[] = ["meta", "tiktok"];

// The guide for a placement, where one is drawn: Meta's vertical placements and TikTok. Feeds and YouTube keep their simple margins.
export function guideForPlatform(p: Platform): GuideId | null {
  if (p === "TikTok") return "tiktok";
  if (p === "Meta" || p === "Meta Stories" || (/(?:Stories|Reels)$/.test(p) && /^(?:Facebook|Instagram)/.test(p))) return "meta";
  return null;
}

// The layout in one sentence, for a finding's evidence: "The TikTok safe zone keeps 240px at the top, 660px at the bottom, 120px at each
// side and 300px beside the buttons clear, on a 1080 × 1920 screen."
export function guideSentence(g: SafeZoneGuide, label: string): string {
  const sides = g.left === g.right ? `${g.left}px at each side` : `${g.left}px at the left, ${g.right}px at the right`;
  return `The ${label} safe zone keeps ${g.top}px at the top, ${g.bottom}px at the bottom, ${sides} and ${g.step.right}px beside the buttons clear, on a 1080 × 1920 screen.`;
}

// Whether a creative is tall enough for these 9:16 screen guides to say anything about it.
export const isVerticalRatio = (ratio: number) => ratio > 0 && ratio < 0.7;

// The safe area as a polygon, in percent of the screen's width and height, clockwise from the top left.
export function guidePolygon(g: SafeZoneGuide): [number, number][] {
  const x = (px: number) => (px / GUIDE_W) * 100;
  const y = (px: number) => (px / GUIDE_H) * 100;
  return [
    [x(g.left), y(g.top)],
    [x(GUIDE_W - g.right), y(g.top)],
    [x(GUIDE_W - g.right), y(g.step.y)],
    [x(GUIDE_W - g.step.right), y(g.step.y)],
    [x(GUIDE_W - g.step.right), y(GUIDE_H - g.bottom)],
    [x(g.left), y(GUIDE_H - g.bottom)],
  ];
}

// SVG for the guide over a box of any size (viewBox in percent, stretched to the box): the covered area shaded, the safe area dashed.
// Shared by the report (React renders the same markup) and the PDF. Colours are passed in so each surface uses its own palette.
export function guideSvg(g: SafeZoneGuide, colours: { shade: string; line: string }, className = ""): string {
  const pts = guidePolygon(g).map(([px, py]) => `${px.toFixed(3)},${py.toFixed(3)}`);
  const hole = `M${pts.join(" L")} Z`;
  return `<svg class="${className}" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" style="position:absolute;inset:0;width:100%;height:100%;overflow:visible"><path d="M0,0 L100,0 L100,100 L0,100 Z ${hole}" fill-rule="evenodd" fill="${colours.shade}"/><path d="${hole}" fill="none" stroke="${colours.line}" stroke-width="1" stroke-dasharray="4 3" vector-effect="non-scaling-stroke"/></svg>`;
}
