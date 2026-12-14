import { runHogQL, type HogResult } from "@/lib/posthog-query";
import {
  col,
  dayOf,
  fillDays,
  num,
  panel,
  shapeAi,
  shapeCount,
  shapeDailyPeople,
  shapeTrackingStart,
  statusOf,
  queries as sharedQueries,
  type AiPanel,
  type DaySeries,
  type DayStatus,
  type Panel,
  type Range,
} from "@/lib/analytics-dashboard";

// Outlier's numbers, read back from PostHog for the operator dashboard: page views on the Outlier subdomain, the events
// its screens send (creator added, favourite, repurpose script, send to a connected tool), the server's pull and post
// analysis events (lib/outlier/analytics.ts) and its Claude calls (span names starting "outlier_").

export type OutlierActionRow = { action: string; label: string; people: number; events: number };
export type ScreenRow = { screen: string; label: string; views: number; people: number };
export type OutlierOrgRow = { id: string; events: number; creators: number; scripts: number; pulls: number; people: number; lastSeen: string | null };
export type WorkDay = { day: string; completed: number; failed: number; status: DayStatus };
// Pulls and post analyses: each day's completed and failed runs, and the totals for the range. `start` is the first day
// either was ever sent; days before it are "no data". Null when none has been sent yet.
export type WorkPanel = {
  start: string | null;
  pulls: { series: WorkDay[]; completed: number; failed: number; scheduled: number; newPosts: number };
  analyses: { series: WorkDay[]; completed: number; failed: number; auto: number };
};
export type FailureRow = { kind: "pull" | "analysis"; cause: string; label: string; count: number };
export type AiTaskRow = { task: string; label: string; model: string; calls: number; cost: number; latencySeconds: number };

export type OutlierDashboard = {
  days: Range;
  generatedAt: string;
  dataAt: string;
  trackingStart: string | null;
  active: Panel<{ day: number; week: number; month: number }>;
  activeOrgs: Panel<{ week: number; month: number }>;
  dailyPeople: Panel<DaySeries>;
  screens: Panel<ScreenRow[]>;
  actions: Panel<OutlierActionRow[]>;
  topOrgs: Panel<OutlierOrgRow[]>;
  work: Panel<WorkPanel>;
  failures: Panel<FailureRow[]>;
  ai: Panel<AiPanel>;
  aiTasks: Panel<AiTaskRow[]>;
};

// ---------- what each thing is called ----------

// The product-order list of Outlier actions. A favourite is one event either way; its `favourited` flag splits it.
export const OUTLIER_ACTIONS: { action: string; label: string }[] = [
  { action: "creator_added", label: "Creators added" },
  { action: "post_favourited", label: "Posts favourited" },
  { action: "post_unfavourited", label: "Favourites removed" },
  { action: "repurpose_script_generated", label: "Repurpose scripts generated" },
  { action: "outlier_sent", label: "Posts sent to connected tools" },
  { action: "pull_manual", label: "Pulls run with Pull now" },
  { action: "analysis_manual", label: "Posts analysed on request" },
];

// The coarse causes the server sends (never the message itself).
const CAUSE_LABEL: Record<string, string> = {
  limit: "Monthly fetch limit reached",
  token: "Fetching connection rejected",
  no_video: "No downloadable video",
  transcription: "Transcription failed",
  fetch: "Video fetch failed",
  model: "Claude unavailable or rate-limited",
  other: "Other",
};
export const causeLabel = (cause: string): string => CAUSE_LABEL[cause] ?? (cause || "Not recorded");

// The first part of the address after the Outlier root, as the sidebar names it.
const SCREEN_LABEL: Record<string, string> = {
  "": "Home",
  feed: "Feed",
  video: "Post pages",
  tags: "Tag pages",
  trends: "Trends",
  creators: "Creators",
  favourites: "Favourites",
  progress: "Progress",
  repurpose: "Repurpose scripts",
  integrations: "Integrations",
};
export const screenLabel = (screen: string): string => SCREEN_LABEL[screen] ?? `/${screen}`;

const TASK_LABEL: Record<string, string> = {
  outlier_structure_analysis: "Post structure analysis",
  outlier_repurpose: "Repurpose script",
};
export const taskLabel = (task: string): string => TASK_LABEL[task] ?? (task || "Unnamed call");

// ---------- queries (HogQL). `days` is always one of RANGES, never user text. ----------

const since = (d: number) => `timestamp > now() - INTERVAL ${d} DAY`;
const GROUP = "`$group_0`";
// Outlier is served on its own subdomain (outlier.<host>/feed); an old /outlier/... address can still appear.
const PAGEVIEW = `(event = '$pageview' AND (properties.$host LIKE 'outlier.%' OR properties.$pathname LIKE '/outlier%'))`;
// Things a person did. A scheduled pull or an automatic analysis isn't, so only the manual ones count here.
const ACTION_EVENTS = `(event IN ('creator_added', 'post_favourite_toggled', 'repurpose_script_generated') OR (event = 'integration_send_completed' AND properties.product = 'outlier') OR (event IN ('outlier_pull_completed', 'outlier_post_analyzed') AND properties.surface = 'manual'))`;
const ACTION = `multiIf(event = 'post_favourite_toggled' AND toString(properties.favourited) IN ('true', '1'), 'post_favourited', event = 'post_favourite_toggled', 'post_unfavourited', event = 'integration_send_completed', 'outlier_sent', event = 'outlier_pull_completed', 'pull_manual', event = 'outlier_post_analyzed', 'analysis_manual', event)`;
const WORK = `event IN ('outlier_pull_completed', 'outlier_pull_failed', 'outlier_post_analyzed', 'outlier_post_analysis_failed')`;
const SCREEN = `extract(coalesce(properties.$pathname, ''), '^(?:/outlier)?/([^/]*)')`;
const AI = `(event = '$ai_generation' AND properties.$ai_span_name LIKE 'outlier_%')`;

export const outlierQueries = {
  trackingStart: sharedQueries.trackingStart,
  activePeople: (d: number) => `SELECT count(DISTINCT distinct_id) FROM events WHERE ${PAGEVIEW} AND ${since(d)}`,
  activeOrgs: (d: number) => `SELECT count(DISTINCT ${GROUP}) FROM events WHERE ${PAGEVIEW} AND ${GROUP} != '' AND ${since(d)}`,
  dailyPeople: (d: number) => `SELECT toDate(timestamp) AS day, count(DISTINCT distinct_id) AS people FROM events WHERE ${PAGEVIEW} AND ${since(d)} GROUP BY day ORDER BY day LIMIT 200`,
  screens: (d: number) => `SELECT ${SCREEN} AS screen, count() AS views, count(DISTINCT distinct_id) AS people FROM events WHERE ${PAGEVIEW} AND ${since(d)} GROUP BY screen ORDER BY views DESC LIMIT 30`,
  actions: (d: number) => `SELECT ${ACTION} AS action, count(DISTINCT distinct_id) AS people, count() AS events FROM events WHERE ${ACTION_EVENTS} AND ${since(d)} GROUP BY action LIMIT 20`,
  topOrgs: (d: number) => `SELECT ${GROUP} AS org, count() AS events, countIf(event = 'creator_added') AS creators, countIf(event = 'repurpose_script_generated') AS scripts, countIf(event = 'outlier_pull_completed') AS pulls, count(DISTINCT distinct_id) AS people, max(timestamp) AS last_seen FROM events WHERE ${GROUP} != '' AND (${PAGEVIEW} OR ${ACTION_EVENTS} OR event = 'outlier_pull_completed') AND ${since(d)} GROUP BY org ORDER BY events DESC LIMIT 12`,
  workStart: () => `SELECT toDate(min(timestamp)) FROM events WHERE ${WORK}`,
  work: (d: number) =>
    `SELECT toDate(timestamp) AS day, countIf(event = 'outlier_pull_completed') AS pulls, countIf(event = 'outlier_pull_failed') AS pulls_failed, countIf(event = 'outlier_pull_completed' AND properties.surface = 'scheduled') AS scheduled, sum(if(event = 'outlier_pull_completed', coalesce(toFloat(properties.new_posts), 0), 0)) AS new_posts, countIf(event = 'outlier_post_analyzed') AS analyses, countIf(event = 'outlier_post_analysis_failed') AS analyses_failed, countIf(event = 'outlier_post_analyzed' AND properties.surface = 'auto') AS auto FROM events WHERE ${WORK} AND ${since(d)} GROUP BY day ORDER BY day LIMIT 200`,
  failures: (d: number) => `SELECT event, properties.error_class AS cause, count() AS n FROM events WHERE event IN ('outlier_pull_failed', 'outlier_post_analysis_failed') AND ${since(d)} GROUP BY event, cause ORDER BY n DESC LIMIT 40`,
  ai: (d: number) => `SELECT toDate(timestamp) AS day, sum(toFloat(properties.$ai_total_cost_usd)) AS cost, count() AS calls, sum(toFloat(properties.$ai_input_tokens)) AS tokens_in, sum(toFloat(properties.$ai_output_tokens)) AS tokens_out FROM events WHERE ${AI} AND ${since(d)} GROUP BY day ORDER BY day LIMIT 200`,
  aiTasks: (d: number) => `SELECT properties.$ai_span_name AS task, properties.$ai_model AS model, count() AS calls, sum(toFloat(properties.$ai_total_cost_usd)) AS cost, avg(toFloat(properties.$ai_latency)) AS latency FROM events WHERE ${AI} AND ${since(d)} GROUP BY task, model ORDER BY cost DESC LIMIT 20`,
};

// ---------- shaping (pure) ----------

// Every action in product order; one nobody used in the period shows as zero rather than vanishing.
export function shapeActions(r: HogResult): OutlierActionRow[] {
  const a = col(r, "action"), p = col(r, "people"), n = col(r, "events");
  const byAction = new Map(r.rows.map((x) => [String(x[a]), { people: num(x[p]), events: num(x[n]) }]));
  return OUTLIER_ACTIONS.map((x) => ({ ...x, people: byAction.get(x.action)?.people ?? 0, events: byAction.get(x.action)?.events ?? 0 }));
}

export function shapeScreens(r: HogResult): ScreenRow[] {
  const s = col(r, "screen"), v = col(r, "views"), p = col(r, "people");
  return r.rows.map((x) => {
    const screen = x[s] == null ? "" : String(x[s]);
    return { screen, label: screenLabel(screen), views: num(x[v]), people: num(x[p]) };
  });
}

export function shapeOutlierOrgs(r: HogResult): OutlierOrgRow[] {
  const o = col(r, "org"), e = col(r, "events"), c = col(r, "creators"), s = col(r, "scripts"), pu = col(r, "pulls"), p = col(r, "people"), l = col(r, "last_seen");
  return r.rows.map((x) => ({
    id: String(x[o]),
    events: num(x[e]),
    creators: num(x[c]),
    scripts: num(x[s]),
    pulls: pu >= 0 ? num(x[pu]) : 0,
    people: num(x[p]),
    lastSeen: l >= 0 && x[l] != null && String(x[l]) !== "" ? String(x[l]) : null,
  }));
}

// With no start (nothing sent yet) every day is "no data": a zero would claim there were no pulls.
export function shapeWork(r: HogResult, days: number, start: string | null, today?: Date): WorkPanel {
  const c = (name: string) => col(r, name);
  const [d, p, pf, sc, np, a, af, au] = ["day", "pulls", "pulls_failed", "scheduled", "new_posts", "analyses", "analyses_failed", "auto"].map(c);
  const rows = r.rows.map((x) => ({ day: dayOf(x[d]), pulls: num(x[p]), pullsFailed: num(x[pf]), scheduled: num(x[sc]), newPosts: num(x[np]), analyses: num(x[a]), analysesFailed: num(x[af]), auto: num(x[au]) }));
  const filled = fillDays(rows, days, (day) => ({ day, pulls: 0, pullsFailed: 0, scheduled: 0, newPosts: 0, analyses: 0, analysesFailed: 0, auto: 0 }), today);
  const status = (day: string, i: number): DayStatus => (start ? statusOf(day, i, filled.length, start) : "unavailable");
  const sum = (k: keyof (typeof filled)[number]) => filled.reduce((t, x) => t + (x[k] as number), 0);
  return {
    start,
    pulls: { series: filled.map((x, i) => ({ day: x.day, completed: x.pulls, failed: x.pullsFailed, status: status(x.day, i) })), completed: sum("pulls"), failed: sum("pullsFailed"), scheduled: sum("scheduled"), newPosts: sum("newPosts") },
    analyses: { series: filled.map((x, i) => ({ day: x.day, completed: x.analyses, failed: x.analysesFailed, status: status(x.day, i) })), completed: sum("analyses"), failed: sum("analysesFailed"), auto: sum("auto") },
  };
}

export function shapeFailures(r: HogResult): FailureRow[] {
  const e = col(r, "event"), c = col(r, "cause"), n = col(r, "n");
  return r.rows.map((x) => {
    const cause = x[c] == null ? "" : String(x[c]);
    return { kind: String(x[e]) === "outlier_pull_failed" ? ("pull" as const) : ("analysis" as const), cause, label: causeLabel(cause), count: num(x[n]) };
  });
}

export function shapeAiTasks(r: HogResult): AiTaskRow[] {
  const t = col(r, "task"), m = col(r, "model"), n = col(r, "calls"), c = col(r, "cost"), l = col(r, "latency");
  return r.rows.map((x) => {
    const task = x[t] ? String(x[t]) : "";
    return { task, label: taskLabel(task), model: x[m] ? String(x[m]) : "Unknown", calls: num(x[n]), cost: num(x[c]), latencySeconds: num(x[l]) };
  });
}

// Average latency across Outlier's calls, each task-and-model row weighted by its calls. Null with no calls.
export function taskLatency(rows: AiTaskRow[]): number | null {
  const calls = rows.reduce((a, r) => a + r.calls, 0);
  return calls > 0 ? rows.reduce((a, r) => a + r.latencySeconds * r.calls, 0) / calls : null;
}

// ---------- loading ----------

export async function loadOutlierDashboard(days: Range, options: { fresh?: boolean } = {}): Promise<OutlierDashboard> {
  let oldest = Date.now();
  const q = async (sql: string) => {
    const r = await runHogQL(sql, options);
    oldest = Math.min(oldest, r.fetchedAt);
    return r;
  };
  const start = q(outlierQueries.trackingStart()).then(shapeTrackingStart).catch(() => null);
  const [active, activeOrgs, dailyPeople, screens, actions, topOrgs, work, failures, ai, aiTasks] = await Promise.all([
    panel(async () => {
      const [day, week, month] = await Promise.all([q(outlierQueries.activePeople(1)), q(outlierQueries.activePeople(7)), q(outlierQueries.activePeople(30))]);
      return { day: shapeCount(day), week: shapeCount(week), month: shapeCount(month) };
    }),
    panel(async () => {
      const [week, month] = await Promise.all([q(outlierQueries.activeOrgs(7)), q(outlierQueries.activeOrgs(30))]);
      return { week: shapeCount(week), month: shapeCount(month) };
    }),
    panel(async () => shapeDailyPeople(await q(outlierQueries.dailyPeople(days)), days, await start)),
    panel(async () => shapeScreens(await q(outlierQueries.screens(days)))),
    panel(async () => shapeActions(await q(outlierQueries.actions(days)))),
    panel(async () => shapeOutlierOrgs(await q(outlierQueries.topOrgs(days)))),
    panel(async () => {
      const [rows, workStart] = await Promise.all([q(outlierQueries.work(days)), q(outlierQueries.workStart()).then(shapeTrackingStart)]);
      return shapeWork(rows, days, workStart);
    }),
    panel(async () => shapeFailures(await q(outlierQueries.failures(days)))),
    panel(async () => shapeAi(await q(outlierQueries.ai(days)), days, await start)),
    panel(async () => shapeAiTasks(await q(outlierQueries.aiTasks(days)))),
  ]);
  return { days, generatedAt: new Date().toISOString(), dataAt: new Date(oldest).toISOString(), trackingStart: await start, active, activeOrgs, dailyPeople, screens, actions, topOrgs, work, failures, ai, aiTasks };
}
