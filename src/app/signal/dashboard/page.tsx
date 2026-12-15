import type { Metadata } from "next";
import { scoredOnly } from "@/lib/signal/completeness";
import { AppMain, Button, Card, PageHeader } from "@/components/app/ui";
import { getActiveOrg } from "@/lib/signal/org";
import { getClientScope } from "@/lib/signal/scope";
import { can } from "@/lib/signal/roles";
import { redirectToWelcomeIfNew } from "@/lib/signal/onboarding";
import { filterByClient } from "../data";
import { getClients, getLibrary, getWeaknessIndex, signPreviews } from "../live-data";
import { DASH_RECENT, uniqueCreatives } from "@/lib/signal/dashboard";
import { getUser, getDisplayName } from "@/lib/supabase/data";
import { DashboardView } from "./dashboard-view";
import { normaliseStatus } from "@/lib/signal/review";

export const metadata: Metadata = { title: "Overview — Signal", robots: { index: false, follow: false } };

export default async function OverviewPage(props: PageProps<"/signal/dashboard">) {
  const { client: clientParam } = await props.searchParams;
  const filter = await getClientScope(clientParam);
  await redirectToWelcomeIfNew();
  const [live, clients, org, weaknessIndex, user] = await Promise.all([getLibrary("none"), getClients(), getActiveOrg(), getWeaknessIndex(filter.clientId), getUser()]);
  const canUpload = org ? can.upload(org.role) : true;
  const inWorkspace = filterByClient(live.assets, filter.clientId);
  const assets = inWorkspace;
  const workspace = clients.find((c) => c.id === filter.key)?.name ?? null;
  const analyseHref = filter.clientId ? `/signal/analyze?client=${encodeURIComponent(filter.clientId)}` : "/signal/analyze";

  if (inWorkspace.length === 0) {
    return (
      <AppMain>
        <PageHeader eyebrow="Workspace" line1="Overview" sub={workspace ? `${workspace} has no assessed creative yet.` : "Nothing has been assessed yet."} />
        <Card style={{ maxWidth: 520, padding: 28, gap: 12, alignItems: "flex-start" }}>
          <span style={{ fontSize: 18, fontWeight: 700 }}>Analyse a creative to see its health here</span>
          <span style={{ fontSize: 14, color: "var(--ws-ink-60)", lineHeight: 1.5 }}>The overview summarises what has been assessed in this workspace: readiness, trends and recurring weaknesses. It appears once there is creative to summarise.</span>
          {canUpload && (
            <Button variant="primary" icon="upload" href={analyseHref}>
              Analyse creative
            </Button>
          )}
        </Card>
      </AppMain>
    );
  }

  // One weakness index for the dashboard, Insights and the library's ?issue= filter (live-data getWeaknessIndex): the count shown here is the
  // number of creatives "View these" opens. `name` is the label the library filters by.
  const weaknesses = weaknessIndex.slice(0, 5).map((w) => ({ name: w.label, label: w.label, weak: w.ids.length, applicable: w.applicable }));

  // Only the thumbnails the page shows (the recent and needs-attention lists) are prepared, not the whole library's.
  const shown = [...assets].filter((a) => !a.archivedAt).sort((a, b) => new Date(b.createdAtIso).getTime() - new Date(a.createdAtIso).getTime()).slice(0, DASH_RECENT).map((a) => a.id).concat(scoredOnly(uniqueCreatives(assets.filter((a) => !a.archivedAt))).filter((a) => normaliseStatus(a.reviewStatus) !== "analysis_complete" && Math.round(a.score) < 70).sort((a, b) => a.score - b.score).slice(0, 4).map((a) => a.id));
  const urls = await signPreviews(shown);
  const withPreviews = assets.map((a) => (urls.has(a.id) ? { ...a, assetUrl: urls.get(a.id) } : a));
  return (
    <AppMain>
      <DashboardView assets={withPreviews} weaknesses={weaknesses} firstName={user ? getDisplayName(user).split(" ")[0] : null} canUpload={canUpload} analyseHref={analyseHref} />
    </AppMain>
  );
}
