import type { Metadata } from "next";
import { AppMain, Button, Card, PageHeader } from "@/components/app/ui";
import { getActiveOrg } from "@/lib/signal/org";
import { getClientScope } from "@/lib/signal/scope";
import { can } from "@/lib/signal/roles";
import { redirectToWelcomeIfNew } from "@/lib/signal/onboarding";
import { filterByClient } from "../data";
import { getClients, getCriterionCoverage, getFailureThemes, getLibrary, getPendingCount, signPreviews } from "../live-data";
import { DASH_RECENT, uniqueCreatives } from "@/lib/signal/dashboard";
import { displayName } from "../presentation";
import { DashboardView } from "./dashboard-view";

export const metadata: Metadata = { title: "Overview — Signal", robots: { index: false, follow: false } };

// Older analyses stored these two as scored criteria; they are technical requirements now.
const NOT_A_WEAKNESS = new Set(["Aspect ratio", "Resolution"]);

// The time of this request, read in one place (a server component must not call the clock inside render logic directly).
const requestTime = () => Date.now();

export default async function OverviewPage(props: PageProps<"/signal/dashboard">) {
  const { client: clientParam, range: rangeParam, campaign: campaignParam } = await props.searchParams;
  const filter = await getClientScope(clientParam);
  await redirectToWelcomeIfNew();
  const [live, clients, org, pending, themes] = await Promise.all([getLibrary("none"), getClients(), getActiveOrg(), getPendingCount(filter.clientId), getFailureThemes(filter.clientId)]);
  const canUpload = org ? can.upload(org.role) : true;
  const inWorkspace = filterByClient(live.assets, filter.clientId);
  // Date and campaign filters apply to everything on the page except the workspace-wide weakness counts, which say so.
  const range = rangeParam === "30" || rangeParam === "90" ? rangeParam : "all";
  const campaign = typeof campaignParam === "string" && campaignParam ? campaignParam.slice(0, 80) : null;
  const campaigns = [...new Set(inWorkspace.map((a) => a.campaign).filter((c): c is string => Boolean(c)))].sort((a, b) => a.localeCompare(b));
  const cutoff = range === "all" ? 0 : requestTime() - Number(range) * 86_400_000;
  const assets = inWorkspace.filter((a) => (!cutoff || new Date(a.createdAtIso).getTime() >= cutoff) && (!campaign || a.campaign === campaign));
  const filtered = range !== "all" || campaign !== null;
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
  const shown = [...assets].filter((a) => !a.archivedAt).sort((a, b) => new Date(b.createdAtIso).getTime() - new Date(a.createdAtIso).getTime()).slice(0, DASH_RECENT).map((a) => a.id).concat(uniqueCreatives(assets.filter((a) => !a.archivedAt)).filter((a) => (a.reviewStatus ?? "assessment_complete") === "revision_required" || a.score < 50).sort((a, b) => a.score - b.score).slice(0, 4).map((a) => a.id));
  const urls = await signPreviews(shown);
  const withPreviews = assets.map((a) => (urls.has(a.id) ? { ...a, assetUrl: urls.get(a.id) } : a));
  return (
    <AppMain>
      <DashboardView assets={withPreviews} weaknesses={weaknesses} pending={pending} workspace={workspace} filters={{ range, campaign, campaigns }} filtered={filtered} />
    </AppMain>
  );
}
