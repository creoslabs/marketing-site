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

// When the values below were last read. Placements added in methodology 2.3.0, and the YouTube placements re-read for it, carry
// the 2.3.0 date; an analysis made earlier is always read against the values it was assessed against (LEGACY_SPECS below).
export const SPECS_VERIFIED_ON = "2026-12-13";
export const SPECS_2_2_VERIFIED_ON = "2026-12-07";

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
  // Where a still image has its own accepted ratios (Instagram Feed images: 4:5 to 1.91:1, video: 9:16 to 1.91:1).
  acceptedAspectStatic?: { ratios: { label: string; ratio: number }[] } | { between: [number, number]; label: string } | null;
  // A minimum width with no stated height (Meta lists most minimums this way), per media type.
  minWidth?: { video?: number; static?: number };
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
  // Where official pages disagree on the full list of accepted ratios, the ratios EVERY one of them accepts. An asset in one of these
  // satisfies every documented interpretation, so it passes; any other ratio stays "Unable to verify". Applies from 2.5.0.
  consensusAspect?: { label: string; ratio: number }[];
};

const R = (w: number, h: number) => ({ label: w === 191 ? "1.91:1" : `${w}:${h}`, ratio: w / h });

const page = (label: string, url: string): SpecSource => ({ label, url });
const META_RATIOS = page("Meta Business Help: aspect ratios by placement", "https://www.facebook.com/business/help/682655495435254");
const META_FB_FEED_VIDEO = page("Meta Ads Guide: Facebook Feed video", "https://www.facebook.com/business/ads-guide/update/video/facebook-feed");
const META_FB_FEED_IMAGE = page("Meta Ads Guide: Facebook Feed image", "https://www.facebook.com/business/ads-guide/update/image/facebook-feed");
const META_IG_FEED_VIDEO = page("Meta Ads Guide: Instagram Feed video", "https://www.facebook.com/business/ads-guide/update/video/instagram-feed");
const META_IG_FEED_IMAGE = page("Meta Ads Guide: Instagram Feed image", "https://www.facebook.com/business/ads-guide/update/image/instagram-feed");
const META_FB_STORY_VIDEO = page("Meta Ads Guide: Facebook Stories video", "https://www.facebook.com/business/ads-guide/update/video/facebook-story");
const META_FB_STORY_IMAGE = page("Meta Ads Guide: Facebook Stories image", "https://www.facebook.com/business/ads-guide/update/image/facebook-story");
const META_IG_STORY_VIDEO = page("Meta Ads Guide: Instagram Stories video", "https://www.facebook.com/business/ads-guide/update/video/instagram-story");
const META_IG_STORY_IMAGE = page("Meta Ads Guide: Instagram Stories image", "https://www.facebook.com/business/ads-guide/update/image/instagram-story");
const META_FB_REELS_VIDEO = page("Meta Ads Guide: Facebook Reels video", "https://www.facebook.com/business/ads-guide/update/video/facebook-facebook-reels");
const META_FB_REELS_IMAGE = page("Meta Ads Guide: Facebook Reels image", "https://www.facebook.com/business/ads-guide/update/image/facebook-facebook-reels");
const META_IG_REELS_VIDEO = page("Meta Ads Guide: Instagram Reels video", "https://www.facebook.com/business/ads-guide/update/video/instagram-reels");
const META_IG_REELS_IMAGE = page("Meta Ads Guide: Instagram Reels image", "https://www.facebook.com/business/ads-guide/update/image/instagram-reels");
const G_IN_STREAM = page("Google Ads: skippable in-stream ad specs", "https://support.google.com/google-ads/answer/6055025");
const G_NON_SKIP = page("Google Ads: non-skippable in-stream and bumper specs", "https://support.google.com/google-ads/answer/11462260");
const G_IN_FEED = page("Google Ads: in-feed video ad specs", "https://support.google.com/google-ads/answer/6227733");
const G_SHORTS = page("Google Ads: Shorts ads", "https://support.google.com/google-ads/answer/16041697");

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
    // Google: vertical is best suited to Shorts; horizontal and square are also supported (horizontal serves with blurred bars).
    acceptedAspect: { between: [9 / 16, 16 / 9], label: "between 9:16 and 16:9" },
    minResolution: null,
    // "Video ads can be up to 3 minutes long, though only the first 60 seconds will play on the Shorts feed." The minimum (6 or 10
    // seconds) depends on the campaign type, which Signal is not told, so it is not enforced.
    duration: { maxSeconds: 3 * 60 },
    sources: [G_SHORTS, { label: "Google Ads video specs", url: "https://support.google.com/google-ads/answer/17091270" }],
    note: "Google does not state a minimum resolution, and the minimum length depends on the campaign type.",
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
    acceptedAspect: { ratios: [R(16, 9), R(9, 16), R(1, 1), R(4, 3), R(2, 3)] },
    minResolution: { landscape: [640, 480], portrait: [480, 640], square: [480, 480] },
    // Skippable: "Any length. No minimum or maximum." Non-skippable runs up to 30 seconds (and a 30-second one must be horizontal),
    // but Signal is not told which is bought, so no length is enforced.
    duration: null,
    sources: [G_IN_STREAM, G_NON_SKIP],
    note: "Skippable in-stream has no length limit; non-skippable runs up to 30 seconds. Signal is not told which is bought, so length is not checked.",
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

  // ---- Placements added in 2.3.0, read 2026-12-13. Sources and the reading notes are in docs/signal-placements.md. ----
  // Meta's Ads Guide gives "technical requirements" (enforced here) and "design recommendations" (strategic guidance only). Its help
  // centre table lists the ratios each placement accepts. Where Meta's own pages disagree, nothing is enforced and the note says so.
  "Facebook Feed": {
    verified: true,
    formats: ["video", "static"],
    // The help centre's table: 1.91:1, 16:9, 1:1 and 4:5 (9:16 and 2:3 are not listed for Facebook Feed).
    acceptedAspect: { ratios: [R(191, 100), R(16, 9), R(1, 1), R(4, 5)] },
    minResolution: { any: [120, 120] },
    // The image page gives a minimum width of 600px; its height wording ("4:5 ratio - 750 pixels") is ambiguous, so no height is enforced.
    minWidth: { static: 600 },
    duration: { minSeconds: 1, maxSeconds: 241 * 60 },
    sources: [META_FB_FEED_VIDEO, META_FB_FEED_IMAGE, META_RATIOS],
    note: "Meta lists no minimum image height that can be read unambiguously.",
  },
  "Instagram Feed": {
    verified: true,
    formats: ["video", "static"],
    // Video: all six ratios in the help centre's table (9:16 to 1.91:1). Images: 4:5 to 1.91:1 (the image page's limits).
    acceptedAspect: { between: [9 / 16, 1.91], label: "between 9:16 and 1.91:1" },
    acceptedAspectStatic: { between: [4 / 5, 1.91], label: "between 4:5 and 1.91:1" },
    minResolution: null,
    minWidth: { video: 250, static: 500 },
    duration: { minSeconds: 1, maxSeconds: 60 * 60 },
    sources: [META_IG_FEED_VIDEO, META_IG_FEED_IMAGE, META_RATIOS],
  },
  "Facebook Stories": {
    verified: true,
    formats: ["video", "static"],
    // The Ads Guide requires 9:16 (1% tolerance); the help centre's table also lists 1.91:1, 16:9, 1:1 and 4:5 as accepted. Meta's
    // pages disagree, so the accepted ratios are not enforced (9:16 stays the strategic recommendation).
    acceptedAspect: null,
    consensusAspect: [R(9, 16)],
    minResolution: null,
    minWidth: { video: 250, static: 500 },
    duration: { minSeconds: 1, maxSeconds: 3 * 60 },
    sources: [META_FB_STORY_VIDEO, META_FB_STORY_IMAGE, META_RATIOS],
    note: "Meta's Ads Guide requires 9:16 for Stories but its help centre also lists 1.91:1, 16:9, 1:1 and 4:5, so the accepted ratios are not checked.",
  },
  "Instagram Stories": {
    verified: true,
    formats: ["video", "static"],
    acceptedAspect: null,
    consensusAspect: [R(9, 16)],
    minResolution: null,
    minWidth: { video: 250, static: 500 },
    duration: { minSeconds: 1, maxSeconds: 60 * 60 },
    sources: [META_IG_STORY_VIDEO, META_IG_STORY_IMAGE, META_RATIOS],
    note: "Meta's Ads Guide requires 9:16 for Stories but its help centre also lists 1.91:1, 16:9, 1:1 and 4:5, so the accepted ratios are not checked.",
  },
  "Facebook Reels": {
    verified: true,
    formats: ["video", "static"],
    // The help centre's table lists all six ratios (9:16 to 1.91:1) for Reels.
    acceptedAspect: { between: [9 / 16, 1.91], label: "between 9:16 and 1.91:1" },
    // The image page gives 600×600; the video page states no minimum size and "no maximum limit" on length.
    minResolution: null,
    minResolutionStatic: [600, 600],
    duration: null,
    sources: [META_FB_REELS_VIDEO, META_FB_REELS_IMAGE, META_RATIOS],
    note: "Meta's Facebook Reels video page states no minimum size and no length limit.",
  },
  "Instagram Reels": {
    verified: true,
    formats: ["video", "static"],
    acceptedAspect: { between: [9 / 16, 1.91], label: "between 9:16 and 1.91:1" },
    minResolution: null,
    minWidthByLength: { underSeconds: 30, shortMin: 250, longMin: 500 },
    minWidth: { static: 500 },
    duration: { maxSeconds: 15 * 60 },
    sources: [META_IG_REELS_VIDEO, META_IG_REELS_IMAGE, META_RATIOS],
  },

  // ---- 2.5.0: Meta's Feed, Stories and Reels, each covering Facebook and Instagram. Read from the same pages as the per-app entries
  // above (2026-12-13). Where the two apps state different limits, the stricter one is enforced; where Meta's pages conflict, nothing
  // is enforced and the note says so. Nothing here is a value Meta does not state for at least one of the two apps.
  "Facebook & Instagram Feed": {
    verified: true,
    formats: ["video", "static"],
    // Facebook Feed accepts 1.91:1, 16:9, 1:1 and 4:5; Instagram Feed 9:16 to 1.91:1 for video and 4:5 to 1.91:1 for images. The
    // ratios both accept are Facebook's four, for video and images alike.
    acceptedAspect: { ratios: [R(191, 100), R(16, 9), R(1, 1), R(4, 5)] },
    // Facebook Feed: 120×120 at least. Instagram states a minimum width only (250 video, 500 image); Facebook's image width is 600.
    minResolution: { any: [120, 120] },
    minWidth: { video: 250, static: 600 },
    // Facebook allows up to 241 minutes, Instagram up to 60: the shorter applies.
    duration: { minSeconds: 1, maxSeconds: 60 * 60 },
    sources: [META_FB_FEED_VIDEO, META_FB_FEED_IMAGE, META_IG_FEED_VIDEO, META_IG_FEED_IMAGE, META_RATIOS],
    note: "Meta's Feed covers Facebook and Instagram; where their stated limits differ, the stricter applies. Facebook Feed does not list 9:16, so a 9:16 creative is not an accepted Feed ratio.",
  },
  "Facebook & Instagram Stories": {
    verified: true,
    formats: ["video", "static"],
    // As for each app: the Ads Guide requires 9:16 but the help centre also lists 1.91:1, 16:9, 1:1 and 4:5, so ratios are not enforced.
    acceptedAspect: null,
    consensusAspect: [R(9, 16)],
    minResolution: null,
    minWidth: { video: 250, static: 500 },
    // Facebook Stories up to 3 minutes, Instagram up to 60: the shorter applies.
    duration: { minSeconds: 1, maxSeconds: 3 * 60 },
    sources: [META_FB_STORY_VIDEO, META_FB_STORY_IMAGE, META_IG_STORY_VIDEO, META_IG_STORY_IMAGE, META_RATIOS],
    note: "Meta's Ads Guide requires 9:16 for Stories but its help centre also lists 1.91:1, 16:9, 1:1 and 4:5, so the accepted ratios are not checked.",
  },
  "Facebook & Instagram Reels": {
    verified: true,
    formats: ["video", "static"],
    acceptedAspect: { between: [9 / 16, 1.91], label: "between 9:16 and 1.91:1" },
    minResolution: null,
    // Images: Facebook 600×600, Instagram 500 wide; 600×600 covers both. Video: Instagram's width by length (Facebook states none).
    minResolutionStatic: [600, 600],
    minWidthByLength: { underSeconds: 30, shortMin: 250, longMin: 500 },
    // Instagram up to 15 minutes; Facebook states no limit.
    duration: { maxSeconds: 15 * 60 },
    sources: [META_FB_REELS_VIDEO, META_FB_REELS_IMAGE, META_IG_REELS_VIDEO, META_IG_REELS_IMAGE, META_RATIOS],
    note: "The length limit and the video's minimum width come from Instagram Reels; Facebook Reels states neither.",
  },
  // Google: in-stream, in-feed and Shorts video. Google lists 16:9, 9:16 and 1:1 as recommended and 4:3 and 2:3 (SD) as also accepted,
  // with a 720p size per orientation and smaller SD minimums ("we don't recommend SD"). The SD minimums are the floor enforced here.
  "YouTube In-Feed": {
    verified: true,
    formats: ["video"],
    acceptedAspect: { ratios: [R(16, 9), R(1, 1), R(4, 3), R(9, 16), R(2, 3)] },
    minResolution: { landscape: [640, 480], portrait: [480, 640], square: [480, 480] },
    // "Any length."
    duration: null,
    sources: [G_IN_FEED],
    note: "Google states no length limit for in-feed video.",
  },
};

// The values an analysis made before 2.3.0 was assessed against, for the placements whose requirements were re-read for 2.3.0. Kept
// so a stored result is always read under the rules it was made with.
export const LEGACY_SPECS: Partial<Record<Platform, PlatformSpec>> = {
  "YouTube Shorts": {
    verified: true,
    formats: ["video"],
    acceptedAspect: { between: [9 / 16, 16 / 9], label: "between 9:16 and 16:9" },
    minResolution: null,
    duration: { minSeconds: 6, maxSeconds: 60 },
    sources: [
      { label: "Google Ads video specs", url: "https://support.google.com/google-ads/answer/17091270" },
      { label: "Google Ads vertical video guidance", url: "https://support.google.com/google-ads/answer/9128498" },
    ],
    note: "Google does not state a minimum resolution.",
  },
  "YouTube In-Stream": {
    verified: true,
    formats: ["video"],
    acceptedAspect: { ratios: [R(16, 9), R(9, 16), R(1, 1)] },
    minResolution: null,
    duration: null,
    sources: [{ label: "Google Ads video specs", url: "https://support.google.com/google-ads/answer/17091270" }],
    note: "Google states no hard length limit or minimum resolution for in-stream.",
  },
};

// The requirements an analysis is read against: the ones in force for its methodology version.
export function specFor(platform: Platform, version?: string | null): PlatformSpec {
  if (version && !atLeast(version, "2.3.0")) return LEGACY_SPECS[platform] ?? PLATFORM_SPECS[platform];
  return PLATFORM_SPECS[platform];
}
export function specsVerifiedOn(platform: Platform, version?: string | null): string {
  if (version && !atLeast(version, "2.3.0")) return SPECS_2_2_VERIFIED_ON;
  return REREAD_FOR_2_3.has(platform) ? SPECS_VERIFIED_ON : SPECS_2_2_VERIFIED_ON;
}
// Placements whose requirements were read (or re-read) on SPECS_VERIFIED_ON.
const REREAD_FOR_2_3 = new Set<Platform>(["Facebook & Instagram Feed", "Facebook & Instagram Stories", "Facebook & Instagram Reels", "Facebook Feed", "Instagram Feed", "Facebook Stories", "Instagram Stories", "Facebook Reels", "Instagram Reels", "YouTube In-Feed", "YouTube In-Stream", "YouTube Shorts"]);
// Kept local (methodology.ts imports this file) so there is no import cycle.
function atLeast(version: string, min: string): boolean {
  const parse = (v: string) => v.split(".").map((n) => parseInt(n, 10) || 0);
  const a = parse(version);
  const b = parse(min);
  for (let i = 0; i < 3; i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0);
  return true;
}

// Tolerance when matching a measured ratio to a listed one. Meta publishes
// 3% for images; the same is applied to every placement.
export const ASPECT_TOLERANCE = 0.03;
