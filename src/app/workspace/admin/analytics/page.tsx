import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { requirePlatformAdmin } from "@/lib/platform-admin";
import { opaqueId } from "@/lib/analytics";
import { posthogQueryConfig, posthogQueryStatus } from "@/lib/posthog-query";
import { loadDashboard, parseRange } from "@/lib/analytics-dashboard";
import { AnalyticsScreen } from "./analytics-screen";
import { DashboardView, SetupNotice } from "./dashboard-view";

export const metadata: Metadata = {
  title: "Product analytics — Creos Labs admin",
  robots: { index: false, follow: false },
};

// Platform operator only, like the rest of Admin: anyone else gets the ordinary "not found" page.
export default async function AnalyticsPage(props: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const auth = await requirePlatformAdmin();
  if (!auth.ok) notFound();

  const sp = await props.searchParams;
  const days = parseRange(sp.range);
  const connected = posthogQueryConfig() !== null;

  let body;
  if (!connected) {
    body = <SetupNotice status={posthogQueryStatus()} />;
  } else {
    const data = await loadDashboard(days, { fresh: sp.fresh === "1" });
    // PostHog holds anonymised ids; match them to organisation names here, on the server, for the operator only.
    const orgNames: Record<string, string> = {};
    if (data.topOrgs.ok && data.topOrgs.data.length > 0) {
      const wanted = new Set(data.topOrgs.data.map((r) => r.id));
      const { data: orgs } = await createAdminClient().from("organisations").select("id, name").limit(2000).returns<{ id: string; name: string }[]>();
      for (const o of orgs ?? []) {
        const hashed = opaqueId(o.id);
        if (wanted.has(hashed)) orgNames[hashed] = o.name;
        else if (wanted.has(o.id)) orgNames[o.id] = o.name;
      }
    }
    body = <DashboardView data={data} orgNames={orgNames} days={days} base="/workspace/admin/analytics" />;
  }

  return <AnalyticsScreen>{body}</AnalyticsScreen>;
}
