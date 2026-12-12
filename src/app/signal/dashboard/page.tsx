import type { Metadata } from "next";
import { AppMain, Button, Card, PageHeader } from "@/components/app/ui";
import { getActiveOrg } from "@/lib/signal/org";
import { getClientScope } from "@/lib/signal/scope";
import { can } from "@/lib/signal/roles";
import { redirectToWelcomeIfNew } from "@/lib/signal/onboarding";
import { filterByClient } from "../data";
import { getClients, getCriterionCoverage, getFailureThemes, getLibrary, signPreviews } from "../live-data";
import { DASH_RECENT, uniqueCreatives } from "@/lib/signal/dashboard";
import { displayName } from "../presentation";
import { getUser, getDisplayName } from "@/lib/supabase/data";
import { DashboardView } from "./dashboard-view";
import { normaliseStatus } from "@/lib/signal/review";

export const metadata: Metadata = { title: "Overview — Signal", robots: { index: false, follow: false } };

// Older analyses stored these two as scored criteria; they are technical requirements now.
const NOT_A_WEAKNESS = new Set(["Aspect ratio", "Resolution"]);

export default async function OverviewPage(props: PageProps<"/signal/dashboard">) {
  const { client: clientParam } = await props.searchParams;
  const filter = await getClientScope(clientParam);
  await redirectToWelcomeIfNew();
  const [live, clients, org, themes, user] = await Promise.all([getLibrary("none"), getClients(), getActiveOrg(), getFailureThemes(filter.clientId), getUser()]);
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

  const weakThemes = themes.filter((t) => !NOT_A_WEAKNESS.has(t.name)).slice(0, 4);
  const coverage = await Promise.all(weakThemes.map((t) => getCriterionCoverage(t.name, filter.clientId)));
  const weaknesses = weakThemes.map((t, i) => ({ name: t.name, label: displayName(t.name), weak: coverage[i].weakIds.length, applicable: coverage[i].applicable })).filter((w) => w.weak > 0);

  // Only the thumbnails the page shows (the recent and needs-attention lists) are prepared, not the whole library's.
  const shown = [...assets].filter((a) => !a.archivedAt).sort((a, b) => new Date(b.createdAtIso).getTime() - new Date(a.createdAtIso).getTime()).slice(0, DASH_RECENT).map((a) => a.id).concat(uniqueCreatives(assets.filter((a) => !a.archivedAt)).filter((a) => normaliseStatus(a.reviewStatus) !== "analysis_complete" && a.score < 50).sort((a, b) => a.score - b.score).slice(0, 4).map((a) => a.id));
  const urls = await signPreviews(shown);
  const withPreviews = assets.map((a) => (urls.has(a.id) ? { ...a, assetUrl: urls.get(a.id) } : a));
  return (
    <AppMain>
      <DashboardView assets={withPreviews} weaknesses={weaknesses} firstName={user ? getDisplayName(user).split(" ")[0] : null} canUpload={canUpload} analyseHref={analyseHref} />
    </AppMain>
  );
}
