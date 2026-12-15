import type { Metadata } from "next";
import { getActiveOrg } from "@/lib/signal/org";
import { getOrgEntitlements } from "@/lib/signal/entitlements-server";
import { InsightsScreen } from "../insights/insights-screen";
import { BenchmarksView } from "./benchmarks-view";

export const metadata: Metadata = {
  title: "Benchmarks — Signal",
  robots: { index: false, follow: false },
};

// Benchmarks: how this client's creative compares with itself over time, like for like. Linked from Insights. It used to redirect to the
// library, which made the Insights "Benchmarks" button look broken. Gated by the same plan feature as Insights.
export default async function BenchmarksPage(props: PageProps<"/signal/benchmarks">) {
  const org = await getActiveOrg();
  const entitlements = org ? (await getOrgEntitlements(org.org.id)).entitlements : null;
  if (org && entitlements && !entitlements.advancedBenchmarking) return <InsightsScreen state="upgrade" />;
  return <BenchmarksView {...props} />;
}
