import { PLATFORM_LABEL, type Asset, type Platform } from "./data";

// Platform and placement as two separate facts. `Platform` in the data is really a placement ("Meta" is Meta Reels, "YouTube Shorts" is
// YouTube's Shorts placement), so a library row says the platform (Meta, TikTok, YouTube) and, beside it, where it runs (Reels, Stories,
// In-feed...). Only placements the product actually scores are named; Snapchat and Pinterest have a single placement here, so they show none.
const GROUP: Record<Platform, string> = {
  Meta: "Meta",
  "Meta Stories": "Meta",
  "Meta Feed": "Meta",
  TikTok: "TikTok",
  "YouTube Shorts": "YouTube",
  "YouTube Demand Gen": "YouTube",
  "YouTube In-Stream": "YouTube",
  Snapchat: "Snapchat",
  Pinterest: "Pinterest",
  "Facebook Feed": "Meta",
  "Instagram Feed": "Meta",
  "Facebook Stories": "Meta",
  "Instagram Stories": "Meta",
  "Facebook Reels": "Meta",
  "Instagram Reels": "Meta",
  "YouTube In-Feed": "YouTube",
};

const PLACEMENT: Partial<Record<Platform, string>> = {
  Meta: "Reels",
  "Meta Stories": "Stories",
  "Meta Feed": "Feed",
  TikTok: "In-feed",
  "YouTube Shorts": "Shorts",
  "YouTube Demand Gen": "Demand Gen",
  "YouTube In-Stream": "In-stream",
  "Facebook Feed": "Facebook Feed",
  "Instagram Feed": "Instagram Feed",
  "Facebook Stories": "Facebook Stories",
  "Instagram Stories": "Instagram Stories",
  "Facebook Reels": "Facebook Reels",
  "Instagram Reels": "Instagram Reels",
  "YouTube In-Feed": "In-feed",
};

export const platformGroup = (p: Platform): string => GROUP[p] ?? PLATFORM_LABEL[p];
export const placementOf = (p: Platform): string | null => PLACEMENT[p] ?? null;

// What a creative runs on, as a library card and row say it. The logo tile is the first placement's platform. The platform names every
// platform assessed ("Meta", or "Meta, TikTok" for a creative scored on both). The placement is the placement's name when there is one,
// or how many placements it was scored for ("3 placements"); the report lists them by name. `names` is that list, for a tooltip.
export function platformFacts(a: Asset): { platform: Platform | null; group: string; placement: string | null; names: string[] } {
  const first = a.platforms[0] ?? null;
  if (!first) return { platform: null, group: "", placement: null, names: [] };
  const groups = [...new Set(a.platforms.map(platformGroup))];
  const names = a.platforms.map((p) => PLATFORM_LABEL[p]);
  const placement = a.platforms.length > 1 ? `${a.platforms.length} placements` : placementOf(first);
  return { platform: first, group: groups.join(", "), placement, names };
}
