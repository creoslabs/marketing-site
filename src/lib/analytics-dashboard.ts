import { runHogQL, type HogRows } from "@/lib/posthog-query";

// The operator dashboard's numbers, read back from PostHog. Each panel is loaded and fails on its own, so
// one rejected query never blanks the page. Shaping is kept apart from fetching so it can be tested.

export const RANGES = [7, 30, 90] as const;
export type Range = (typeof RANGES)[number];
export const parseRange = (v: string | string[] | undefined): Range => (RANGES.find((r) => String(r) === (Array.isArray(v) ? v[0] : v)) ?? 30);

export type Panel<T> = { ok: true; data: T } | { ok: false; error: string };

export type DaySeries = { day: string; value: number }[];
export type AnalysesPanel = { series: { day: string; completed: number; failed: number }[]; started: number; completed: number; failed: number };
export type StepRow = { event: string; label: string; people: number; events: number };
export type TopOrgRow = { id: string; events: number; analyses: number; people: number };
export type EventRow = { event: string; events: number };
export type AiPanel = { series: DaySeries; cost: number; calls: number; tokensIn: number; tokensOut: number };
export type ModelRow = { model: string; calls: number; cost: number; latencySeconds: number };

export type Dashboard = {
  days: Range;
  generatedAt: string;
  active: Panel<{ day: number; week: number; month: number }>;
  activeOrgs: Panel<{ week: number; month: number }>;
  dailyPeople: Panel<DaySeries>;
  analyses: Panel<AnalysesPanel>;
  steps: Panel<StepRow[]>;
  topOrgs: Panel<TopOrgRow[]>;
  events: Panel<EventRow[]>;
  ai: Panel<AiPanel>;
  models: Panel<ModelRow[]>;
};

// ---------- queries (HogQL). `days` is always one of RANGES, never user text. ----------

const since = (d: number) => `timestamp > now() - INTERVAL ${d} DAY`;
const GROUP = "`$group_0`"; // the organisation group; it is the only group type, so it is index 0
const STEP_EVENTS = ["account_created", "workspace_created", "analysis_started", "analysis_completed", "analysis_failed", "report_viewed", "revision_uploaded", "pdf_exported", "creative_comparison_completed", "team_member_invited", "subscription_started"];
const STEP_LABEL: Record<string, string> = {
  account_created: "Accounts created",
  workspace_created: "Workspaces created",
  analysis_started: "Analyses started",
  analysis_completed: "Analyses completed",
  analysis_failed: "Analyses failed",
  report_viewed: "Reports viewed",
  revision_uploaded: "Revisions uploaded",
  pdf_exported: "PDFs exported",
  creative_comparison_completed: "Comparisons completed",
  team_member_invited: "Teammates invited",
  subscription_started: "Subscriptions started",
};

export const queries = {
  activePeople: (d: number) => `SELECT count(DISTINCT distinct_id) FROM events WHERE event = '$pageview' AND ${since(d)}`,
  activeOrgs: (d: number) => `SELECT count(DISTINCT ${GROUP}) FROM events WHERE event = '$pageview' AND ${GROUP} != '' AND ${since(d)}`,
  dailyPeople: (d: number) => `SELECT toDate(timestamp) AS day, count(DISTINCT distinct_id) AS people FROM events WHERE event = '$pageview' AND ${since(d)} GROUP BY day ORDER BY day LIMIT 200`,
  analyses: (d: number) => `SELECT toDate(timestamp) AS day, countIf(event = 'analysis_started') AS started, countIf(event = 'analysis_completed') AS completed, countIf(event = 'analysis_failed') AS failed FROM events WHERE event IN ('analysis_started', 'analysis_completed', 'analysis_failed') AND ${since(d)} GROUP BY day ORDER BY day LIMIT 200`,
  steps: (d: number) => `SELECT event, count(DISTINCT distinct_id) AS people, count() AS events FROM events WHERE event IN (${STEP_EVENTS.map((e) => `'${e}'`).join(", ")}) AND ${since(d)} GROUP BY event LIMIT 50`,
  topOrgs: (d: number) => `SELECT ${GROUP} AS org, count() AS events, countIf(event = 'analysis_completed') AS analyses, count(DISTINCT distinct_id) AS people FROM events WHERE ${GROUP} != '' AND ${since(d)} GROUP BY org ORDER BY events DESC LIMIT 12`,
  events: (d: number) => `SELECT event, count() AS events FROM events WHERE ${since(d)} AND event NOT IN ('$pageleave', '$web_vitals', '$groupidentify', '$identify') GROUP BY event ORDER BY events DESC LIMIT 15`,
  ai: (d: number) => `SELECT toDate(timestamp) AS day, sum(toFloat(properties.$ai_total_cost_usd)) AS cost, count() AS calls, sum(toFloat(properties.$ai_input_tokens)) AS tokens_in, sum(toFloat(properties.$ai_output_tokens)) AS tokens_out FROM events WHERE event = '$ai_generation' AND ${since(d)} GROUP BY day ORDER BY day LIMIT 200`,
  models: (d: number) => `SELECT properties.$ai_model AS model, count() AS calls, sum(toFloat(properties.$ai_total_cost_usd)) AS cost, avg(toFloat(properties.$ai_latency)) AS latency FROM events WHERE event = '$ai_generation' AND ${since(d)} GROUP BY model ORDER BY cost DESC LIMIT 10`,
};

// ---------- shaping (pure) ----------

const num = (v: unknown) => {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
};
const col = (r: HogRows, name: string) => r.columns.indexOf(name);
const dayOf = (v: unknown) => String(v).slice(0, 10);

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

export function shapeCount(r: HogRows): number {
  return num(r.rows[0]?.[0]);
}

export function shapeDailyPeople(r: HogRows, days: number, today?: Date): DaySeries {
  const d = col(r, "day"), p = col(r, "people");
  return fillDays(r.rows.map((x) => ({ day: dayOf(x[d]), value: num(x[p]) })), days, (day) => ({ day, value: 0 }), today);
}

export function shapeAnalyses(r: HogRows, days: number, today?: Date): AnalysesPanel {
  const d = col(r, "day"), s = col(r, "started"), c = col(r, "completed"), f = col(r, "failed");
  const rows = r.rows.map((x) => ({ day: dayOf(x[d]), started: num(x[s]), completed: num(x[c]), failed: num(x[f]) }));
  const series = fillDays(rows, days, (day) => ({ day, started: 0, completed: 0, failed: 0 }), today);
  return { series: series.map(({ day, completed, failed }) => ({ day, completed, failed })), started: series.reduce((a, x) => a + x.started, 0), completed: series.reduce((a, x) => a + x.completed, 0), failed: series.reduce((a, x) => a + x.failed, 0) };
}

export function shapeSteps(r: HogRows): StepRow[] {
  const e = col(r, "event"), p = col(r, "people"), n = col(r, "events");
  const byEvent = new Map(r.rows.map((x) => [String(x[e]), { people: num(x[p]), events: num(x[n]) }]));
  // Fixed, product-order list; a step nobody has done yet shows as zero rather than vanishing.
  return STEP_EVENTS.map((event) => ({ event, label: STEP_LABEL[event] ?? event, people: byEvent.get(event)?.people ?? 0, events: byEvent.get(event)?.events ?? 0 }));
}

export function shapeTopOrgs(r: HogRows): TopOrgRow[] {
  const o = col(r, "org"), e = col(r, "events"), a = col(r, "analyses"), p = col(r, "people");
  return r.rows.map((x) => ({ id: String(x[o]), events: num(x[e]), analyses: num(x[a]), people: num(x[p]) }));
}

export function shapeEvents(r: HogRows): EventRow[] {
  const e = col(r, "event"), n = col(r, "events");
  return r.rows.map((x) => ({ event: String(x[e]), events: num(x[n]) }));
}

export function shapeAi(r: HogRows, days: number, today?: Date): AiPanel {
  const d = col(r, "day"), c = col(r, "cost"), n = col(r, "calls"), ti = col(r, "tokens_in"), to = col(r, "tokens_out");
  const rows = r.rows.map((x) => ({ day: dayOf(x[d]), value: num(x[c]), calls: num(x[n]), tin: num(x[ti]), tout: num(x[to]) }));
  const series = fillDays(rows, days, (day) => ({ day, value: 0, calls: 0, tin: 0, tout: 0 }), today);
  return { series: series.map(({ day, value }) => ({ day, value })), cost: series.reduce((a, x) => a + x.value, 0), calls: series.reduce((a, x) => a + x.calls, 0), tokensIn: series.reduce((a, x) => a + x.tin, 0), tokensOut: series.reduce((a, x) => a + x.tout, 0) };
}

export function shapeModels(r: HogRows): ModelRow[] {
  const m = col(r, "model"), n = col(r, "calls"), c = col(r, "cost"), l = col(r, "latency");
  return r.rows.map((x) => ({ model: x[m] ? String(x[m]) : "Unknown", calls: num(x[n]), cost: num(x[c]), latencySeconds: num(x[l]) }));
}

// ---------- loading ----------

async function panel<T>(fn: () => Promise<T>): Promise<Panel<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "This panel couldn't load." };
  }
}

export async function loadDashboard(days: Range, options: { fresh?: boolean } = {}): Promise<Dashboard> {
  const q = (sql: string) => runHogQL(sql, options);
  const [active, activeOrgs, dailyPeople, analyses, steps, topOrgs, events, ai, models] = await Promise.all([
    panel(async () => {
      const [day, week, month] = await Promise.all([q(queries.activePeople(1)), q(queries.activePeople(7)), q(queries.activePeople(30))]);
      return { day: shapeCount(day), week: shapeCount(week), month: shapeCount(month) };
    }),
    panel(async () => {
      const [week, month] = await Promise.all([q(queries.activeOrgs(7)), q(queries.activeOrgs(30))]);
      return { week: shapeCount(week), month: shapeCount(month) };
    }),
    panel(async () => shapeDailyPeople(await q(queries.dailyPeople(days)), days)),
    panel(async () => shapeAnalyses(await q(queries.analyses(days)), days)),
    panel(async () => shapeSteps(await q(queries.steps(days)))),
    panel(async () => shapeTopOrgs(await q(queries.topOrgs(days)))),
    panel(async () => shapeEvents(await q(queries.events(days)))),
    panel(async () => shapeAi(await q(queries.ai(days)), days)),
    panel(async () => shapeModels(await q(queries.models(days)))),
  ]);
  return { days, generatedAt: new Date().toISOString(), active, activeOrgs, dailyPeople, analyses, steps, topOrgs, events, ai, models };
}
