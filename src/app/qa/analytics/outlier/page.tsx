import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { AnalyticsScreen } from "@/app/workspace/admin/analytics/analytics-screen";
import { SetupNotice } from "@/app/workspace/admin/analytics/dashboard-view";
import { OutlierDashboardView } from "@/app/workspace/admin/analytics/outlier-view";
import { parseRange } from "@/lib/analytics-dashboard";
import { OUTLIER_ACTIONS, causeLabel, screenLabel, taskLabel, type OutlierDashboard } from "@/lib/analytics-outlier";
import { WorkspaceFrame } from "../../workspace-frame";

export const metadata: Metadata = { title: "Outlier analytics fixture", robots: { index: false, follow: false } };

const DAY = 86400000;
// Module-level so render stays pure.
const now = () => Date.now();

function sample(days: 7 | 30 | 90): OutlierDashboard {
  const t = now();
  const day = (i: number) => new Date(t - (days - 1 - i) * DAY).toISOString().slice(0, 10);
  const dayStatus = (i: number) => (i === days - 1 ? ("partial" as const) : i < 3 ? ("unavailable" as const) : ("ok" as const));
  const screens = ["feed", "video", "", "creators", "trends", "favourites", "progress", "repurpose"];
  return {
    days,
    generatedAt: new Date(t).toISOString(),
    dataAt: new Date(t - 2 * 60000).toISOString(),
    trackingStart: day(3),
    active: { ok: true, data: { day: 6, week: 19, month: 44 } },
    activeOrgs: { ok: true, data: { week: 5, month: 11 } },
    dailyPeople: { ok: true, data: Array.from({ length: days }, (_, i) => ({ day: day(i), value: i < 3 ? 0 : 3 + ((i * 5) % 9), status: dayStatus(i) })) },
    screens: { ok: true, data: screens.map((s, i) => ({ screen: s, label: screenLabel(s), views: Math.max(12, 1400 - i * 170), people: Math.max(2, 40 - i * 4) })) },
    actions: { ok: true, data: OUTLIER_ACTIONS.map((a, i) => ({ ...a, people: [14, 22, 6, 9, 0, 8, 7][i] ?? 0, events: [37, 164, 21, 58, 0, 21, 23][i] ?? 0 })) },
    topOrgs: { ok: true, data: [{ id: "h1", events: 920, creators: 14, scripts: 22, pulls: 61, people: 4, lastSeen: new Date(t - 2 * 3600000).toISOString() }, { id: "h2", events: 410, creators: 6, scripts: 3, pulls: 24, people: 2, lastSeen: new Date(t - 26 * 3600000).toISOString() }, { id: "h9", events: 88, creators: 2, scripts: 0, pulls: 7, people: 1, lastSeen: null }] },
    work: {
      ok: true,
      data: {
        start: day(Math.max(3, days - 12)),
        pulls: { completed: 92, failed: 5, scheduled: 71, newPosts: 418, series: Array.from({ length: days }, (_, i) => ({ day: day(i), completed: i < Math.max(3, days - 12) ? 0 : 5 + ((i * 3) % 6), failed: i % 5 === 0 ? 1 : 0, status: i < Math.max(3, days - 12) ? ("unavailable" as const) : dayStatus(i) })) },
        analyses: { completed: 64, failed: 3, auto: 41, series: Array.from({ length: days }, (_, i) => ({ day: day(i), completed: i < Math.max(3, days - 12) ? 0 : 3 + ((i * 5) % 5), failed: i % 7 === 0 ? 1 : 0, status: i < Math.max(3, days - 12) ? ("unavailable" as const) : dayStatus(i) })) },
      },
    },
    failures: { ok: true, data: [{ kind: "pull", cause: "token", label: causeLabel("token"), count: 3 }, { kind: "analysis", cause: "no_video", label: causeLabel("no_video"), count: 2 }, { kind: "pull", cause: "other", label: causeLabel("other"), count: 2 }, { kind: "analysis", cause: "model", label: causeLabel("model"), count: 1 }] },
    ai: { ok: true, data: { cost: 6.81, calls: 212, tokensIn: 1_420_000, tokensOut: 186_000, series: Array.from({ length: days }, (_, i) => ({ day: day(i), value: i < 3 ? 0 : 0.1 + ((i * 3) % 7) / 20, status: dayStatus(i) })) } },
    aiTasks: { ok: true, data: [{ task: "outlier_structure_analysis", label: taskLabel("outlier_structure_analysis"), model: "claude-sonnet-5", calls: 154, cost: 4.62, latencySeconds: 9.3 }, { task: "outlier_repurpose", label: taskLabel("outlier_repurpose"), model: "claude-sonnet-5", calls: 58, cost: 2.19, latencySeconds: 7.8 }] },
  };
}

// Outlier analytics on made-up numbers, with no PostHog: /qa/analytics/outlier?range=7|30|90&state=ready|setup|failed|empty.
// Development only: 404 in production.
export default async function OutlierAnalyticsFixture({ searchParams }: { searchParams: Promise<{ range?: string; state?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { range, state = "ready" } = await searchParams;
  const days = parseRange(range);
  let data = sample(days);
  if (state === "failed") data = { ...data, screens: { ok: false, error: "PostHog took too long to answer." }, failures: { ok: false, error: "PostHog took too long to answer." } };
  if (state === "empty") data = { ...data, screens: { ok: true, data: [] }, topOrgs: { ok: true, data: [] }, actions: { ok: true, data: OUTLIER_ACTIONS.map((a) => ({ ...a, people: 0, events: 0 })) }, aiTasks: { ok: true, data: [] }, work: { ok: true, data: { start: null, pulls: { series: [], completed: 0, failed: 0, scheduled: 0, newPosts: 0 }, analyses: { series: [], completed: 0, failed: 0, auto: 0 } } }, failures: { ok: true, data: [] } };
  return (
    <WorkspaceFrame>
      <AnalyticsScreen adminBase="/qa/admin" analyticsBase="/qa/analytics" product="outlier">
        {state === "setup" ? <SetupNotice status={{ key: "missing", projectId: "ok" }} /> : <OutlierDashboardView data={data} orgNames={{ h1: "Northline Studio", h2: "Brightside Agency" }} days={days} base="/qa/analytics/outlier" />}
      </AnalyticsScreen>
    </WorkspaceFrame>
  );
}
