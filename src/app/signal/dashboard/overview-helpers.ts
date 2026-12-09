import type { Asset, Platform } from "../data";
import { PLATFORM_LABEL } from "../data";
import { readinessTier } from "../methodology";

// Pure helpers for the Overview, kept out of the client components so the server view can call them too.

export type Tone = "toneReady" | "toneMinor" | "toneRevise" | "toneBad";

// The readiness band the product already uses, with the colour it takes. It is an assessment against best practice, not a prediction.
export function bandOf(score: number): { label: string; short: string; tone: Tone } {
  const rounded = Math.round(score);
  const tier = readinessTier(rounded);
  if (tier === "Ready for review") return { label: tier, short: "Ready", tone: "toneReady" };
  if (tier === "Minor improvements recommended") return { label: tier, short: "Minor fixes", tone: "toneMinor" };
  if (tier === "Revision recommended") return { label: tier, short: "Revise", tone: "toneRevise" };
  return { label: tier, short: "Major revision", tone: "toneBad" };
}

const VERTICAL: Platform[] = ["TikTok", "Meta", "Meta Stories", "YouTube Shorts", "Snapchat"];

// The shape of the creative's frame: measured when the pipeline kept it, otherwise what its placement implies.
export function aspectOf(a: Asset): number {
  if (a.width && a.height) return a.width / a.height;
  if (a.format === "static") return 1;
  return VERTICAL.includes(a.platforms[0]) ? 9 / 16 : 16 / 9;
}

const RATIOS: [number, string][] = [
  [9 / 16, "9:16"],
  [4 / 5, "4:5"],
  [1, "1:1"],
  [16 / 9, "16:9"],
];

export function ratioLabel(a: Asset): string {
  const r = aspectOf(a);
  const hit = RATIOS.find(([v]) => Math.abs(v - r) < 0.03);
  return hit ? hit[1] : `${Math.round(r * 100) / 100}:1`;
}

export function placementLabel(a: Asset): string {
  const first = a.platforms[0];
  const label = first ? PLATFORM_LABEL[first] : "No placement";
  return a.platforms.length > 1 ? `${label} +${a.platforms.length - 1}` : label;
}
