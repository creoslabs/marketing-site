import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Suspense } from "react";
import { PortfolioView } from "@/app/signal/overview/portfolio-view";
import { bucketsFor, resolveRange, type AttentionItem, type ClientRow, type Portfolio } from "@/lib/signal/portfolio";
import type { PortfolioData } from "@/lib/signal/portfolio-server";
import { SignalFrame } from "../signal-frame";

export const metadata: Metadata = { title: "All workspaces fixture", robots: { index: false, follow: false } };

const DAY = 86400000;

// All workspaces (the portfolio overview) on made-up figures, inside the real shell, with no session or database:
// /qa/workspaces?state=ready|empty. Development only: 404 in production.
export default async function WorkspacesFixture({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { state = "ready" } = await searchParams;
  const now = new Date();
  const range = resolveRange({}, now);
  const ago = (d: number) => new Date(now.getTime() - d * DAY).toISOString();

  const names: Array<[string, number, number, number, number, number, number, ClientRow["state"]]> = [
    ["Solace Skincare", 12, 3, 1, 2, 4, 1, "active"],
    ["Fall Capsule", 9, 0, 0, 1, 2, 0, "active"],
    ["Brightside Agency", 6, 2, 2, 0, 1, 12, "active"],
    ["Old Harbour Coffee", 3, 0, 0, 0, 0, 45, "inactive"],
    ["Meridian Travel", 0, 0, 0, 0, 0, -1, "not_started"],
  ];
  const clients: ClientRow[] =
    state === "empty"
      ? []
      : names.map(([name, analysed, needsAttention, tasksInProgress, awaitingReview, revisions, last, st], i) => ({ id: `c${i}`, name, logoUrl: null, analysed, revisions, needsAttention, tasksInProgress, awaitingReview, total: analysed, lastActivityAt: last < 0 ? null : ago(last), state: st }));

  const attention: AttentionItem[] =
    state === "empty"
      ? []
      : [
          { clientId: "c0", clientName: "Solace Skincare", logoUrl: null, kind: "revision", count: 3, priority: "high", text: "3 creatives need revision before launch", actionLabel: "Review them", query: { client: "c0", readiness: "revise" } },
          { clientId: "c2", clientName: "Brightside Agency", logoUrl: null, kind: "review", count: 2, priority: "normal", text: "2 creatives are waiting for human review", actionLabel: "Open the queue", query: { client: "c2", review: "ready_for_review" } },
          { clientId: "c3", clientName: "Old Harbour Coffee", logoUrl: null, kind: "inactive", count: 0, priority: "normal", text: "No activity for 45 days", actionLabel: "Open workspace", query: { client: "c3" } },
          { clientId: "c4", clientName: "Meridian Travel", logoUrl: null, kind: "not_started", count: 0, priority: "normal", text: "No creative analysed yet", actionLabel: "Analyse a creative", query: {} },
        ];

  const series = bucketsFor(range).map((b, i) => ({ start: b.start.toISOString(), label: b.label, analysed: state === "empty" ? 0 : (i * 3) % 5, revise: state === "empty" ? 0 : i % 3, revisions: state === "empty" ? 0 : i % 2, reviews: i < 3 ? null : i % 4 }));

  const portfolio: Portfolio = {
    range,
    kpis: { activeWorkspaces: { value: state === "empty" ? 0 : 3, previous: 2 }, analysed: { value: state === "empty" ? 0 : 30, previous: 24 }, revisions: { value: state === "empty" ? 0 : 7, previous: 7 }, needsAttention: state === "empty" ? 0 : 5, awaitingReview: state === "empty" ? 0 : 3, tasksInProgress: state === "empty" ? 0 : 3, totalAnalysed: state === "empty" ? 0 : 30 },
    clients,
    attention,
    weaknesses:
      state === "empty"
        ? { rows: [], basis: 0, earlierMethod: 0 }
        : {
            basis: 30,
            earlierMethod: 2,
            rows: [
              { name: "hook", label: "Opening message clarity", affected: 11, applicable: 28, clients: [{ id: "c0", name: "Solace Skincare", affected: 6, applicable: 12 }, { id: "c1", name: "Fall Capsule", affected: 5, applicable: 9 }], creatives: [{ id: "a1", title: "Spring serum 15s", clientId: "c0" }, { id: "a2", title: "Hero cutdown 6s", clientId: "c1" }] },
              { name: "legibility", label: "Text legibility", affected: 7, applicable: 30, clients: [{ id: "c2", name: "Brightside Agency", affected: 4, applicable: 6 }], creatives: [{ id: "a3", title: "Intro v2", clientId: "c2" }] },
            ],
          },
    series,
    revisionInsight: state === "empty" ? { pairs: 0, improved: 0, unchanged: 0, declined: 0, medianChange: null, medianOriginal: null, medianRevised: null, resolved: 0, persistent: 0, introduced: 0, excluded: 0 } : { pairs: 5, improved: 4, unchanged: 0, declined: 1, medianChange: 6, medianOriginal: 71, medianRevised: 77, resolved: 9, persistent: 6, introduced: 2, excluded: 1 },
    feed:
      state === "empty"
        ? []
        : [
            { id: "e1", at: ago(0), kind: "analysed", text: "Spring serum 15s v2 was analysed", clientId: "c0", clientName: "Solace Skincare", assetId: "a1", actor: "Alex Morgan" },
            { id: "e2", at: ago(1), kind: "review", text: "Hero cutdown 6s was approved for testing", clientId: "c1", clientName: "Fall Capsule", assetId: "a2", actor: "Priya Shah" },
            { id: "e3", at: ago(4), kind: "workspace", text: "Meridian Travel was created", clientId: "c4", clientName: "Meridian Travel", assetId: null, actor: "Alex Morgan" },
          ],
  };

  const data: PortfolioData = {
    portfolio,
    truncated: false,
    capacity: {
      allowance: { used: 42, limit: 100, unlimited: false, remaining: 58, resetsOn: new Date(now.getTime() + 20 * DAY).toISOString(), plan: "agency" },
      workspaces: { used: clients.length, limit: 10, canAdd: true },
      byClient: clients.slice(0, 4).map((c, i) => ({ clientId: c.id, name: c.name, used: [22, 12, 6, 2][i] })),
    },
    timings: { read: 0, aggregate: 0 },
  };

  return (
    <SignalFrame>
      <Suspense>
        <PortfolioView orgName="Northline Studio" data={data} range={range} now={now} billingHref="/workspace/billing" canCreate canAnalyse keep={new URLSearchParams()} />
      </Suspense>
    </SignalFrame>
  );
}
