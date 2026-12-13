import type { Beat, Collection, Creator, CreatorPatterns, Job, Platform, Post, RepurposeDetail, RepurposeSummary, TranscriptLine } from "@/app/outlier/data";
import type { HookStylePattern } from "@/app/outlier/live-data";

// Synthetic Outlier data for the dev-only fixtures under /qa/outlier: made-up creators, posts and jobs, so every rebuilt screen can be
// seen without Supabase. Nothing here is shown in production (every fixture route returns 404 there).

// A placeholder thumbnail: vertical (9:16) for shorts and reels, landscape (16:9) for long-form YouTube.
function thumb(seed: number, vertical: boolean) {
  const [w, h] = vertical ? [360, 640] : [640, 360];
  const hue = (seed * 53) % 360;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue},30%,38%)"/><stop offset="1" stop-color="hsl(${(hue + 50) % 360},28%,16%)"/></linearGradient></defs><rect width="${w}" height="${h}" fill="url(#g)"/><circle cx="${w * 0.5}" cy="${h * 0.4}" r="${Math.min(w, h) * 0.16}" fill="rgba(255,255,255,0.2)"/><rect x="${w * 0.18}" y="${h * 0.72}" width="${w * 0.64}" height="${h * 0.03}" rx="${h * 0.015}" fill="rgba(255,255,255,0.55)"/></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 13, 9, 0, 0);
const iso = (daysAgo: number) => new Date(NOW - daysAgo * DAY).toISOString();
const short = (daysAgo: number) => new Date(NOW - daysAgo * DAY).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

export const FIXTURE_CREATORS: Creator[] = [
  {
    id: "cr1",
    displayName: "Maya Okafor",
    initials: "MO",
    avatarUrl: null,
    handles: [
      { id: "h1", platform: "TT", handle: "mayacooks", postCount: 64, thin: false },
      { id: "h2", platform: "IG", handle: "maya.okafor", postCount: 41, thin: false },
    ],
    median: 48200,
    bestScore: 6.4,
    hitsAbove2x: 7,
    cadence: "5 / week",
    medianTrend: 18,
    spark: [22, 30, 26, 41, 38, 52, 47, 61],
    platformStats: [
      { platform: "TT", median: 52400, bestScore: 6.4, postCount: 64 },
      { platform: "IG", median: 31800, bestScore: 3.1, postCount: 41 },
    ],
    notes: "Strong on cold opens. Test her 'wrong way first' format on our next recipe batch.",
  },
  {
    id: "cr2",
    displayName: "Theo Lindqvist",
    initials: "TL",
    avatarUrl: null,
    handles: [{ id: "h3", platform: "YT", handle: "theobuilds", postCount: 38, thin: false }],
    median: 121000,
    bestScore: 4.2,
    hitsAbove2x: 4,
    cadence: "2 / week",
    medianTrend: -6,
    spark: [61, 58, 64, 55, 52, 57, 50, 49],
    platformStats: [{ platform: "YT", median: 121000, bestScore: 4.2, postCount: 38 }],
    notes: null,
  },
  {
    id: "cr3",
    displayName: "Priya Raman",
    initials: "PR",
    avatarUrl: null,
    handles: [{ id: "h4", platform: "TT", handle: "priyaexplains", postCount: 52, thin: false }],
    median: 26700,
    bestScore: 3.6,
    hitsAbove2x: 5,
    cadence: "Daily",
    medianTrend: 9,
    spark: [18, 21, 20, 24, 23, 27, 26, 29],
    platformStats: [{ platform: "TT", median: 26700, bestScore: 3.6, postCount: 52 }],
    notes: null,
  },
  {
    id: "cr4",
    displayName: "Jonah Weiss",
    initials: "JW",
    avatarUrl: null,
    handles: [{ id: "h5", platform: "IG", handle: "jonahweiss", postCount: 9, thin: true }],
    median: 8400,
    bestScore: 2.3,
    hitsAbove2x: 1,
    cadence: "1 / week",
    medianTrend: null,
    spark: [4, 6, 5, 7],
    platformStats: [{ platform: "IG", median: 8400, bestScore: 2.3, postCount: 9 }],
    notes: null,
  },
];

type PostSpec = [id: string, creatorId: string, platform: Platform, caption: string, score: number, daysAgo: number, hooks: string[], analysed: boolean];

const SPECS: PostSpec[] = [
  ["p1", "cr1", "TT", "I made carbonara the wrong way first so you don't have to", 6.4, 3, ["Wrong way first", "Cold open"], true],
  ["p2", "cr2", "YT", "I built a desk from one sheet of plywood (no table saw)", 4.2, 6, ["Constraint challenge", "Cold open"], true],
  ["p3", "cr3", "TT", "Why your sourdough is flat, in 30 seconds", 3.6, 2, ["Problem callout", "Cold open"], true],
  ["p4", "cr1", "IG", "Three pantry sauces that fix any weeknight bowl", 3.1, 9, ["List promise"], true],
  ["p5", "cr3", "TT", "The one ratio every baker should memorise", 2.8, 5, ["Problem callout"], true],
  ["p6", "cr1", "TT", "Ranking supermarket olive oils, blind", 2.6, 1, ["Ranking", "Wrong way first"], true],
  ["p7", "cr4", "IG", "Thrifted a 1970s lamp and rewired it in an evening", 2.3, 12, ["Before and after"], false],
  ["p8", "cr2", "YT", "Five tools I regret buying for my workshop", 2.1, 15, ["List promise", "Constraint challenge"], true],
  ["p9", "cr1", "TT", "Ten-minute dumplings with store-bought wrappers", 1.7, 4, ["Problem callout"], true],
  ["p10", "cr3", "TT", "Starter feeding schedule, explained with a whiteboard", 1.4, 7, ["Problem callout"], true],
  ["p11", "cr2", "YT", "Shop tour, two years in", 0.9, 21, [], false],
  ["p12", "cr4", "IG", "Sanding an oak chair back to bare wood", 0.8, 18, [], false],
];

function makePost([id, creatorId, platform, caption, score, daysAgo, hooks, analysed]: PostSpec, n: number): Post {
  const creator = FIXTURE_CREATORS.find((c) => c.id === creatorId)!;
  const median = creator.platformStats.find((s) => s.platform === platform)?.median ?? creator.median;
  const views = Math.round(median * score);
  return {
    id,
    creatorId,
    platform,
    caption: `${caption}\n#food #recipe`,
    description: caption,
    thumbnailUrl: thumb(n + 3, platform !== "YT"),
    views,
    median,
    score,
    postedAt: short(daysAgo),
    postedAtIso: iso(daysAgo),
    createdAtIso: iso(daysAgo < 2 ? 0.3 : daysAgo - 1),
    duration: platform === "YT" ? "11:42" : "0:38",
    likes: Math.round(views * 0.061),
    comments: Math.round(views * 0.004),
    shares: Math.round(views * 0.012),
    saves: Math.round(views * 0.018),
    engagement: 9.5 - n * 0.4,
    followers: 412000,
    thin: creator.handles.some((h) => h.thin),
    favourite: ["p1", "p3", "p4", "p8"].includes(id),
    analysisStatus: analysed ? "done" : "none",
    hookTags: hooks,
  };
}

export const FIXTURE_POSTS: Post[] = SPECS.map(makePost);

// The same rule as getHookStylePatterns(): analysed posts from handles with enough history, tags shared by at least two creators.
export const FIXTURE_PATTERNS: HookStylePattern[] = (() => {
  const byTag = new Map<string, { scores: number[]; creators: Set<string> }>();
  for (const p of FIXTURE_POSTS) {
    if (p.analysisStatus !== "done" || p.thin) continue;
    for (const tag of p.hookTags) {
      const e = byTag.get(tag) ?? { scores: [], creators: new Set<string>() };
      e.scores.push(p.score);
      e.creators.add(p.creatorId);
      byTag.set(tag, e);
    }
  }
  return [...byTag.entries()]
    .filter(([, e]) => e.creators.size >= 2)
    .map(([tag, e]) => ({ tag, avgScore: e.scores.reduce((a, b) => a + b, 0) / e.scores.length, postCount: e.scores.length, creatorCount: e.creators.size }))
    .sort((a, b) => b.avgScore - a.avgScore);
})();

export const FIXTURE_COLLECTIONS: Collection[] = [
  { id: "col1", name: "Hooks to steal", postIds: ["p1", "p3"] },
  { id: "col2", name: "Q1 ideas", postIds: ["p8"] },
];

export const FIXTURE_JOBS: Job[] = [
  { id: "j1", handleId: "h4", creatorId: "cr3", handle: "priyaexplains", platform: "TT", scope: "Last 30 posts", stage: "Transcribe", pct: 60, eta: "2 min", state: "running", atIso: iso(0.01) },
  { id: "j2", handleId: "h3", creatorId: "cr2", handle: "theobuilds", platform: "YT", scope: "New posts", stage: "Pull metadata", pct: 0, eta: "", state: "queued", waitReason: "Waiting for the current pull", atIso: iso(0.01) },
  { id: "j3", handleId: "h5", creatorId: "cr4", handle: "jonahweiss", platform: "IG", scope: "Last 30 posts", stage: "Pull metadata", pct: 0, eta: "", state: "failed", error: "Actor run failed: the profile is private or does not exist.", atIso: iso(0.2) },
];

export const FIXTURE_FINISHED = [
  { creatorId: "cr1", handle: "mayacooks", newPostsCount: 3, label: "3 new posts scored", relativeTime: "2h ago", finishedAtIso: iso(0.08) },
  { creatorId: "cr2", handle: "theobuilds", newPostsCount: 1, label: "1 new post scored", relativeTime: "5h ago", finishedAtIso: iso(0.2) },
];

export const FIXTURE_REPURPOSES: RepurposeSummary[] = [
  { id: "r1", postId: "p1", creatorId: "cr1", title: "I priced our onboarding the wrong way first", sourceScore: 6.4, createdAtIso: iso(1), isPublic: false },
  { id: "r2", postId: "p3", creatorId: "cr3", title: "Why your first campaign flopped, in 30 seconds", sourceScore: 3.6, createdAtIso: iso(4), isPublic: true },
];

const BEATS: Beat[] = [
  { name: "Cold open", timecode: "0:00 – 0:03", analysis: "Starts mid-mistake: cream poured into the pan before a word is said, so the viewer stays to see why it is wrong." },
  { name: "Stakes", timecode: "0:03 – 0:09", analysis: "Names the cost of the mistake (scrambled eggs, wasted guanciale) in one line." },
  { name: "Correct method", timecode: "0:09 – 0:28", analysis: "Three quick steps, each with an on-screen word, at a cut every two seconds." },
  { name: "Payoff", timecode: "0:28 – 0:35", analysis: "The glossy finished plate, held for a full second longer than the other shots." },
  { name: "Call to action", timecode: "0:35 – 0:38", analysis: "Asks viewers which classic she should 'ruin' next, which drives comments." },
];

const TRANSCRIPT: TranscriptLine[] = [
  { t: "0:00", text: "Do not do what I'm about to do.", isHook: true },
  { t: "0:03", text: "Cream in carbonara is how you end up with sweet scrambled eggs.", isHook: false },
  { t: "0:09", text: "Render the guanciale low and slow, then take the pan off the heat.", isHook: false },
  { t: "0:17", text: "Yolks and pecorino go in a bowl, loosened with pasta water.", isHook: false },
  { t: "0:24", text: "Toss it all together away from the flame until it turns glossy.", isHook: false },
  { t: "0:35", text: "Which classic should I ruin next?", isHook: false },
];

export function fixturePostDetail(id = "p1") {
  const post = FIXTURE_POSTS.find((p) => p.id === id) ?? FIXTURE_POSTS[0];
  const creator = FIXTURE_CREATORS.find((c) => c.id === post.creatorId)!;
  const ranked = FIXTURE_POSTS.filter((p) => p.creatorId === creator.id).sort((a, b) => b.score - a.score);
  return {
    post,
    creator,
    rank: ranked.findIndex((p) => p.id === post.id) + 1,
    outOf: creator.handles.reduce((n, h) => n + h.postCount, 0),
    row: {
      url: "https://example.com/post",
      video_url: "https://example.com/video.mp4",
      thumbnail_url: post.thumbnailUrl,
      platform: post.platform,
      analysis_status: post.analysisStatus,
      analysis_error: null,
      transcript: post.analysisStatus === "done" ? TRANSCRIPT : [],
      beats: post.analysisStatus === "done" ? BEATS : [],
      hook_tags: post.hookTags,
      saves: post.saves,
      followers: post.followers,
    },
  };
}

export function fixtureCreatorDetail(id = "cr1") {
  const creator = FIXTURE_CREATORS.find((c) => c.id === id) ?? FIXTURE_CREATORS[0];
  // A fuller history than the shared post list, so the views chart has 24 bars.
  const own = FIXTURE_POSTS.filter((p) => p.creatorId === creator.id);
  const history: Post[] = Array.from({ length: 24 }, (_, i) => {
    const base = own[i % own.length];
    const score = [0.6, 1.1, 0.8, 1.4, 0.9, 2.2, 0.7, 1.0, 1.3, 0.5, 3.1, 1.2, 0.9, 1.0, 6.4, 1.1, 0.8, 2.6, 1.0, 0.7, 1.5, 0.9, 1.2, 1.7][i];
    const platformMedian = creator.platformStats.find((s) => s.platform === base.platform)?.median ?? creator.median;
    return { ...base, id: `${creator.id}-h${i}`, score, views: Math.round(platformMedian * score), postedAt: short(48 - i * 2), postedAtIso: iso(48 - i * 2) };
  });
  const posts = [...own, ...history.filter((h) => !own.some((p) => p.score === h.score))];
  const patterns: CreatorPatterns = {
    analyzedCount: 5,
    hookTags: [
      { label: "Wrong way first", count: 3 },
      { label: "Cold open", count: 2 },
      { label: "List promise", count: 1 },
    ],
    beatNames: [
      { label: "Cold open", count: 4 },
      { label: "Payoff", count: 5 },
      { label: "Call to action", count: 3 },
    ],
  };
  return { creator, posts, patterns, cadences: Object.fromEntries(creator.handles.map((h) => [h.id, "auto" as const])) };
}

export function fixtureRepurpose(): RepurposeDetail {
  return {
    ...FIXTURE_REPURPOSES[0],
    topic: "Pricing pages for early-stage B2B software: why most founders underprice onboarding.",
    hook: "Don't price your onboarding the way I did.",
    beats: [
      { name: "Cold open", script: "Show the old pricing page with onboarding listed as 'free'. Say: 'Don't price your onboarding the way I did.'" },
      { name: "Stakes", script: "One line on the cost: three months of unpaid setup work for our first ten customers." },
      { name: "Correct method", script: "Three steps on screen: scope it, price it as its own line, offer it free only above a contract size." },
      { name: "Payoff", script: "The new page, held a beat longer, with the onboarding line highlighted." },
      { name: "Call to action", script: "Ask: 'What did you give away for free that you shouldn't have?'" },
    ],
  };
}

export const FIXTURE_REPURPOSE_SOURCE = { beats: BEATS, wordCount: TRANSCRIPT.reduce((n, l) => n + l.text.split(/\s+/).length, 0) };
