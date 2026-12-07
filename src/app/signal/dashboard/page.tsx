import type { Metadata } from "next";
import { AppMain, Button, Card, PageHeader } from "@/components/app/ui";
import { getActiveOrg } from "@/lib/signal/org";
import { getClientScope } from "@/lib/signal/scope";
import { can } from "@/lib/signal/roles";
import { redirectToWelcomeIfNew } from "@/lib/signal/onboarding";
import { filterByClient } from "../data";
import { getClients, getCriterionCoverage, getFailureThemes, getLibrary, getPendingCount } from "../live-data";
import { displayName } from "../presentation";
import { DashboardView } from "./dashboard-view";

export const metadata: Metadata = { title: "Overview — Signal", robots: { index: false, follow: false } };

// Older analyses stored these two as scored criteria; they are technical requirements now.
const NOT_A_WEAKNESS = new Set(["Aspect ratio", "Resolution"]);

export default async function OverviewPage(props: PageProps<"/signal/dashboard">) {
  const { client: clientParam } = await props.searchParams;
  const filter = await getClientScope(clientParam);
  await redirectToWelcomeIfNew();
  const [live, clients, org, pending, themes] = await Promise.all([getLibrary(), getClients(), getActiveOrg(), getPendingCount(filter.clientId), getFailureThemes(filter.clientId)]);
  const canUpload = org ? can.upload(org.role) : true;
  const assets = filterByClient(live.assets, filter.clientId);
  const workspace = clients.find((c) => c.id === filter.key)?.name ?? null;
  const analyseHref = filter.clientId ? `/signal/analyze?client=${encodeURIComponent(filter.clientId)}` : "/signal/analyze";

  if (assets.length === 0) {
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

  const weakThemes = themes.filter((t) => !NOT_A_WEAKNESS.has(t.name)).slice(0, 4);
  const coverage = await Promise.all(weakThemes.map((t) => getCriterionCoverage(t.name, filter.clientId)));
  const weaknesses = weakThemes.map((t, i) => ({ name: t.name, label: displayName(t.name), weak: coverage[i].weakIds.length, applicable: coverage[i].applicable })).filter((w) => w.weak > 0);

  return (
    <AppMain>
      <DashboardView assets={assets} weaknesses={weaknesses} pending={pending} workspace={workspace} />
    </AppMain>
  );
}
