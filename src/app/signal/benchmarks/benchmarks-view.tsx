import { filterByClient, type Asset } from "../data";
import { MIN_PEERS_FOR_COMPARISON, PLACEMENTS_SINCE, versionAtLeast } from "../methodology";
import { getClientScope } from "@/lib/signal/scope";
import { scoredOnly, type Scored } from "@/lib/signal/completeness";
import { getLibrary, getClients, comparableByMethod, medianOf, computeScorePointTrend, getFailureThemes, getRecurringPasses, getFailureStreaks } from "../live-data";
import { BenchmarksScreen } from "./benchmarks-screen";

// assets arrives most-recent-first (getLibrary orders by created_at desc),
// which is exactly the order computeScorePointTrend needs. Grouped by each
// asset's primary platform (platforms[0]): an asset targeting more than
// one platform is only counted once here, under its primary.
function platformMediansFor(assets: Scored<Asset>[]) {
  // A placement's median reads only scores that belong to that placement: an analysis of that placement alone, or one made before
  // 2.3.0 (whose stored score is its first placement's). From 2.3.0 a score of several placements is their average, so it belongs to
  // none of them and is left out here.
  const own = assets.filter((a) => a.platforms.length === 1 || !versionAtLeast(a.methodologyVersion ?? null, PLACEMENTS_SINCE));
  const platforms = [...new Set(own.map((a) => a.platforms[0]))];
  // A median of one or two assets is just those assets, so a platform needs
  // enough of them before it gets one.
  return platforms
    .map((platform) => ({
      platform,
      count: own.filter((a) => a.platforms[0] === platform).length,
      median: medianOf(own.filter((a) => a.platforms[0] === platform).map((a) => a.score)),
    }))
    .filter((p) => p.count >= MIN_PEERS_FOR_COMPARISON)
    .map(({ platform, median }) => ({ platform, median }));
}

export async function BenchmarksView(props: PageProps<"/signal/benchmarks">) {
  const { client: clientParam } = await props.searchParams;
  const filter = await getClientScope(clientParam);
  // Everything here is measured within the chosen client, so one client's
  // scores never sit in another's median.
  const [live, clients, failureThemes, recurringPasses, failureStreaks] = await Promise.all([
    getLibrary("none"),
    getClients(),
    getFailureThemes(filter.clientId),
    getRecurringPasses(filter.clientId),
    getFailureStreaks(filter.clientId),
  ]);
  const everyAsset = live.assets;
  // Scores from different scoring methods are never blended: this view summarises the newest method with enough analyses.
  // Only analyses that carry a score (lib/signal/completeness.ts).
  const assets = comparableByMethod(scoredOnly(filterByClient(everyAsset, filter.clientId)));
  const selectedClient = clients.find((c) => c.id === filter.key);
  const staticAssets = assets.filter((a) => a.format === "static");
  const videoAssets = assets.filter((a) => a.format === "video");
  const medians = {
    static: medianOf(staticAssets.map((a) => a.score)),
    video: medianOf(videoAssets.map((a) => a.score)),
  };
  const trends = {
    static: computeScorePointTrend(staticAssets.map((a) => a.score)),
    video: computeScorePointTrend(videoAssets.map((a) => a.score)),
  };

  return (
    <BenchmarksScreen
      context={selectedClient ? selectedClient.name : filter.key === "none" ? "No client" : clients.length > 0 ? "All clients" : null}
      formats={[
        { title: "Static", format: "static", assets: staticAssets, median: medians.static, platformMedians: platformMediansFor(staticAssets), trend: trends.static },
        { title: "Video", format: "video", assets: videoAssets, median: medians.video, platformMedians: platformMediansFor(videoAssets), trend: trends.video },
      ]}
      failureThemes={failureThemes}
      recurringPasses={recurringPasses}
      failureStreaks={failureStreaks}
    />
  );
}
