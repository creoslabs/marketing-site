import type { Metadata } from "next";
import { createAdminClient } from "@/lib/supabase/admin";
import { getActiveOrg } from "@/lib/signal/org";
import { getOrgEntitlements } from "@/lib/signal/entitlements-server";
import { getClientScope } from "@/lib/signal/scope";
import { buildCohorts, revisionResults, weeklyActivity, MIN_FOR_TREND, type InsightAsset } from "@/lib/signal/insights";
import { MIN_PEERS_FOR_COMPARISON } from "../methodology";
import { displayName } from "../presentation";
import { assetTitle } from "../presentation";
import { filterByClient } from "../data";
import { getLibrary, getRecurringPasses, getWeaknessIndex } from "../live-data";
import { strategicItems } from "@/lib/signal/strategic-insights";
import { scoredOnly } from "@/lib/signal/completeness";
import { InsightsScreen } from "./insights-screen";

export const metadata: Metadata = {
  title: "Insights — Signal",
  robots: { index: false, follow: false },
};

// What recurs in a client's creative and how it is changing, using only like-for-like
// comparisons. Every figure says how many analyses stand behind it, and anything that
// would compare scores made differently is explained instead of calculated.
export default async function InsightsPage(props: PageProps<"/signal/insights">) {
  const { client: clientParam } = await props.searchParams;
  const org = await getActiveOrg();
  const entitlements = org ? (await getOrgEntitlements(org.org.id)).entitlements : null;

  if (org && entitlements && !entitlements.advancedBenchmarking) return <InsightsScreen state="upgrade" />;

  const filter = await getClientScope(clientParam);
  const [live, weaknessIndex, strengths] = await Promise.all([getLibrary("none"), getWeaknessIndex(filter.clientId), getRecurringPasses(filter.clientId)]);
  const assets = filterByClient(live.assets, filter.clientId);

  // Only analyses that carry a score enter a median, a range, a trend or a revision delta (lib/signal/completeness.ts).
  const insightAssets: InsightAsset[] = scoredOnly(assets).map((a) => ({
    id: a.id,
    score: a.score,
    format: a.format,
    platform: a.platforms[0],
    placements: a.platforms,
    objective: a.objective,
    methodologyVersion: a.methodologyVersion,
    createdAtIso: a.createdAtIso,
    revisionOf: a.revisionOf,
  }));
  const cohorts = buildCohorts(insightAssets);
  const revisions = revisionResults(insightAssets);
  const activity = weeklyActivity(insightAssets, 8);
  const titleOf = new Map(assets.map((a) => [a.id, assetTitle(a)]));

  // How many recommendations the team has acted on, from what they marked. The number
  // still open isn't known without rebuilding every brief, so only what was marked is shown.
  let marked = { resolved: 0, inProgress: 0, dismissed: 0 };
  if (org && assets.length > 0) {
    const { data } = await createAdminClient().from("signal_assets").select("recommendation_status").in("id", assets.map((a) => a.id).slice(0, 1000));
    for (const row of (data ?? []) as { recommendation_status: Record<string, string> | null }[]) {
      for (const v of Object.values(row.recommendation_status ?? {})) {
        if (v === "resolved") marked.resolved++;
        else if (v === "in_progress") marked.inProgress++;
        else if (v === "dismissed") marked.dismissed++;
      }
    }
  }
  marked = { ...marked };

  return (
    <InsightsScreen
      state="ready"
      assetCount={assets.filter((a) => !a.archivedAt).length}
      strategic={strategicItems({ assets, weaknesses: weaknessIndex })}
      cohorts={cohorts}
      // The same weakness index as the dashboard and the library filter: a count here is the number of creatives its link opens.
      themes={weaknessIndex.filter((w) => w.ids.length >= 2).map((w) => ({ name: w.label, label: w.label, count: w.ids.length }))}
      strengths={strengths.map((t) => ({ name: t.name, label: displayName(t.name), count: t.count }))}
      revisions={revisions.map((r) => ({ id: r.id, title: titleOf.get(r.id) ?? "Revision", delta: r.delta, reason: r.reason }))}
      activity={activity}
      marked={marked}
      minPeers={MIN_PEERS_FOR_COMPARISON}
      minTrend={MIN_FOR_TREND}
    />
  );
}
