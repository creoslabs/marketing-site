// Platform requirements Signal can check as hard, technical facts.
//
// Only values stated on an official platform page go in `requirements`, each
// with the page it came from and the date it was last read. A placement whose
// requirements could not be confirmed has `verified: false` and an empty
// `requirements`: Signal then reports those checks as "Unable to verify"
// rather than failing an ad against a number it made up.
//
// Best-practice guidance (hook timing, ideal length, cut pace, safe zones)
// is NOT here. Platforms publish those as advice, not rules, so they live in
// data.ts as strategic thresholds and are never reported as failures.
//
// Re-check these against the linked pages before relying on them; platforms
// revise their specs.

import type { Format, Platform } from "./data";

export const SPECS_VERIFIED_ON = "2026-12-07";

export type SpecSource = { label: string; url: string };

export type PlatformSpec = {
  // True only when at least one requirement below is backed by an official page.
  verified: boolean;
  // Which formats the confirmed values cover. The TikTok and YouTube pages
  // are video specs, so a static image is never failed against them.
  formats: Format[];
  // Ratios the platform lists as supported (width / height). `between` means
  // any ratio in that closed range is accepted. Null: no official list.
  acceptedAspect: { ratios: { label: string; ratio: number }[] } | { between: [number, number]; label: string } | null;
  // Smallest accepted pixel size for each orientation, where stated.
  minResolution: { portrait?: [number, number]; landscape?: [number, number]; square?: [number, number]; any?: [number, number] } | null;
  // A minimum width that depends on how long the video runs (Instagram Reels). Height is not stated, so none is enforced.
  minWidthByLength?: { underSeconds: number; shortMin: number; longMin: number };
  // Where a still image has its own minimum (Meta Feed images).
  minResolutionStatic?: [number, number];
  // Video length limits in seconds, where stated.
  duration: { minSeconds?: number; maxSeconds?: number } | null;
  sources: SpecSource[];
  // Shown beside "Unable to verify".
  note?: string;
};

const R = (w: number, h: number) => ({ label: `${w}:${h}`, ratio: w / h });

export const PLATFORM_SPECS: Record<Platform, PlatformSpec> = {
  TikTok: {
    verified: true,
    formats: ["video"],
    acceptedAspect: { ratios: [R(9, 16), R(16, 9), R(1, 1)] },
    minResolution: { portrait: [540, 960], landscape: [960, 540], square: [640, 640] },
    duration: { maxSeconds: 600 },
    sources: [{ label: "TikTok Auction In-Feed Ads specs", url: "https://ads.tiktok.com/help/article?aid=6669199281502552069" }],
  },
  "Meta Feed": {
    verified: true,
    formats: ["video", "static"],
    // Meta recommends 4:5 here but does not publish a list of accepted ratios.
    acceptedAspect: null,
    minResolution: { any: [120, 120] },
    // Meta's image page: minimum width 600px, and 750px high at 4:5.
    minResolutionStatic: [600, 750],
    duration: { minSeconds: 1, maxSeconds: 241 * 60 },
    sources: [{ label: "Meta Ads Guide: Facebook Feed video", url: "https://www.facebook.com/business/ads-guide/update/video" }],
    note: "Meta recommends 4:5 for Feed but does not publish a list of accepted ratios.",
  },
  Snapchat: {
    verified: true,
    formats: ["video", "static"],
    acceptedAspect: { ratios: [R(9, 16)] },
    // The page lists 720x1280 without saying whether it is a minimum or the
    // required size, so it is not enforced as a minimum.
    minResolution: null,
    duration: { minSeconds: 3, maxSeconds: 180 },
    sources: [{ label: "Snapchat ad formats", url: "https://forbusiness.snapchat.com/advertising/ad-formats" }],
    note: "Snapchat lists 720×1280 without saying whether it is a minimum.",
  },
  "YouTube Shorts": {
    verified: true,
    formats: ["video"],
    // Google lists 16:9, 9:16 and 1:1 and says ratios in between are adapted.
    acceptedAspect: { between: [9 / 16, 16 / 9], label: "between 9:16 and 16:9" },
    minResolution: null,
    duration: { minSeconds: 6, maxSeconds: 60 },
    sources: [
      { label: "Google Ads video specs", url: "https://support.google.com/google-ads/answer/17091270" },
      { label: "Google Ads vertical video guidance", url: "https://support.google.com/google-ads/answer/9128498" },
    ],
    note: "Google does not state a minimum resolution.",
  },
  Meta: {
    // Meta publishes separate pages for Instagram Reels and Facebook Reels, and they differ. Only what Meta states is checked, and
    // where the two disagree the stricter (Instagram) value is used and says so. Both pages give 9:16 as a recommendation, not a list
    // of accepted ratios, so the aspect check stays "unable to verify". Facebook Reels states no length cap and no minimum size.
    verified: true,
    formats: ["video"],
    acceptedAspect: null,
    minResolution: null,
    minWidthByLength: { underSeconds: 30, shortMin: 250, longMin: 500 },
    duration: { maxSeconds: 15 * 60 },
    sources: [
      { label: "Meta Ads Guide: Instagram Reels video", url: "https://www.facebook.com/business/ads-guide/update/video/instagram-reels" },
      { label: "Meta Ads Guide: Facebook Reels video", url: "https://www.facebook.com/business/ads-guide/update/video/facebook-facebook-reels" },
    ],
    note: "Meta recommends 9:16 for Reels but does not publish a list of accepted ratios. The length limit and minimum width come from Instagram Reels; Facebook Reels states neither.",
  },
  "Meta Stories": {
    verified: false,
    formats: [],
    acceptedAspect: null,
    minResolution: null,
    duration: null,
    sources: [],
    note: "Meta's per-placement Stories specs could not be read from an official page.",
  },
  "YouTube Demand Gen": {
    verified: true,
    formats: ["video"],
    // Google lists these four ratios; it states a recommended length (10 to
    // 60 seconds) but no hard limit, and no minimum resolution.
    acceptedAspect: { ratios: [R(16, 9), R(9, 16), R(4, 5), R(1, 1)] },
    minResolution: null,
    duration: null,
    sources: [{ label: "Google Ads Demand Gen specs", url: "https://support.google.com/google-ads/answer/17091672" }],
    note: "Google states no hard length limit or minimum resolution for Demand Gen.",
  },
  "YouTube In-Stream": {
    verified: true,
    formats: ["video"],
    // 16:9, 9:16 and 1:1 are the sizes Google lists for in-stream and in-feed
    // video; 15 seconds is a recommendation, not a limit.
    acceptedAspect: { ratios: [R(16, 9), R(9, 16), R(1, 1)] },
    minResolution: null,
    duration: null,
    sources: [{ label: "Google Ads video specs", url: "https://support.google.com/google-ads/answer/17091270" }],
    note: "Google states no hard length limit or minimum resolution for in-stream.",
  },
  Pinterest: {
    verified: false,
    formats: [],
    acceptedAspect: null,
    minResolution: null,
    duration: null,
    sources: [],
    note: "No official Pinterest ad specs could be read.",
  },
};

// Tolerance when matching a measured ratio to a listed one. Meta publishes
// 3% for images; the same is applied to every placement.
export const ASPECT_TOLERANCE = 0.03;
