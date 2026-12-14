import { runHogQL, type HogResult } from "@/lib/posthog-query";

// The operator dashboard's numbers, read back from PostHog. Each panel is loaded and fails on its own, so
// one rejected query never blanks the page. Shaping is kept apart from fetching so it can be tested.

export const RANGES = [7, 30, 90] as const;
export type Range = (typeof RANGES)[number];
export const parseRange = (v: string | string[] | undefined): Range => (RANGES.find((r) => String(r) === (Array.isArray(v) ? v[0] : v)) ?? 30);

export type Panel<T> = { ok: true; data: T } | { ok: false; error: string };

// "unavailable": tracking hadn't started that day, so zero would be a claim the data can't support.
// "partial": the current day, still in progress.
export type DayStatus = "ok" | "unavailable" | "partial";
export type DayPoint = { day: string; value: number; status: DayStatus };
export type DaySeries = DayPoint[];
export type AnalysisDay = { day: string; completed: number; failed: number; status: DayStatus };
export type AnalysesPanel = { series: AnalysisDay[]; started: number; completed: number; failed: number };
export type AdoptionRow = { event: string; label: string; area: string; people: number; events: number };
export type OrgFeature = { event: string; label: string; count: number };
export type TopOrgRow = { id: string; events: number; analyses: number; people: number; lastSeen: string | null; features: OrgFeature[] };
export type EventRow = { event: string; events: number };
export type AiPanel = { series: DaySeries; cost: number; calls: number; tokensIn: number; tokensOut: number };
export type ModelRow = { model: string; calls: number; cost: number; latencySeconds: number };

export type Dashboard = {
  days: Range;
  generatedAt: string;
  dataAt: string; // when the oldest number on the page was fetched from PostHog (results are cached for a few minutes)
  trackingStart: string | null; // the first day PostHog has any event; earlier days are "no data", not zero
  active: Panel<{ day: number; week: number; month: number }>;
  activeOrgs: Panel<{ week: number; month: number }>;
  dailyPeople: Panel<DaySeries>;
  analyses: Panel<AnalysesPanel>;
  adoption: Panel<AdoptionRow[]>;
  topOrgs: Panel<TopOrgRow[]>;
  events: Panel<EventRow[]>;
  ai: Panel<AiPanel>;
  models: Panel<ModelRow[]>;
};

// ---------- what each event is called ----------
// The original identifiers stay as they are in PostHog and in the queries; these are only the words shown.

export const ADOPTION: { event: string; label: string; area: string }[] = [
  { event: "analysis_started", label: "Analyses started", area: "Analysis" },
  { event: "analysis_completed", label: "Analyses completed", area: "Analysis" },
  { event: "analysis_failed", label: "Analyses failed", area: "Analysis" },
  { event: "analysis_retry_started", label: "Analyses re-run automatically", area: "Analysis" },
  { event: "analysis_retry_exhausted", label: "Analyses that failed every try", area: "Analysis" },
  { event: "revision_uploaded", label: "Revisions uploaded", area: "Analysis" },
  { event: "creative_comparison_completed", label: "Comparisons completed", area: "Analysis" },
  { event: "report_viewed", label: "Reports viewed", area: "Reports and sharing" },
  { event: "recommendation_resolved", label: "Recommendations resolved", area: "Reports and sharing" },
  { event: "pdf_exported", label: "PDFs exported", area: "Reports and sharing" },
  { event: "report_share_link_created", label: "Report links created", area: "Reports and sharing" },
  { event: "report_share_link_copied", label: "Report links copied", area: "Reports and sharing" },
  { event: "report_share_link_disabled", label: "Report links turned off", area: "Reports and sharing" },
  { event: "integration_send_completed", label: "Sends to connected tools", area: "Reports and sharing" },
  { event: "account_created", label: "Accounts created", area: "Accounts and teams" },
  { event: "workspace_created", label: "Workspaces created", area: "Accounts and teams" },
  { event: "onboarding_completed", label: "Setup completed", area: "Accounts and teams" },
  { event: "onboarding_dismissed", label: "Setup skipped", area: "Accounts and teams" },
  { event: "team_member_invited", label: "Teammates invited", area: "Accounts and teams" },
  { event: "subscription_started", label: "Subscriptions started", area: "Accounts and teams" },
  { event: "creator_added", label: "Creators added", area: "Outlier" },
  { event: "post_favourite_toggled", label: "Posts favourited", area: "Outlier" },
  { event: "repurpose_script_generated", label: "Scripts generated", area: "Outlier" },
];
const ADOPTION_LABEL = new Map(ADOPTION.map((a) => [a.event, a.label]));
const TELEMETRY_LABEL: Record<string, string> = { $pageview: "Page views", $ai_generation: "Claude calls", $exception: "Browser errors", $autocapture: "Clicks" };
export const eventLabel = (event: string): string => ADOPTION_LABEL.get(event) ?? TELEMETRY_LABEL[event] ?? event;
// Product activity is what people did; technical telemetry is the plumbing (page views, model calls, errors).
export const isTelemetry = (event: string): boolean => event.startsWith("$");

// ---------- queries (HogQL). `days` is always one of RANGES, never user text. ----------

const since = (d: number) => `timestamp > now() - INTERVAL ${d} DAY`;
const GROUP = "`$group_0`"; // the organisation group; it is the only group type, so it is index 0
const ADOPTION_IN = ADOPTION.map((a) => `'${a.event}'`).join(", ");

export const queries = {
  trackingStart: () => `SELECT toDate(min(timestamp)) FROM events`,
  activePeople: (d: number) => `SELECT count(DISTINCT distinct_id) FROM events WHERE event = '$pageview' AND ${since(d)}`,
  activeOrgs: (d: number) => `SELECT count(DISTINCT ${GROUP}) FROM events WHERE event = '$pageview' AND ${GROUP} != '' AND ${since(d)}`,
  dailyPeople: (d: number) => `SELECT toDate(timestamp) AS day, count(DISTINCT distinct_id) AS people FROM events WHERE event = '$pageview' AND ${since(d)} GROUP BY day ORDER BY day LIMIT 200`,
  analyses: (d: number) => `SELECT toDate(timestamp) AS day, countIf(event = 'analysis_started') AS started, countIf(event = 'analysis_completed') AS completed, countIf(event = 'analysis_failed') AS failed FROM events WHERE event IN ('analysis_started', 'analysis_completed', 'analysis_failed') AND ${since(d)} GROUP BY day ORDER BY day LIMIT 200`,
  adoption: (d: number) => `SELECT event, count(DISTINCT distinct_id) AS people, count() AS events FROM events WHERE event IN (${ADOPTION_IN}) AND ${since(d)} GROUP BY event LIMIT 100`,
  topOrgs: (d: number) => `SELECT ${GROUP} AS org, count() AS events, countIf(event = 'analysis_completed') AS analyses, count(DISTINCT distinct_id) AS people, max(timestamp) AS last_seen FROM events WHERE ${GROUP} != '' AND ${since(d)} GROUP BY org ORDER BY events DESC LIMIT 12`,
  orgFeatures: (d: number) => `SELECT ${GROUP} AS org, event, count() AS n FROM events WHERE ${GROUP} != '' AND event IN (${ADOPTION_IN}) AND ${since(d)} GROUP BY org, event ORDER BY n DESC LIMIT 500`,
  events: (d: number) => `SELECT event, count() AS events FROM events WHERE ${since(d)} AND event NOT IN ('$pageleave', '$web_vitals', '$groupidentify', '$identify') GROUP BY event ORDER BY events DESC LIMIT 40`,
  ai: (d: number) => `SELECT toDate(timestamp) AS day, sum(toFloat(properties.$ai_total_cost_usd)) AS cost, count() AS calls, sum(toFloat(properties.$ai_input_tokens)) AS tokens_in, sum(toFloat(properties.$ai_output_tokens)) AS tokens_out FROM events WHERE event = '$ai_generation' AND ${since(d)} GROUP BY day ORDER BY day LIMIT 200`,
  models: (d: number) => `SELECT properties.$ai_model AS model, count() AS calls, sum(toFloat(properties.$ai_total_cost_usd)) AS cost, avg(toFloat(properties.$ai_latency)) AS latency FROM events WHERE event = '$ai_generation' AND ${since(d)} GROUP BY model ORDER BY cost DESC LIMIT 10`,
};

// ---------- shaping (pure) ----------

export const num = (v: unknown) => {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
};
export const col = (r: HogResult, name: string) => r.columns.indexOf(name);
export const dayOf = (v: unknown) => String(v).slice(0, 10);

// One entry per calendar day ending today (or the newest day PostHog returned), so a quiet day shows as zero
// instead of being skipped. Days are the project's, as PostHog reports them.
export function fillDays<T extends { day: string }>(rows: T[], days: number, zero: (day: string) => T, today = new Date()): T[] {
  const byDay = new Map(rows.map((r) => [r.day, r]));
  const newest = rows.reduce((m, r) => (r.day > m ? r.day : m), today.toISOString().slice(0, 10));
  const end = new Date(`${newest}T00:00:00Z`);
  const out: T[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(end.getTime() - i * 86_400_000).toISOString().slice(0, 10);
    out.push(byDay.get(d) ?? zero(d));
  }
  return out;
}

// Days before PostHog's first event are "unavailable" (not zero); the last day is "partial" (still in progress).
// With no known start, nothing is declared unavailable.
export function statusOf(day: string, index: number, length: number, trackingStart: string | null): DayStatus {
  if (trackingStart && day < trackingStart.slice(0, 10)) return "unavailable";
  return index === length - 1 ? "partial" : "ok";
}

export function shapeTrackingStart(r: HogResult): string | null {
  const v = r.rows[0]?.[0];
  const s = v == null ? "" : dayOf(v);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
}

export function shapeCount(r: HogResult): number {
  return num(r.rows[0]?.[0]);
}

export function shapeDailyPeople(r: HogResult, days: number, trackingStart: string | null = null, today?: Date): DaySeries {
  const d = col(r, "day"), p = col(r, "people");
  const filled = fillDays(r.rows.map((x) => ({ day: dayOf(x[d]), value: num(x[p]) })), days, (day) => ({ day, value: 0 }), today);
  return filled.map((x, i) => ({ ...x, status: statusOf(x.day, i, filled.length, trackingStart) }));
}

export function shapeAnalyses(r: HogResult, days: number, trackingStart: string | null = null, today?: Date): AnalysesPanel {
  const d = col(r, "day"), s = col(r, "started"), c = col(r, "completed"), f = col(r, "failed");
  const rows = r.rows.map((x) => ({ day: dayOf(x[d]), started: num(x[s]), completed: num(x[c]), failed: num(x[f]) }));
  const series = fillDays(rows, days, (day) => ({ day, started: 0, completed: 0, failed: 0 }), today);
  return {
    series: series.map(({ day, completed, failed }, i) => ({ day, completed, failed, status: statusOf(day, i, series.length, trackingStart) })),
    started: series.reduce((a, x) => a + x.started, 0),
    completed: series.reduce((a, x) => a + x.completed, 0),
    failed: series.reduce((a, x) => a + x.failed, 0),
  };
}

// The product-order list; a feature nobody has used yet shows as zero rather than vanishing.
export function shapeAdoption(r: HogResult): AdoptionRow[] {
  const e = col(r, "event"), p = col(r, "people"), n = col(r, "events");
  const byEvent = new Map(r.rows.map((x) => [String(x[e]), { people: num(x[p]), events: num(x[n]) }]));
  return ADOPTION.map((a) => ({ ...a, people: byEvent.get(a.event)?.people ?? 0, events: byEvent.get(a.event)?.events ?? 0 }));
}

export function shapeTopOrgs(r: HogResult, features?: HogResult): TopOrgRow[] {
  const o = col(r, "org"), e = col(r, "events"), a = col(r, "analyses"), p = col(r, "people"), l = col(r, "last_seen");
  const byOrg = new Map<string, OrgFeature[]>();
  if (features) {
    const fo = col(features, "org"), fe = col(features, "event"), fn = col(features, "n");
    for (const x of features.rows) {
      const id = String(x[fo]);
      const list = byOrg.get(id) ?? [];
      list.push({ event: String(x[fe]), label: eventLabel(String(x[fe])), count: num(x[fn]) });
      byOrg.set(id, list);
    }
  }
  return r.rows.map((x) => ({
    id: String(x[o]),
    events: num(x[e]),
    analyses: num(x[a]),
    people: num(x[p]),
    lastSeen: l >= 0 && x[l] != null && String(x[l]) !== "" ? String(x[l]) : null,
    features: (byOrg.get(String(x[o])) ?? []).sort((m, n) => n.count - m.count).slice(0, 3),
  }));
}

export function shapeEvents(r: HogResult): EventRow[] {
  const e = col(r, "event"), n = col(r, "events");
  return r.rows.map((x) => ({ event: String(x[e]), events: num(x[n]) }));
}

export function shapeAi(r: HogResult, days: number, trackingStart: string | null = null, today?: Date): AiPanel {
  const d = col(r, "day"), c = col(r, "cost"), n = col(r, "calls"), ti = col(r, "tokens_in"), to = col(r, "tokens_out");
  const rows = r.rows.map((x) => ({ day: dayOf(x[d]), value: num(x[c]), calls: num(x[n]), tin: num(x[ti]), tout: num(x[to]) }));
  const series = fillDays(rows, days, (day) => ({ day, value: 0, calls: 0, tin: 0, tout: 0 }), today);
  return {
    series: series.map(({ day, value }, i) => ({ day, value, status: statusOf(day, i, series.length, trackingStart) })),
    cost: series.reduce((a, x) => a + x.value, 0),
    calls: series.reduce((a, x) => a + x.calls, 0),
    tokensIn: series.reduce((a, x) => a + x.tin, 0),
    tokensOut: series.reduce((a, x) => a + x.tout, 0),
  };
}

export function shapeModels(r: HogResult): ModelRow[] {
  const m = col(r, "model"), n = col(r, "calls"), c = col(r, "cost"), l = col(r, "latency");
  return r.rows.map((x) => ({ model: x[m] ? String(x[m]) : "Unknown", calls: num(x[n]), cost: num(x[c]), latencySeconds: num(x[l]) }));
}

// Average latency across all models, each model counted by its number of calls. Null with no calls.
export function weightedLatency(models: ModelRow[]): number | null {
  const calls = models.reduce((a, m) => a + m.calls, 0);
  return calls > 0 ? models.reduce((a, m) => a + m.latencySeconds * m.calls, 0) / calls : null;
}

// ---------- loading ----------

export async function panel<T>(fn: () => Promise<T>): Promise<Panel<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "This panel couldn't load." };
  }
}

export async function loadDashboard(days: Range, options: { fresh?: boolean } = {}): Promise<Dashboard> {
  let oldest = Date.now();
  const q = async (sql: string) => {
    const r = await runHogQL(sql, options);
    oldest = Math.min(oldest, r.fetchedAt);
    return r;
  };
  // The first day with any event decides which empty days are "no data". If it can't be read, nothing is called unavailable.
  // It runs alongside the other queries, not before them, so it adds no waiting.
  const start = q(queries.trackingStart()).then(shapeTrackingStart).catch(() => null);
  const [active, activeOrgs, dailyPeople, analyses, adoption, topOrgs, events, ai, models] = await Promise.all([
    panel(async () => {
      const [day, week, month] = await Promise.all([q(queries.activePeople(1)), q(queries.activePeople(7)), q(queries.activePeople(30))]);
      return { day: shapeCount(day), week: shapeCount(week), month: shapeCount(month) };
    }),
    panel(async () => {
      const [week, month] = await Promise.all([q(queries.activeOrgs(7)), q(queries.activeOrgs(30))]);
      return { week: shapeCount(week), month: shapeCount(month) };
    }),
    panel(async () => shapeDailyPeople(await q(queries.dailyPeople(days)), days, await start)),
    panel(async () => shapeAnalyses(await q(queries.analyses(days)), days, await start)),
    panel(async () => shapeAdoption(await q(queries.adoption(days)))),
    panel(async () => {
      const [orgs, features] = await Promise.all([q(queries.topOrgs(days)), q(queries.orgFeatures(days)).catch(() => undefined)]);
      return shapeTopOrgs(orgs, features);
    }),
    panel(async () => shapeEvents(await q(queries.events(days)))),
    panel(async () => shapeAi(await q(queries.ai(days)), days, await start)),
    panel(async () => shapeModels(await q(queries.models(days)))),
  ]);
  return { days, generatedAt: new Date().toISOString(), dataAt: new Date(oldest).toISOString(), trackingStart: await start, active, activeOrgs, dailyPeople, analyses, adoption, topOrgs, events, ai, models };
}
