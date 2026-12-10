import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { InsightsScreen } from "@/app/signal/insights/insights-screen";
import { SignalFrame } from "../signal-frame";

export const metadata: Metadata = { title: "Insights fixture", robots: { index: false, follow: false } };

// Insights on made-up figures, inside the real shell, with no session or database: /qa/insights?state=ready|sparse|empty|upgrade.
// Development only: 404 in production.
export default async function InsightsFixture({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { state = "ready" } = await searchParams;
  return (
    <SignalFrame>
      {state === "upgrade" ? (
        <InsightsScreen state="upgrade" />
      ) : (
        <InsightsScreen
          state="ready"
          assetCount={state === "empty" ? 0 : state === "sparse" ? 3 : 24}
          cohorts={
            state === "empty"
              ? []
              : state === "sparse"
                ? [{ key: "a", label: "Video · YouTube In-Stream · General best practices · Method 2.2.0", n: 3, median: null, range: null, trend: null }]
                : [
                    { key: "a", label: "Video · YouTube In-Stream · General best practices · Method 2.2.0", n: 14, median: 78, range: [52, 91], trend: 4 },
                    { key: "b", label: "Video · Meta Reels · Conversions · Method 2.2.0", n: 7, median: 71, range: [48, 88], trend: -3 },
                    { key: "c", label: "Static · Meta Feed · General best practices · Method 2.2.0", n: 3, median: null, range: null, trend: null },
                  ]
          }
          themes={state === "ready" ? [{ name: "hook", label: "Opening message clarity", count: 9 }, { name: "legibility", label: "Text legibility", count: 6 }, { name: "pace", label: "Editing pace", count: 4 }] : []}
          strengths={state === "ready" ? [{ name: "safe", label: "Placement safe zones", count: 18 }, { name: "sound", label: "Sound-off experience", count: 15 }] : []}
          revisions={state === "ready" ? [{ id: "r1", title: "Solace · Spring serum 15s v2", delta: 5, reason: null }, { id: "r2", title: "Fall capsule · Hero v2", delta: -2, reason: null }, { id: "r3", title: "Brightside · Intro v2", delta: null, reason: "Scored under a different method" }] : []}
          activity={[2, 0, 3, 5, 4, 6, 3, 1].map((count, i) => ({ weekStart: `2026-1${i < 2 ? 0 : 1}-${String(i * 3 + 1).padStart(2, "0")}`, count: state === "ready" ? count : 0 }))}
          marked={state === "ready" ? { resolved: 12, inProgress: 5, dismissed: 3 } : { resolved: 0, inProgress: 0, dismissed: 0 }}
          minPeers={5}
          minTrend={6}
        />
      )}
    </SignalFrame>
  );
}
