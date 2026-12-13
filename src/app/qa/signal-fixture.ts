import type { Asset, Criterion, Format, Platform, SignalClient } from "@/app/signal/data";
import type { ReviewStatus } from "@/lib/signal/review";
import type { Allowance } from "@/lib/signal/usage";

// Synthetic workspace data for looking at the Signal screens (Overview, Library, Analyse, Integrations, Welcome) without a session or a
// database. Nothing here is a real customer, creative or score. Development only: the routes that use it return 404 in production.

export const FIXTURE_CLIENTS: SignalClient[] = [
  { id: "c1", name: "Northline Studio", assetCount: 8 },
  { id: "c2", name: "Client B", assetCount: 2 },
];

export const FIXTURE_CAMPAIGNS = ["Spring launch", "Retargeting", "Founder stories"];

// A placeholder frame, so cards and previews have an image without a storage bucket. Vertical (9:16) or landscape (16:9).
function frame(seed: number, vertical: boolean) {
  const [w, h] = vertical ? [360, 640] : [640, 360];
  const hue = (seed * 47) % 360;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue},34%,34%)"/><stop offset="1" stop-color="hsl(${(hue + 40) % 360},30%,15%)"/></linearGradient></defs><rect width="${w}" height="${h}" fill="url(#g)"/><circle cx="${w / 2}" cy="${h * 0.38}" r="${Math.min(w, h) * 0.17}" fill="rgba(255,255,255,0.18)"/><rect x="${w * 0.2}" y="${h * 0.7}" width="${w * 0.6}" height="${h * 0.028}" rx="${h * 0.014}" fill="rgba(255,255,255,0.5)"/><rect x="${w * 0.2}" y="${h * 0.76}" width="${w * 0.42}" height="${h * 0.028}" rx="${h * 0.014}" fill="rgba(255,255,255,0.3)"/></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const crit = (name: string, verdict: Criterion["verdict"], tier: Criterion["tier"] = 2): Criterion => ({ name, verdict, tier, evidence: "Fixture evidence." });

type Spec = {
  id: string;
  name: string;
  format: Format;
  platforms: Platform[];
  score: number;
  failed: number;
  iso: string;
  posted: string;
  client: string;
  campaign: string | null;
  vertical: boolean;
  review: ReviewStatus;
  duration?: string;
  revisionOf?: string;
  weak?: string[];
};

const SPECS: Spec[] = [
  { id: "fx-1", name: "Fixture testimonial 9x16.mp4", format: "video", platforms: ["TikTok", "Meta"], score: 87, failed: 1, iso: "2026-12-06T09:12:00Z", posted: "Dec 6", client: "c1", campaign: "Spring launch", vertical: true, review: "in_progress", duration: "1:00", weak: ["Text legibility & hold time"] },
  { id: "fx-2", name: "Fixture offer cut 02.mp4", format: "video", platforms: ["Meta"], score: 74, failed: 3, iso: "2026-12-04T22:40:00Z", posted: "Dec 4", client: "c1", campaign: "Retargeting", vertical: true, review: "in_progress", duration: "0:30", weak: ["Hook window text on screen", "Text legibility & hold time"] },
  { id: "fx-3", name: "Fixture offer cut 01.mp4", format: "video", platforms: ["Meta"], score: 61, failed: 5, iso: "2026-12-01T08:05:00Z", posted: "Dec 1", client: "c1", campaign: "Retargeting", vertical: true, review: "in_progress", duration: "0:30", weak: ["Hook window text on screen"] },
  { id: "fx-4", name: "Fixture founder story.mp4", format: "video", platforms: ["YouTube Shorts"], score: 92, failed: 0, iso: "2026-11-20T11:30:00Z", posted: "Nov 20", client: "c1", campaign: "Founder stories", vertical: true, review: "analysis_complete", duration: "0:45" },
  { id: "fx-5", name: "Fixture product still.png", format: "static", platforms: ["Meta Feed"], score: 78, failed: 2, iso: "2026-11-12T14:00:00Z", posted: "Nov 12", client: "c1", campaign: "Spring launch", vertical: false, review: "in_progress", weak: ["Text legibility & hold time"] },
  { id: "fx-6", name: "Fixture banner 1x1.png", format: "static", platforms: ["Meta Feed"], score: 48, failed: 6, iso: "2026-10-28T10:10:00Z", posted: "Oct 28", client: "c1", campaign: null, vertical: false, review: "in_progress", weak: ["Hook window text on screen", "Text legibility & hold time"] },
  { id: "fx-7", name: "Fixture explainer.mp4", format: "video", platforms: ["YouTube In-Stream", "YouTube In-Feed"], score: 83, failed: 1, iso: "2026-10-09T09:00:00Z", posted: "Oct 9", client: "c1", campaign: "Founder stories", vertical: false, review: "in_progress", duration: "1:30" },
  { id: "fx-8", name: "Fixture story 9x16.mp4", format: "video", platforms: ["Facebook & Instagram Stories", "Facebook & Instagram Reels"], score: 69, failed: 4, iso: "2026-09-15T16:20:00Z", posted: "Sep 15", client: "c1", campaign: "Spring launch", vertical: true, review: "in_progress", duration: "0:15", weak: ["Product first appearance"] },
  { id: "fx-9", name: "Fixture client B hero.mp4", format: "video", platforms: ["TikTok"], score: 80, failed: 2, iso: "2026-12-02T12:00:00Z", posted: "Dec 2", client: "c2", campaign: null, vertical: true, review: "in_progress", duration: "0:20" },
  { id: "fx-10", name: "Fixture client B still.png", format: "static", platforms: ["Meta Feed"], score: 72, failed: 3, iso: "2026-11-02T12:00:00Z", posted: "Nov 2", client: "c2", campaign: null, vertical: false, review: "in_progress" },
];

function toAsset(spec: Spec, n: number): Asset {
  const weak = new Set(spec.weak ?? []);
  const criteria = [crit("Hook window text on screen", weak.has("Hook window text on screen") ? "fail" : "pass", 1), crit("Text legibility & hold time", weak.has("Text legibility & hold time") ? "fail" : "pass"), crit("Product first appearance", weak.has("Product first appearance") ? "fail" : "pass")];
  return {
    id: spec.id,
    filename: spec.name,
    format: spec.format,
    platforms: spec.platforms,
    score: spec.score,
    failedChecks: spec.failed,
    postedAt: spec.posted,
    createdAtIso: spec.iso,
    clientId: spec.client,
    campaign: spec.campaign,
    duration: spec.duration,
    width: spec.format === "static" ? 1080 : spec.vertical ? 1080 : 1920,
    height: spec.format === "static" ? 1080 : spec.vertical ? 1920 : 1080,
    revisionOf: spec.revisionOf ?? null,
    contentHash: `hash-${spec.id}`,
    criteria,
    assetUrl: frame(n + 2, spec.vertical),
    strategicScore: Math.round(spec.score - 2),
    technicalScore: Math.round(Math.min(100, spec.score + 3)),
    reviewStatus: spec.review,
    archivedAt: null,
    tags: [],
  };
}

// Client A's assets are the first eight; Client B's are the last two. fx-1 revises fx-2, which revises fx-3, so revision lines and history show.
export function fixtureAssets(): Asset[] {
  const assets = SPECS.map(toAsset);
  const byId = new Map(assets.map((a) => [a.id, a]));
  byId.get("fx-1")!.revisionOf = "fx-2";
  byId.get("fx-2")!.revisionOf = "fx-3";
  return assets;
}

export function fixtureWeaknesses() {
  // Most common first, as the real page orders them.
  return [
    { name: "Text legibility & hold time", label: "Hard-to-read text", weak: 4, applicable: 8 },
    { name: "Hook window text on screen", label: "No text in the opening seconds", weak: 3, applicable: 8 },
    { name: "Product first appearance", label: "Product appears late", weak: 1, applicable: 8 },
  ];
}

export const FIXTURE_ALLOWANCE: Allowance = {
  plan: "agency" as Allowance["plan"],
  limit: 1000,
  unlimited: false,
  used: 42,
  remaining: 958,
  resetsOn: "2027-01-01T00:00:00.000Z",
  fraction: 0.042,
  state: "ok",
};
