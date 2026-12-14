import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { requirePlatformAdmin } from "@/lib/platform-admin";
import { opaqueId } from "@/lib/analytics";
import { posthogQueryConfig, posthogQueryStatus } from "@/lib/posthog-query";
import { parseRange } from "@/lib/analytics-dashboard";
import { loadOutlierDashboard } from "@/lib/analytics-outlier";
import { AnalyticsScreen } from "../analytics-screen";
import { SetupNotice } from "../dashboard-view";
import { OutlierDashboardView } from "../outlier-view";

export const metadata: Metadata = {
  title: "Outlier analytics — Creos Labs admin",
  robots: { index: false, follow: false },
};

// Platform operator only, like the rest of Admin: anyone else gets the ordinary "not found" page.
export default async function OutlierAnalyticsPage(props: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const auth = await requirePlatformAdmin();
  if (!auth.ok) notFound();

  const sp = await props.searchParams;
  const days = parseRange(sp.range);

  let body;
  if (posthogQueryConfig() === null) {
    body = <SetupNotice status={posthogQueryStatus()} />;
  } else {
    const data = await loadOutlierDashboard(days, { fresh: sp.fresh === "1" });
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
    body = <OutlierDashboardView data={data} orgNames={orgNames} days={days} base="/workspace/admin/analytics/outlier" />;
  }

  return <AnalyticsScreen product="outlier">{body}</AnalyticsScreen>;
}
