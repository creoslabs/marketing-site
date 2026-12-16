import { displayName } from "./labels";
import { guideForPlatform, SAFE_ZONE_GUIDES } from "./safe-zone-guides";
// Signal's data shapes. Real data comes from the analysis pipeline — see
// live-data.ts. There are no fixtures here: every screen reads live data and
// has its own empty state for the case where nothing has been analyzed yet.

export type Format = "video" | "static";
// What a creative is stored as. A carousel is several still images analysed as one creative; everywhere a check or rule is
// per-format it is read as a still image (`scoringFormat`), and the carousel-only parts (slides, sequence checks) are separate.
export type AssetFormat = Format | "carousel";
// What a creative is called in a list, a chip or a filter.
export const FORMAT_LABEL: Record<AssetFormat, string> = { video: "Video", static: "Static", carousel: "Carousel" };
export const scoringFormat = (format: AssetFormat): Format => (format === "carousel" ? "static" : format);
export type Verdict = "pass" | "partial" | "fail";
export type Tier = 1 | 2;
// A "platform" here is really a *placement*: the surface an ad runs on, which
// is what decides the UI chrome over the frame, how fast the hook has to
// land, and which aspect ratios are accepted. Facebook and Instagram share
// one standard per placement, so Meta is split by placement (Reels, Stories,
// Feed) rather than by app.
//
// "Meta" is kept as the stored value for Meta Reels — it's what every
// existing analysis in the database already says — and is only *labelled*
// "Meta Reels" in the UI (see PLATFORM_LABEL), so no data needs migrating.
//
// From methodology 2.3.0 a person chooses the placements explicitly (placements.ts), and Meta is assessed per app as well as per
// placement, because Facebook and Instagram publish different pages for each: Facebook Feed, Instagram Feed, Facebook Stories,
// Instagram Stories, Facebook Reels, Instagram Reels. YouTube In-Feed is its own placement. The combined values ("Meta",
// "Meta Stories", "Meta Feed"), "YouTube Demand Gen" (a campaign type, not a placement), Snapchat and Pinterest are kept so every
// earlier analysis still reads exactly as it was assessed; they are no longer offered for new analyses (LEGACY_PLACEMENTS).
//
// From methodology 2.5.0 Meta is offered as three placements again, Feed, Stories and Reels, each covering Facebook and Instagram
// (an ad bought for Meta's Feed runs on both). Each has its own stored value ("Facebook & Instagram Feed" and so on, labelled "Meta
// Feed"), so analyses made under 2.3.0 and 2.4.0 with the six per-app values, and earlier ones with the combined values above, keep
// reading exactly as they were assessed. Where Facebook's and Instagram's stated requirements differ, the stricter applies (specs.ts).
export type Platform =
  | "TikTok"
  | "Meta"
  | "Meta Stories"
  | "Meta Feed"
  | "YouTube Shorts"
  | "YouTube Demand Gen"
  | "YouTube In-Stream"
  | "Snapchat"
  | "Pinterest"
  | "Facebook Feed"
  | "Instagram Feed"
  | "Facebook Stories"
  | "Instagram Stories"
  | "Facebook Reels"
  | "Instagram Reels"
  | "YouTube In-Feed"
  | "Facebook & Instagram Feed"
  | "Facebook & Instagram Stories"
  | "Facebook & Instagram Reels";

export const PLATFORMS: Platform[] = [
  "TikTok", "Meta", "Meta Stories", "Meta Feed", "YouTube Shorts", "YouTube Demand Gen", "YouTube In-Stream", "Snapchat", "Pinterest",
  "Facebook Feed", "Instagram Feed", "Facebook Stories", "Instagram Stories", "Facebook Reels", "Instagram Reels", "YouTube In-Feed",
  "Facebook & Instagram Feed", "Facebook & Instagram Stories", "Facebook & Instagram Reels",
];

export const PLATFORM_LABEL: Record<Platform, string> = {
  TikTok: "TikTok",
  Meta: "Meta Reels",
  "Meta Stories": "Meta Stories",
  "Meta Feed": "Meta Feed",
  "YouTube Shorts": "YouTube Shorts",
  "YouTube Demand Gen": "YouTube Demand Gen",
  "YouTube In-Stream": "YouTube In-Stream",
  Snapchat: "Snapchat",
  Pinterest: "Pinterest",
  "Facebook Feed": "Facebook Feed",
  "Instagram Feed": "Instagram Feed",
  "Facebook Stories": "Facebook Stories",
  "Instagram Stories": "Instagram Stories",
  "Facebook Reels": "Facebook Reels",
  "Instagram Reels": "Instagram Reels",
  "YouTube In-Feed": "YouTube In-Feed",
  "Facebook & Instagram Feed": "Meta Feed",
  "Facebook & Instagram Stories": "Meta Stories",
  "Facebook & Instagram Reels": "Meta Reels",
};

export const PLATFORM_SHORT: Record<Platform, string> = {
  TikTok: "TT",
  Meta: "REELS",
  "Meta Stories": "STORY",
  "Meta Feed": "FEED",
  "YouTube Shorts": "SHORTS",
  "YouTube Demand Gen": "DEMAND GEN",
  "YouTube In-Stream": "IN-STREAM",
  Snapchat: "SNAP",
  Pinterest: "PIN",
  "Facebook Feed": "FB FEED",
  "Instagram Feed": "IG FEED",
  "Facebook Stories": "FB STORY",
  "Instagram Stories": "IG STORY",
  "Facebook Reels": "FB REELS",
  "Instagram Reels": "IG REELS",
  "YouTube In-Feed": "IN-FEED",
  "Facebook & Instagram Feed": "FEED",
  "Facebook & Instagram Stories": "STORY",
  "Facebook & Instagram Reels": "REELS",
};

// How the picker groups placements, for display only.
export const PLATFORM_GROUPS: { name: string; targets: Platform[] }[] = [
  { name: "TikTok", targets: ["TikTok"] },
  { name: "Meta", targets: ["Facebook & Instagram Feed", "Facebook & Instagram Stories", "Facebook & Instagram Reels", "Facebook Feed", "Instagram Feed", "Facebook Stories", "Instagram Stories", "Facebook Reels", "Instagram Reels", "Meta", "Meta Stories", "Meta Feed"] },
  { name: "YouTube", targets: ["YouTube In-Stream", "YouTube In-Feed", "YouTube Shorts", "YouTube Demand Gen"] },
  { name: "Snapchat", targets: ["Snapchat"] },
  { name: "Pinterest", targets: ["Pinterest"] },
];

export function isPlatform(value: unknown): value is Platform {
  return typeof value === "string" && (PLATFORMS as string[]).includes(value);
}

// Safe-zone overlap is the one criterion whose verdict depends on which
// platform an asset targets — kept here (not in lib/signal/criteria.ts,
// which pulls in node-only ffmpeg tooling) so client components can name it
// without bundling server-only code.
export const SAFE_ZONE_CRITERION_NAME: Record<Format, string> = {
  video: "Safe-zone overlap across full runtime",
  static: "Safe-zone overlap",
};

// Margins each placement's own UI chrome (caption, CTA cluster, icon rail,
// progress bar) leaves covered, as a percentage of frame height. These are
// approximations of each platform's published creative guidance, not an
// official spec — platforms revise them, so re-check against the current
// docs before treating a "partial" as gospel. Feed has almost no overlay
// chrome, so it only asks for a small edge margin against tight crops.
export const SAFE_ZONE_THRESHOLDS: Record<Platform, { topPct: number; bottomPct: number }> = {
  TikTok: { topPct: 8, bottomPct: 24 },
  Meta: { topPct: 14, bottomPct: 35 },
  "Meta Stories": { topPct: 14, bottomPct: 20 },
  "Meta Feed": { topPct: 5, bottomPct: 5 },
  "YouTube Shorts": { topPct: 9, bottomPct: 22 },
  "YouTube Demand Gen": { topPct: 8, bottomPct: 20 },
  "YouTube In-Stream": { topPct: 5, bottomPct: 12 },
  Snapchat: { topPct: 8, bottomPct: 16 },
  Pinterest: { topPct: 6, bottomPct: 12 },
  // 2.3.0 placements. Feeds keep the small edge margin; Stories and Reels the margins Meta publishes (see placements.ts for sources).
  "Facebook Feed": { topPct: 5, bottomPct: 5 },
  "Instagram Feed": { topPct: 5, bottomPct: 5 },
  // Meta's Ads Guide (2026-12-13) gives the same margins for Stories as for Reels: roughly 14% top, 35% bottom, and 6% each side
  // (SAFE_ZONE_SIDES, checked from 2.4.0). The legacy "Meta Stories" value above is kept for earlier analyses.
  "Facebook Stories": { topPct: 14, bottomPct: 35 },
  "Instagram Stories": { topPct: 14, bottomPct: 35 },
  "Facebook Reels": { topPct: 14, bottomPct: 35 },
  "Instagram Reels": { topPct: 14, bottomPct: 35 },
  // A feed card: a thumbnail and title, with little chrome over the picture. Signal's guideline, not a Google figure.
  "YouTube In-Feed": { topPct: 5, bottomPct: 5 },
  // 2.5.0: Facebook and Instagram give the same margins for each placement, so the combined placements keep them.
  "Facebook & Instagram Feed": { topPct: 5, bottomPct: 5 },
  "Facebook & Instagram Stories": { topPct: 14, bottomPct: 35 },
  "Facebook & Instagram Reels": { topPct: 14, bottomPct: 35 },
};

// Left and right margins, as a percentage of frame width, for the placements whose platform publishes them. From methodology
// 2.4.0. Only Meta states side margins (roughly 6% each side for Stories and Reels, Ads Guide re-read 2026-12-13); TikTok and
// Google publish no side figure on a page Signal could read, so none is invented for them and their sides are not checked.
export const SAFE_ZONE_SIDES: Partial<Record<Platform, number>> = {
  "Facebook Stories": 6,
  "Instagram Stories": 6,
  "Facebook Reels": 6,
  "Instagram Reels": 6,
  "Facebook & Instagram Stories": 6,
  "Facebook & Instagram Reels": 6,
};

export type Criterion = {
  name: string;
  tier: Tier;
  evidence: string;
  verdict: Verdict;
};

export type VideoFinding = {
  id: string;
  t: number;
  criterion: string;
  tier: Tier;
  failure: boolean;
  body: string;
};

export type StaticFinding = {
  id: string;
  marker: "A" | "B" | "check";
  criterion: string;
  tier: Tier;
  body: string;
  region: { top: number; left: number; width: number; height: number };
  // For a carousel: the slide (1-based) the finding and its region are on.
  slide?: number;
};

// One slide of a carousel as the report reads it: the picture and what was judged and measured about it.
export type CarouselSlideView = {
  position: number;
  filename: string;
  url: string | null;
  width: number | null;
  height: number | null;
  // The three per-slide judgements, each Strong / Opportunity / Weak with evidence; null when it could not be assessed.
  checks: { name: string; verdict: Verdict | null; evidence: string }[];
  topClearancePct: number | null;
  bottomClearancePct: number | null;
};

// Rolled up across every signal_criteria row with verdict 'fail' in the
// user's library. Criteria names come from a small fixed list (see
// VIDEO_JUDGED_CRITERIA/STATIC_JUDGED_CRITERIA in lib/signal/claude.ts),
// not free text, so an exact-match count is a real, honest aggregation —
// no LLM clustering pass needed, unlike Outlier's free-text hook tags.
export type FailureTheme = { name: string; tier: Tier; count: number };

// A run of consecutive most-recent uploads (of that criterion's own
// format) that all failed the same criterion — distinct from a cumulative
// count, which can't tell "failed 5 times scattered across 20 uploads"
// apart from "failed your last 5 in a row."
export type FailureStreak = { name: string; tier: Tier; streak: number };

// What the video is for. Changes how strategic checks are weighted (see
// methodology.ts) and nothing about the technical ones.
export type { Objective } from "./methodology";

export type Asset = {
  id: string;
  // Who uploaded it (the library decides who may delete it from this; the server checks again). Absent where not read.
  uploadedBy?: string | null;
  filename: string;
  format: AssetFormat;
  // How many slides, for a carousel.
  slideCount?: number;
  // platforms[0] is the "primary" platform — its score/criteria are what
  // score/failedChecks below represent. Additional platforms' scores live
  // in PlatformScore rows (see AssetDetail in live-data.ts).
  platforms: Platform[];
  // The readiness score, or null when the analysis does not carry one (lib/signal/completeness.ts, resolveEligibility). The data layer
  // sets it: no screen decides eligibility for itself, and a stored number is never shown for an analysis that cannot be scored.
  score: number | null;
  failedChecks: number;
  postedAt: string;
  // Raw ISO timestamp of when analysis completed — for recency-based
  // insights and activity feeds (postedAt above is a display string only).
  createdAtIso: string;
  // The client (brand) this asset was made for, and the campaign it belongs
  // to — how an agency keeps one client's work from mixing with another's.
  clientId: string | null;
  campaign: string | null;
  duration?: string;
  // Measured by the pipeline; null for assets analysed before they were kept.
  width?: number | null;
  height?: number | null;
  durationSeconds?: number | null;
  objective?: import("./methodology").Objective | null;
  // The scoring methodology this asset's score came from.
  methodologyVersion?: string;
  // The asset this one revises, when it is a revision.
  revisionOf?: string | null;
  // The file's content hash, shared by every analysis of the same file.
  contentHash?: string | null;
  issuePill?: string;
  criteria: Criterion[];
  assetUrl?: string | null;
  // The two parts of the readiness score. Null for analyses made before they were kept: shown as unavailable, never recomputed.
  // What the team has called it. The file name (filename) is never changed.
  displayName?: string | null;
  strategicScore?: number | null;
  technicalScore?: number | null;
  // Whether a person has marked the analysis complete (separate from the AI assessment), and tags.
  reviewStatus?: import("@/lib/signal/review").ReviewStatus;
  archivedAt?: string | null;
  tags?: string[];
  // The creative described with the controlled taxonomy, with a person's corrections applied (see lib/signal/taxonomy.ts).
  classification?: Partial<Record<string, import("@/lib/signal/taxonomy").Resolved>>;
  // Signal has already classified this creative from its kept frames once (lib/signal/classify-run.ts), so it is not offered again.
  classificationChecked?: boolean;
  conceptId?: string | null;
  versionLabel?: string | null;
  // Whether this analysis carries a readiness score (lib/signal/completeness.ts). Absent: read as scored (older fixtures, other readers).
  completeness?: { state: "complete" | "limited" | "incomplete" | "failed"; scored: boolean };
  // For an analysis with no score: whether it can be retried from what Signal kept, or needs the file again (completeness.ts recoveryAction).
  recovery?: "retry" | "reupload" | null;
  // What the creative advertises, as the analysis read it (3.x). Used to name a test brief's product; never shown as a claim.
  offering?: string | null;
};

// A placement beyond the primary one this asset was scored against — its
// own full criteria set, re-judged wherever a criterion depends on platform
// (duration, hook-window timing, cut pace, safe zone — see criteria.ts).
export type PlatformScore = {
  platform: Platform;
  score: number;
  failedChecks: number;
  criteria: Criterion[];
};

// ---------------------------------------------------------------------
// Per-placement rules
// ---------------------------------------------------------------------

// Per-placement pacing rules. These are working approximations of each
// platform's own published creative guidance (TikTok and Meta document hook
// timing and length most precisely; the others are looser), not official
// specs — platforms revise them, so treat them as defaults to tune.
//
// Hook window: how fast something has to land before a viewer swipes.
// TikTok's own guidance puts the deciding window around the first ~3s; Meta's
// Reels/Stories hooks need to land faster (0.5-1.5s per Meta's playbook)
// because they autoplay into a denser feed — 2s is a workable middle without
// being unmeasurably tight against 1-2s frame sampling. Feed autoplays muted
// and is judged on a 3s view, so it gets the longer window.
export const HOOK_WINDOW_SECONDS: Record<Platform, number> = {
  TikTok: 3,
  Meta: 2,
  "Meta Stories": 2,
  "Meta Feed": 3,
  "YouTube Shorts": 3,
  "YouTube Demand Gen": 3,
  // Skippable in-stream ads can be skipped after 5 seconds.
  "YouTube In-Stream": 5,
  Snapchat: 2,
  Pinterest: 3,
  "Facebook Feed": 3,
  "Instagram Feed": 3,
  "Facebook Stories": 2,
  "Instagram Stories": 2,
  "Facebook Reels": 2,
  "Instagram Reels": 2,
  "Facebook & Instagram Feed": 3,
  "Facebook & Instagram Stories": 2,
  "Facebook & Instagram Reels": 2,
  // A feed card is chosen from a thumbnail and plays muted on hover or scroll; judged on the same 3s as other feeds.
  "YouTube In-Feed": 3,
};

// Duration: TikTok performs best short and direct-response-paced (9-15s
// optimal, outer sweet spot around 21-34s); Meta's Reels and Feed reward
// longer, up to 30-60s, while a Story card runs 15s. Snapchat favours very
// short; Pinterest recommends 6-15s.
export const DURATION_THRESHOLDS: Record<Platform, { passSeconds: number; partialSeconds: number }> = {
  TikTok: { passSeconds: 15, partialSeconds: 34 },
  Meta: { passSeconds: 30, partialSeconds: 60 },
  "Meta Stories": { passSeconds: 15, partialSeconds: 60 },
  "Meta Feed": { passSeconds: 30, partialSeconds: 60 },
  "YouTube Shorts": { passSeconds: 30, partialSeconds: 60 },
  // Google recommends 10 to 60 seconds for Demand Gen video.
  "YouTube Demand Gen": { passSeconds: 60, partialSeconds: 120 },
  "YouTube In-Stream": { passSeconds: 15, partialSeconds: 60 },
  Snapchat: { passSeconds: 10, partialSeconds: 30 },
  Pinterest: { passSeconds: 15, partialSeconds: 30 },
  "Facebook Feed": { passSeconds: 30, partialSeconds: 60 },
  "Instagram Feed": { passSeconds: 30, partialSeconds: 60 },
  "Facebook Stories": { passSeconds: 15, partialSeconds: 60 },
  "Instagram Stories": { passSeconds: 15, partialSeconds: 60 },
  "Facebook Reels": { passSeconds: 30, partialSeconds: 60 },
  "Instagram Reels": { passSeconds: 30, partialSeconds: 60 },
  "Facebook & Instagram Feed": { passSeconds: 30, partialSeconds: 60 },
  "Facebook & Instagram Stories": { passSeconds: 15, partialSeconds: 60 },
  "Facebook & Instagram Reels": { passSeconds: 30, partialSeconds: 60 },
  // Google's best practice for awareness in-feed is about 15 to 20 seconds; longer consideration cuts are an opportunity, never weak.
  "YouTube In-Feed": { passSeconds: 20, partialSeconds: 60 },
};

// The same product story is often cut roughly 2x faster on TikTok than the
// equivalent Reels edit — TikTok's pacing expectation is tighter, and Feed
// and Pinterest sit at the slower, scroll-and-linger end.
export const CUT_PACE_THRESHOLDS: Record<Platform, { fastSeconds: number; moderateSeconds: number }> = {
  TikTok: { fastSeconds: 2, moderateSeconds: 4 },
  Meta: { fastSeconds: 3, moderateSeconds: 6 },
  "Meta Stories": { fastSeconds: 3, moderateSeconds: 6 },
  "Meta Feed": { fastSeconds: 4, moderateSeconds: 8 },
  "YouTube Shorts": { fastSeconds: 3, moderateSeconds: 6 },
  "YouTube Demand Gen": { fastSeconds: 3, moderateSeconds: 6 },
  "YouTube In-Stream": { fastSeconds: 4, moderateSeconds: 8 },
  Snapchat: { fastSeconds: 2, moderateSeconds: 4 },
  Pinterest: { fastSeconds: 4, moderateSeconds: 8 },
  "Facebook Feed": { fastSeconds: 4, moderateSeconds: 8 },
  "Instagram Feed": { fastSeconds: 4, moderateSeconds: 8 },
  "Facebook Stories": { fastSeconds: 3, moderateSeconds: 6 },
  "Instagram Stories": { fastSeconds: 3, moderateSeconds: 6 },
  "Facebook Reels": { fastSeconds: 3, moderateSeconds: 6 },
  "Instagram Reels": { fastSeconds: 3, moderateSeconds: 6 },
  "Facebook & Instagram Feed": { fastSeconds: 4, moderateSeconds: 8 },
  "Facebook & Instagram Stories": { fastSeconds: 3, moderateSeconds: 6 },
  "Facebook & Instagram Reels": { fastSeconds: 3, moderateSeconds: 6 },
  "YouTube In-Feed": { fastSeconds: 4, moderateSeconds: 8 },
};

// Aspect ratios each placement accepts, per format. The first entry is the
// preferred one, named in the evidence. TikTok and Meta Reels keep the ratios
// Signal has always checked (9:16 video, 4:5 static).
const R_9_16 = { ratio: 9 / 16, label: "9:16" };
const R_4_5 = { ratio: 4 / 5, label: "4:5" };
const R_1_1 = { ratio: 1, label: "1:1" };
const R_16_9 = { ratio: 16 / 9, label: "16:9" };
const R_2_3 = { ratio: 2 / 3, label: "2:3" };
export const ASPECT_TARGETS: Record<Platform, Record<Format, { ratio: number; label: string }[]>> = {
  TikTok: { video: [R_9_16], static: [R_4_5] },
  Meta: { video: [R_9_16], static: [R_4_5] },
  "Meta Stories": { video: [R_9_16], static: [R_9_16] },
  "Meta Feed": { video: [R_4_5, R_1_1], static: [R_4_5, R_1_1] },
  "YouTube Shorts": { video: [R_9_16], static: [R_9_16] },
  // Demand Gen runs in vertical, square and horizontal; vertical is preferred
  // for mobile-first placements.
  "YouTube Demand Gen": { video: [R_9_16, R_4_5, R_1_1, R_16_9], static: [R_9_16, R_4_5, R_1_1, R_16_9] },
  "YouTube In-Stream": { video: [R_16_9, R_1_1, R_9_16], static: [R_16_9] },
  Snapchat: { video: [R_9_16], static: [R_9_16] },
  Pinterest: { video: [R_2_3, R_4_5, R_1_1, R_9_16], static: [R_2_3, R_4_5, R_1_1] },
  // 2.3.0 placements: the ratios each platform calls recommended (placements.ts cites the pages). An empty list means the
  // placement does not run that media type, so there is no shape to recommend.
  "Facebook Feed": { video: [R_4_5, R_1_1], static: [R_4_5, R_1_1] },
  // Meta's Ads Guide recommends 9:16 for Instagram Feed video and 4:5 for images; 1:1 and 4:5 are supported for both.
  "Instagram Feed": { video: [R_9_16, R_4_5, R_1_1], static: [R_4_5, R_1_1] },
  "Facebook Stories": { video: [R_9_16], static: [R_9_16] },
  "Instagram Stories": { video: [R_9_16], static: [R_9_16] },
  "Facebook Reels": { video: [R_9_16], static: [R_9_16] },
  "Instagram Reels": { video: [R_9_16], static: [R_9_16] },
  // 2.5.0: Meta's Feed covers both apps. 4:5 and 1:1 are recommended or accepted on both; Instagram's recommended 9:16 video is not a
  // ratio Facebook Feed accepts, so it is not recommended for the combined Feed.
  "Facebook & Instagram Feed": { video: [R_4_5, R_1_1], static: [R_4_5, R_1_1] },
  "Facebook & Instagram Stories": { video: [R_9_16], static: [R_9_16] },
  "Facebook & Instagram Reels": { video: [R_9_16], static: [R_9_16] },
  "YouTube In-Feed": { video: [R_16_9, R_1_1], static: [] },
};

// ---------------------------------------------------------------------
// Beats, momentum and the fix plan
// ---------------------------------------------------------------------

export const BEAT_NAMES = ["Hook", "Problem", "Demonstration", "Proof", "Offer", "Call to action"] as const;

// One stretch of a video ad doing one job, scored on how well it does it.
// Times are seconds from the start; beats run back to back across the whole
// runtime (the pipeline normalises whatever the model returns to that).
export type Beat = {
  name: string;
  start: number;
  end: number;
  score: number;
  summary: string;
};

// Signal's read of how well each sampled moment holds a viewer who has
// watched up to that point. A judgement from the frames, NOT measured
// retention — the UI says so wherever it's drawn.
export type MomentumPoint = { t: number; momentum: number };

export type FixChange = { target: string; instruction: string };

// Concrete edits plus ready-to-test copy, produced alongside the top fix.
// For statics, hookLines are headline options and changes target layout
// elements rather than beats.
export type FixPlan = {
  changes: FixChange[];
  hookLines: string[];
  ctaLines: string[];
  // Different concepts worth testing (a UGC cut, a founder-led version). Hypotheses to try, never deficiencies in this creative,
  // and never counted against its readiness. Absent on analyses made before methodology 2.2.0.
  testIdeas?: string[];
};

const VERDICT_WEIGHT: Record<Verdict, number> = { pass: 1, partial: 0.5, fail: 0 };

// The same weighted score the pipeline computes (pass = 1, partial = ½),
// kept here so the report can re-run it on a hypothetical set of criteria.
export function scoreOfCriteria(criteria: Pick<Criterion, "verdict">[]): number {
  if (criteria.length === 0) return 0;
  const total = criteria.reduce((sum, c) => sum + VERDICT_WEIGHT[c.verdict], 0);
  return Math.round((total / criteria.length) * 100);
}

// What the score would be if the named criteria were fixed. Only counts
// criteria that exist and aren't already passing — so the result is honest
// about how much one fix is really worth — and returns null when the fix
// names nothing that would change the score.
export function projectScore(
  criteria: Criterion[],
  fixed: string[]
): { projected: number; flipped: string[] } | null {
  const wanted = new Set(fixed.map((n) => n.trim().toLowerCase()));
  const flipped: string[] = [];
  const next = criteria.map((c) => {
    if (c.verdict !== "pass" && wanted.has(c.name.trim().toLowerCase())) {
      flipped.push(c.name);
      return { ...c, verdict: "pass" as Verdict };
    }
    return c;
  });
  if (flipped.length === 0) return null;
  return { projected: scoreOfCriteria(next), flipped };
}

// ---------------------------------------------------------------------
// Placement readiness
// ---------------------------------------------------------------------

// The criteria whose verdict depends on which placement an ad runs on — every
// other criterion is judged once and is identical everywhere, so it can't be
// a reason one placement needs a different edit from another.
const PLACEMENT_CRITERIA = new Set([
  "Aspect ratio",
  "Aspect ratio fit",
  "Duration",
  "Cut frequency vs platform pacing",
  "Hook window audio onset",
  "Hook window motion detected",
  "Hook window face detected",
  "Hook window text on screen",
  "Message clarity in hook window",
  "Safe-zone overlap across full runtime",
  "Safe-zone overlap",
]);

// True for criteria whose result depends on which placement the ad runs on.
export function isPlacementCriterion(name: string): boolean {
  return PLACEMENT_CRITERIA.has(name);
}

export type PlacementIssue = {
  criterion: string;
  verdict: "partial" | "fail";
  // What to change, specific to this placement.
  action: string;
};

export type PlacementReadiness = {
  platform: Platform;
  score: number;
  issues: PlacementIssue[];
};

function actionFor(criterion: string, verdict: "partial" | "fail", platform: Platform, format: Format, durationSeconds?: number): string {
  const label = PLATFORM_LABEL[platform];
  // A hook element that lands inside the window but late is a "partial": the
  // ask is to bring it forward, to the first half of the window. A "fail"
  // means it misses the window or never appears.
  const window = HOOK_WINDOW_SECONDS[platform];
  const hookWhen = verdict === "partial" ? `earlier — aim for the first ${window / 2}s` : `inside the first ${window}s`;
  switch (criterion) {
    case "Aspect ratio":
    case "Aspect ratio fit": {
      const accepted = ASPECT_TARGETS[platform][format];
      const wanted = accepted.length === 1 ? accepted[0].label : `${accepted[0].label} (or ${accepted.slice(1).map((t) => t.label).join(", ")})`;
      return `Re-export at ${wanted} for ${label}.`;
    }
    case "Duration": {
      const { passSeconds } = DURATION_THRESHOLDS[platform];
      const now = durationSeconds ? ` (it runs ${Math.round(durationSeconds)}s)` : "";
      return `Cut a version of ${passSeconds}s or less for ${label}${now}.`;
    }
    case "Cut frequency vs platform pacing": {
      const { fastSeconds } = CUT_PACE_THRESHOLDS[platform];
      return `Tighten the edit: ${label} favours a cut every ${fastSeconds}s or faster.`;
    }
    case "Hook window audio onset":
      return `Start the audio ${hookWhen} on ${label}.`;
    case "Hook window motion detected":
      return `Get visible motion on screen ${hookWhen} on ${label}.`;
    case "Hook window face detected":
      return `Bring a face in ${hookWhen} on ${label}.`;
    case "Hook window text on screen":
      return `Put text on screen ${hookWhen} on ${label}.`;
    case "Message clarity in hook window":
      return `Make the core message clear ${hookWhen} on ${label}.`;
    default: {
      // Meta's Reels and Stories and TikTok: their safe-zone layouts (safe-zone-guides.ts), as the report draws them.
      const layout = guideForPlatform(platform);
      if (layout) return `Keep text, logo and product inside the ${label} safe zone: ${SAFE_ZONE_GUIDES[layout].short}.`;
      const { topPct, bottomPct } = SAFE_ZONE_THRESHOLDS[platform];
      const side = SAFE_ZONE_SIDES[platform];
      const sides = side ? `, ${bottomPct}% from the bottom and ${side}% from each side` : ` and ${bottomPct}% from the bottom`;
      return `Keep text, logo and product at least ${topPct}% from the top${sides} — the interface covers the rest on ${label}.`;
    }
  }
}

// For each placement an asset was scored on: what, specifically, would have
// to change for it to run there. Built only from the placement-dependent
// criteria, so what it reports is a real difference between placements, not
// the shared issues that follow the ad everywhere. Placements with an empty
// criteria list are stale (scored before the current criteria set) and are
// skipped rather than reported as ready.
export function placementReadiness(
  results: { platform: Platform; score: number; criteria: Criterion[] }[],
  format: Format,
  durationSeconds?: number,
  // The authoritative per-placement assessment. A criterion it sets aside (not applicable) or could not verify is
  // never listed as a change: the raw verdict says "fail" for a check that does not apply, and a placement must
  // not ask for what the assessment has already ruled out.
  states?: { platform: Platform; strategic: { name: string; status: string }[]; technical: { name: string; status: string }[] }[],
  // A file with no sound is not asked to start its audio in the opening. Older stored results still record that as a weakness (and the stored
  // score keeps it); it is shown as something to test, not as a required change.
  options?: { silentFile?: boolean }
): PlacementReadiness[] {
  const setAside = (platform: Platform): Set<string> => {
    const s = states?.find((x) => x.platform === platform);
    return new Set(s ? [...s.strategic, ...s.technical].filter((r) => r.status === "na" || r.status === "unverified").map((r) => r.name) : []);
  };
  return results
    .filter((r) => r.criteria.length > 0)
    .map((r) => ({
      platform: r.platform,
      score: r.score,
      issues: r.criteria
        .filter((c) => PLACEMENT_CRITERIA.has(c.name) && c.verdict !== "pass" && !setAside(r.platform).has(c.name) && !(options?.silentFile && c.name === "Hook window audio onset"))
        .map((c) => ({
          criterion: c.name === "Safe-zone overlap across full runtime" ? "Safe zone" : c.name === "Safe-zone overlap" ? "Safe zone" : displayName(c.name),
          verdict: c.verdict as "partial" | "fail",
          action: actionFor(c.name, c.verdict as "partial" | "fail", r.platform, format, durationSeconds),
        }))
        // Fails before partials, so the thing that blocks a placement leads.
        .sort((a, b) => (a.verdict === b.verdict ? 0 : a.verdict === "fail" ? -1 : 1)),
    }));
}

// ---------------------------------------------------------------------
// Clients and campaigns
// ---------------------------------------------------------------------

// A client (brand) inside a workspace. Every asset can belong to one, and the
// library, benchmarks and percentiles are all measured within a client — a
// score only means something against that client's own work.
export type SignalClient = { id: string; name: string; assetCount: number };

export const MAX_CLIENT_NAME = 60;
export const MAX_CAMPAIGN_NAME = 80;

// Collapses whitespace and trims; empty becomes null. Used for client and
// campaign names typed into forms.
export function cleanName(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value.replace(/\s+/g, " ").trim().slice(0, max);
  return cleaned.length > 0 ? cleaned : null;
}

// The ?client= filter on the Library and Benchmarks pages: absent = every
// client, "none" = assets with no client, anything else = that client's id.
// `clientId` follows the convention the queries use: undefined = every client,
// null = no client, a string = that client.
export type ClientFilter = { key: string; clientId: string | null | undefined };

export function parseClientFilter(param: string | string[] | undefined): ClientFilter {
  const value = Array.isArray(param) ? param[0] : param;
  if (!value) return { key: "all", clientId: undefined };
  if (value === "none") return { key: "none", clientId: null };
  return { key: value, clientId: value };
}

export function filterByClient<T extends { clientId: string | null }>(items: T[], clientId: string | null | undefined): T[] {
  if (clientId === undefined) return items;
  return items.filter((item) => item.clientId === clientId);
}
