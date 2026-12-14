import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { AnalyticsScreen } from "@/app/workspace/admin/analytics/analytics-screen";
import { DashboardView, SetupNotice } from "@/app/workspace/admin/analytics/dashboard-view";
import { ADOPTION, parseRange, type Dashboard } from "@/lib/analytics-dashboard";
import { WorkspaceFrame } from "../workspace-frame";

export const metadata: Metadata = { title: "Analytics fixture", robots: { index: false, follow: false } };

const DAY = 86400000;
// Module-level so render stays pure.
const now = () => Date.now();

function sample(days: 7 | 30 | 90): Dashboard {
  const t = now();
  const day = (i: number) => new Date(t - (days - 1 - i) * DAY).toISOString().slice(0, 10);
  const dayStatus = (i: number) => (i === days - 1 ? ("partial" as const) : i < 3 ? ("unavailable" as const) : ("ok" as const));
  return {
    days,
    generatedAt: new Date(t).toISOString(),
    dataAt: new Date(t - 2 * 60000).toISOString(),
    trackingStart: day(3),
    active: { ok: true, data: { day: 14, week: 38, month: 91 } },
    activeOrgs: { ok: true, data: { week: 9, month: 17 } },
    dailyPeople: { ok: true, data: Array.from({ length: days }, (_, i) => ({ day: day(i), value: i < 3 ? 0 : 8 + ((i * 7) % 14), status: dayStatus(i) })) },
    analyses: { ok: true, data: { started: 212, completed: 197, failed: 9, series: Array.from({ length: days }, (_, i) => ({ day: day(i), completed: i < 3 ? 0 : 3 + ((i * 5) % 9), failed: i % 6 === 0 && i > 3 ? 1 : 0, status: dayStatus(i) })) } },
    adoption: { ok: true, data: ADOPTION.map((a, i) => ({ event: a.event, label: a.label, area: a.area, people: Math.max(0, 40 - i * 2), events: Math.max(0, 300 - i * 17) })) },
    topOrgs: { ok: true, data: [{ id: "h1", events: 1840, analyses: 61, people: 7, lastSeen: new Date(t - 3600000).toISOString(), features: [{ event: "report_viewed", label: "Reports viewed", count: 320 }] }, { id: "h2", events: 1210, analyses: 38, people: 5, lastSeen: new Date(t - 5 * 3600000).toISOString(), features: [] }] },
    events: { ok: true, data: [{ event: "$pageview", events: 9400 }, { event: "report_viewed", events: 1210 }] },
    ai: { ok: true, data: { cost: 38.42, calls: 1408, tokensIn: 9_800_000, tokensOut: 1_240_000, series: Array.from({ length: days }, (_, i) => ({ day: day(i), value: i < 3 ? 0 : 0.8 + ((i * 3) % 7) / 4, status: dayStatus(i) })) } },
    models: { ok: true, data: [{ model: "claude-sonnet-5-5", calls: 1100, cost: 31.2, latencySeconds: 6.4 }, { model: "claude-haiku-5-5", calls: 308, cost: 7.22, latencySeconds: 2.1 }] },
  };
}

// Product analytics on made-up numbers in the workspace palette, with no PostHog: /qa/analytics?range=7|30|90&state=ready|setup|failed.
// Development only: 404 in production.
export default async function AnalyticsFixture({ searchParams }: { searchParams: Promise<{ range?: string; state?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { range, state = "ready" } = await searchParams;
  const days = parseRange(range);
  const data = sample(days);
  const failed = state === "failed" ? { ...data, analyses: { ok: false as const, error: "PostHog took too long to answer." } } : data;
  return (
    <WorkspaceFrame>
      <AnalyticsScreen adminBase="/qa/admin" analyticsBase="/qa/analytics">
        {state === "setup" ? <SetupNotice status={{ key: "missing", projectId: "ok" }} /> : <DashboardView data={failed} orgNames={{ h1: "Northline Studio", h2: "Brightside Agency" }} days={days} base="/qa/analytics" />}
      </AnalyticsScreen>
    </WorkspaceFrame>
  );
}
