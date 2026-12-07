import type { Metadata } from "next";
import Link from "next/link";
import { MIN_PEERS_FOR_COMPARISON } from "./methodology";
import { getLibrary, getClients, getCriterionCoverage, getFailureThemes, medianOf } from "./live-data";
import { filterByClient, type Asset } from "./data";
import { LibraryGrid, type LibraryRow } from "./library-grid";
import { displayName, readableTitle } from "./presentation";
import { IntegrationPrompt } from "@/components/integrations/integration-prompt";
import { AppMain, Button, Card, PageHeader } from "@/components/app/ui";
import { Icon } from "@/components/app/icons";
import { getActiveOrg } from "@/lib/signal/org";
import { getClientScope } from "@/lib/signal/scope";
import { can } from "@/lib/signal/roles";

export const metadata: Metadata = {
  title: "Creative library — Signal",
  robots: { index: false, follow: false },
};

// Module-level so render stays pure.
const nowMs = () => Date.now();

// Older analyses stored these two as scored criteria; they are technical
// requirements now, so they don't appear as recurring weaknesses.
const NOT_A_WEAKNESS = new Set(["Aspect ratio", "Resolution"]);

function Summary({ items }: { items: { label: string; value: string; hint?: string }[] }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 0, border: "1px solid var(--ws-hairline)", borderRadius: "var(--ws-radius)", background: "var(--ws-surface)", overflow: "hidden" }}>
      {items.map((i, n) => (
        <div key={i.label} style={{ padding: "14px 18px", borderLeft: n === 0 ? "none" : "1px solid var(--ws-hairline)", display: "flex", flexDirection: "column", gap: 2 }}>
          <span style={{ fontSize: 13, color: "var(--ws-ink-60)" }}>{i.label}</span>
          <span style={{ fontSize: 24, fontWeight: 800, letterSpacing: "-0.02em" }}>{i.value}</span>
          {i.hint && <span style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>{i.hint}</span>}
        </div>
      ))}
    </div>
  );
}

export default async function LibraryPage(props: PageProps<"/signal">) {
  const { client: clientParam, issue: issueParam } = await props.searchParams;
  const filter = await getClientScope(clientParam);
  const issue = typeof issueParam === "string" && issueParam.length < 80 ? issueParam : null;

  // Independent reads, fetched together.
  const [live, clients, org, themes] = await Promise.all([getLibrary(), getClients(), getActiveOrg(), getFailureThemes(filter.clientId)]);
  const allAssets = live.assets;
  const canUpload = org ? can.upload(org.role) : true;
  const canExport = org ? can.share(org.role) : true;
  const inScope = filterByClient(allAssets, filter.clientId);

  // One insight, not a headline and a sidebar saying the same thing: the most
  // common weakness, out of the assets it applies to. "View them" filters the
  // library to exactly those assets.
  const topTheme = themes.find((t) => !NOT_A_WEAKNESS.has(t.name)) ?? null;
  const coverage = topTheme ? await getCriterionCoverage(topTheme.name, filter.clientId) : null;
  const affected = issue ? await getCriterionCoverage(issue, filter.clientId) : null;
  const assets: Asset[] = affected ? inScope.filter((a) => affected.weakIds.includes(a.id)) : inScope;

  const byId = new Map(allAssets.map((a) => [a.id, a]));
  const childCount = new Map<string, number>();
  for (const a of allAssets) if (a.revisionOf && byId.has(a.revisionOf)) childCount.set(a.revisionOf, (childCount.get(a.revisionOf) ?? 0) + 1);
  const rows: LibraryRow[] = assets.map((asset) => {
    const parent = asset.revisionOf ? byId.get(asset.revisionOf) : undefined;
    return {
      asset,
      revisionOf: parent ? { id: parent.id, title: readableTitle(parent.filename), scoreDelta: Math.round(asset.score) - Math.round(parent.score) } : null,
      revisionCount: childCount.get(asset.id) ?? 0,
    };
  });

  const selectedClient = clients.find((c) => c.id === filter.key);
  const scopeLabel = selectedClient ? selectedClient.name : filter.key === "none" ? "No client" : clients.length > 0 ? "All clients" : null;
  const analyseHref = filter.clientId ? `/signal/analyze?client=${encodeURIComponent(filter.clientId)}` : "/signal/analyze";

  if (allAssets.length === 0) {
    return (
      <AppMain>
        <PageHeader line1="Creative library" sub="Everything you analyse is kept here, with its history." />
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
  const medianFor = (format: "video" | "static") => {
    const scores = inScope.filter((a) => a.format === format).map((a) => a.score);
    return scores.length >= MIN_PEERS_FOR_COMPARISON ? String(medianOf(scores)) : "—";
  };
  const needsRevision = inScope.filter((a) => Math.round(a.score) < 70).length;
  const oneWeekAgo = nowMs() - 7 * 24 * 60 * 60 * 1000;
  const thisWeek = inScope.filter((a) => new Date(a.createdAtIso).getTime() >= oneWeekAgo).length;
  const campaigns = [...new Set(assets.map((a) => a.campaign).filter((c): c is string => Boolean(c)))].sort((a, b) => a.localeCompare(b));
  const clientNames = Object.fromEntries(clients.map((c) => [c.id, c.name]));
  const orgName = org?.org.name;

  return (
    <AppMain>
      <PageHeader
        line1="Creative library"
        sub={[orgName, scopeLabel, `${inScope.length} creative${inScope.length === 1 ? "" : "s"} analysed`].filter(Boolean).join(" · ")}
        actions={
          <>
            <Button variant="ghost" href="/signal/compare">
              Compare
            </Button>
            {canUpload && (
              <Button variant="primary" icon="upload" href={analyseHref}>
                Analyse creative
              </Button>
            )}
          </>
        }
      />

      <Summary
        items={[
          { label: "Creatives analysed", value: String(inScope.length), hint: `${thisWeek} this week` },
          { label: "Median readiness, video", value: medianFor("video"), hint: `Needs ${MIN_PEERS_FOR_COMPARISON}+ videos` },
          { label: "Median readiness, static", value: medianFor("static"), hint: `Needs ${MIN_PEERS_FOR_COMPARISON}+ statics` },
          { label: "Needing revision", value: String(needsRevision), hint: "Readiness under 70" },
        ]}
      />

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
            <b>{displayName(topTheme.name)}</b> is weak in {coverage.weakIds.length} of {coverage.applicable} creatives it was assessed on. It is the most common weakness
            {selectedClient ? ` for ${selectedClient.name}` : ""}.
          </span>
          <Link href={`/signal?issue=${encodeURIComponent(topTheme.name)}`} style={{ fontSize: 14, fontWeight: 600 }}>
            View these creatives
          </Link>
          <Link href="/signal/benchmarks" style={{ fontSize: 14, color: "var(--ws-ink-60)" }}>
            All recurring issues
          </Link>
        </div>
      ) : null}

      <IntegrationPrompt product="signal" />

      <LibraryGrid rows={rows} clientNames={clientNames} campaigns={campaigns} canExport={canExport} canUpload={canUpload} />
    </AppMain>
  );
}
