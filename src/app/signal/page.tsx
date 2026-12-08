import type { Metadata } from "next";
import Link from "next/link";
import { LEGACY_METHODOLOGY_VERSION, METHODOLOGY_VERSION, MIN_PEERS_FOR_COMPARISON } from "./methodology";
import { getLibrary, getClients, getCriterionCoverage, getFailureThemes, medianOf } from "./live-data";
import { filterByClient, type Asset } from "./data";
import { LibraryGrid, type LibraryRow } from "./library-grid";
import { assetTitle, displayName } from "./presentation";
import { IntegrationPrompt } from "@/components/integrations/integration-prompt";
import { AppMain, Button, Card, PageHeader } from "@/components/app/ui";
import { Icon } from "@/components/app/icons";
import { getActiveOrg } from "@/lib/signal/org";
import { getClientScope } from "@/lib/signal/scope";
import { atLeast, can } from "@/lib/signal/roles";
import { isReviewStatus, reviewCan, type ReviewStatus } from "@/lib/signal/review";
import { checklistItems, getOnboarding, redirectToWelcomeIfNew } from "@/lib/signal/onboarding";
import { SetupChecklist } from "./setup-checklist";
import { weaknessSentence } from "@/lib/signal/dashboard";

export const metadata: Metadata = {
  title: "Creative library — Signal",
  robots: { index: false, follow: false },
};

// Older analyses stored these two as scored criteria; they are technical
// requirements now, so they don't appear as recurring weaknesses.
const NOT_A_WEAKNESS = new Set(["Aspect ratio", "Resolution"]);

export default async function LibraryPage(props: PageProps<"/signal">) {
  const { client: clientParam, issue: issueParam, readiness: readinessParam, review: reviewParam, classified: classifiedParam } = await props.searchParams;
  // A dashboard tile links here already filtered.
  const initial = {
    unclassified: classifiedParam === "no",
    readiness: readinessParam === "ready" || readinessParam === "minor" || readinessParam === "revise" ? readinessParam : undefined,
    review: reviewParam === "open" || (typeof reviewParam === "string" && isReviewStatus(reviewParam)) ? (reviewParam as ReviewStatus | "open") : undefined,
  } as const;
  const filter = await getClientScope(clientParam);
  await redirectToWelcomeIfNew();
  const issue = typeof issueParam === "string" && issueParam.length < 80 ? issueParam : null;

  // Independent reads, fetched together.
  const [live, clients, org, themes] = await Promise.all([getLibrary(filter.clientId ?? "all"), getClients(), getActiveOrg(), getFailureThemes(filter.clientId)]);
  const allAssets = live.assets;
  const canUpload = org ? can.upload(org.role) : true;
  const canExport = org ? can.share(org.role) : true;
  // Archived creative stays in the library (behind Show archived) but is not counted in its summaries.
  const inScopeAll = filterByClient(allAssets, filter.clientId);
  const inScope = inScopeAll.filter((a) => !a.archivedAt);

  // One insight, not a headline and a sidebar saying the same thing: the most
  // common weakness, out of the assets it applies to. "View them" filters the
  // library to exactly those assets.
  const topTheme = themes.find((t) => !NOT_A_WEAKNESS.has(t.name)) ?? null;
  const coverage = topTheme ? await getCriterionCoverage(topTheme.name, filter.clientId) : null;
  const affected = issue ? await getCriterionCoverage(issue, filter.clientId) : null;
  const assets: Asset[] = affected ? inScopeAll.filter((a) => affected.weakIds.includes(a.id)) : inScopeAll;

  const byId = new Map(allAssets.map((a) => [a.id, a]));
  const childCount = new Map<string, number>();
  for (const a of allAssets) if (a.revisionOf && byId.has(a.revisionOf)) childCount.set(a.revisionOf, (childCount.get(a.revisionOf) ?? 0) + 1);
  const rows: LibraryRow[] = assets.map((asset) => {
    const parent = asset.revisionOf ? byId.get(asset.revisionOf) : undefined;
    return {
      asset,
      revisionOf: parent ? { id: parent.id, title: assetTitle(parent), scoreDelta: Math.round(asset.score) - Math.round(parent.score) } : null,
      revisionCount: childCount.get(asset.id) ?? 0,
    };
  });

  const selectedClient = clients.find((c) => c.id === filter.key);
  const scopeLabel = selectedClient ? selectedClient.name : null;
  const onboarding = await getOnboarding();
  const items = onboarding ? checklistItems(onboarding) : [];
  const showChecklist = Boolean(org && onboarding && can.manageTeam(org.role) && onboarding.onboarded && !onboarding.dismissed && items.some((i) => !i.done));
  const analyseHref = filter.clientId ? `/signal/analyze?client=${encodeURIComponent(filter.clientId)}` : "/signal/analyze";

  if (allAssets.length === 0) {
    return (
      <AppMain>
        <PageHeader line1="Creative library" sub="Everything you analyse is kept here, with its history." />
        {showChecklist && <div style={{ maxWidth: 640 }}><SetupChecklist items={items} /></div>}
        <Card style={{ maxWidth: 520, padding: 32, gap: 14, alignItems: "flex-start" }}>
          <span style={{ width: 44, height: 44, borderRadius: "var(--ws-radius-sm)", background: "var(--ws-surface-header)", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <Icon name="upload" size={20} />
          </span>
          <span style={{ fontSize: 18, fontWeight: 700 }}>{live.isLive ? "Analyse your first creative" : "Signal isn’t connected to a database yet"}</span>
          <span style={{ fontSize: 14, color: "var(--ws-ink-60)", lineHeight: 1.5 }}>
            {live.isLive ? "Upload a video or static ad to see how ready it is, and what to change. Up to 500 MB per file." : "Results will show up here once it is."}
          </span>
          {live.isLive && canUpload && (
            <Button variant="primary" icon="upload" href={analyseHref}>
              Analyse creative
            </Button>
          )}
        </Card>
      </AppMain>
    );
  }

  // Medians only for comparable assets (same format) and only with enough of
  // them for a median to mean something.
  // A median means something only across like-for-like analyses: the same format
  // and the same scoring method. Placements and objectives still vary within a
  // library, so the figure is labelled with its sample and described as such.
  const cohort = (format: "video" | "static") => inScope.filter((a) => a.format === format && (a.methodologyVersion ?? LEGACY_METHODOLOGY_VERSION) === METHODOLOGY_VERSION);
  const medianFor = (format: "video" | "static") => {
    const scores = cohort(format).map((a) => a.score);
    return scores.length >= MIN_PEERS_FOR_COMPARISON ? String(medianOf(scores)) : "—";
  };
  const medianLabel = (format: "video" | "static") => {
    const n = cohort(format).length;
    return `Median ${format} readiness ${medianFor(format)} (${n} current-method analyses; placements vary)`;
  };
  const needsRevision = inScope.filter((a) => Math.round(a.score) < 70).length;
  const campaigns = [...new Set(assets.map((a) => a.campaign).filter((c): c is string => Boolean(c)))].sort((a, b) => a.localeCompare(b));
  const clientNames = Object.fromEntries(clients.map((c) => [c.id, c.name]));

  return (
    <AppMain>
      <PageHeader
        line1="Creative library"
        sub={[
          scopeLabel,
          creativeSummary(inScope),
          needsRevision > 0 ? `${needsRevision} need${needsRevision === 1 ? "s" : ""} revision` : "None need revision",
          medianFor("video") !== "—" ? medianLabel("video") : null,
          medianFor("static") !== "—" ? medianLabel("static") : null,
        ]
          .filter(Boolean)
          .join(" · ")}
        actions={
          <>
            {canUpload && (
              <Button variant="primary" icon="upload" href={analyseHref}>
                Analyse creative
              </Button>
            )}
          </>
        }
      />

      {showChecklist && <SetupChecklist items={items} />}

      {issue && affected ? (
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", padding: "12px 16px", borderRadius: "var(--ws-radius)", border: "1px solid var(--ws-amber)", background: "var(--ws-amber-tint)" }}>
          <span style={{ fontSize: 14 }}>
            Showing the {assets.length} creative{assets.length === 1 ? "" : "s"} where <b>{displayName(issue).toLowerCase()}</b> is weak.
          </span>
          <Link href="/signal" style={{ fontSize: 14, fontWeight: 600 }}>
            Show everything
          </Link>
        </div>
      ) : topTheme && coverage && coverage.weakIds.length >= 2 ? (
        <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap", padding: "14px 18px", borderRadius: "var(--ws-radius)", border: "1px solid var(--ws-hairline)", background: "var(--ws-surface)" }}>
          <Icon name="alert" size={18} style={{ color: "var(--ws-amber)" }} />
          <span style={{ flex: "1 1 320px", fontSize: 14, lineHeight: 1.5 }}>
            <b>{displayName(topTheme.name)}</b>: {weaknessSentence(displayName(topTheme.name), coverage.weakIds.length, coverage.applicable).replace(`${displayName(topTheme.name)}: `, "")} It is the most common weakness
            {selectedClient ? ` for ${selectedClient.name}` : ""}.
          </span>
          <Link href={`/signal?issue=${encodeURIComponent(topTheme.name)}`} style={{ fontSize: 14, fontWeight: 600 }}>
            View these creatives
          </Link>
        </div>
      ) : null}

      <IntegrationPrompt product="signal" />

      <LibraryGrid rows={rows} clientNames={clientNames} campaigns={campaigns} canExport={canExport} canUpload={canUpload} canEdit={org ? atLeast(org.role, "member") : true} canApprove={org ? reviewCan.approve(org.role) : true} initial={initial} />
    </AppMain>
  );
}

// "12 creatives" counts files; when some have been analysed more than once the
// number of analyses is given too, so the two are never confused.
function creativeSummary(assets: Asset[]): string {
  const creatives = new Set(assets.map((a) => a.contentHash || a.id)).size;
  const base = `${creatives} creative${creatives === 1 ? "" : "s"}`;
  return assets.length === creatives ? base : `${base} (${assets.length} analyses)`;
}
