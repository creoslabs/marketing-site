import type { Metadata } from "next";
import Link from "next/link";
import { MIN_PEERS_FOR_COMPARISON } from "./methodology";
import { getLibrary, getClients, medianOf, peersOf, percentileWithin, getFailureThemes } from "./live-data";
import { filterByClient, parseClientFilter } from "./data";
import { LibraryGrid } from "./library-grid";
import { ClientTabs } from "./client-tabs";
import { IntegrationPrompt } from "@/components/integrations/integration-prompt";
import { AppMain, Button, PageHeader, Mono, appStyles as s } from "@/components/app/ui";
import { Icon } from "@/components/app/icons";
import { getActiveOrg } from "@/lib/signal/org";
import { can } from "@/lib/signal/roles";

export const metadata: Metadata = {
  title: "Library — Signal",
  robots: { index: false, follow: false },
};

function countAnalysedThisWeek(assets: { createdAtIso: string }[]) {
  const oneWeekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  return assets.filter((a) => new Date(a.createdAtIso).getTime() >= oneWeekAgo).length;
}

function DropCard({ title, body, href = "/signal/analyze", canUpload = true }: { title: string; body?: string; href?: string; canUpload?: boolean }) {
  return (
    <div style={{ border: "1.5px dashed var(--ws-hairline-strong)", borderRadius: 22, padding: 28, display: "flex", flexDirection: "column", alignItems: "center", gap: 12, textAlign: "center", background: "var(--ws-surface)" }}>
      <span style={{ width: 52, height: 52, borderRadius: "50%", background: "var(--ws-accent)", color: "var(--ws-accent-ink)", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <Icon name="upload" size={22} />
      </span>
      <span style={{ fontSize: 16, fontWeight: 700 }}>{title}</span>
      <span style={{ fontSize: 13, color: "var(--ws-ink-45)" }}>{body ?? "Static or video · up to 500 MB"}</span>
      {canUpload && (
        <Button variant="paper" href={href}>
          Choose a file
        </Button>
      )}
    </div>
  );
}

export default async function LibraryPage(props: PageProps<"/signal">) {
  const { client: clientParam } = await props.searchParams;
  const filter = parseClientFilter(clientParam);

  // Independent reads — fetched together instead of one after another. The
  // extra failureThemes query is wasted in the rare empty-library case below,
  // but that's cheaper than making every normal page load wait for two
  // sequential round-trips.
  const [live, clients, org, failureThemes] = await Promise.all([getLibrary(), getClients(), getActiveOrg(), getFailureThemes(filter.clientId)]);
  const allAssets = live.assets;
  const isLive = live.isLive;
  const canUpload = org ? can.upload(org.role) : true;
  const canExport = org ? can.share(org.role) : true;

  // What this view shows. Medians describe it; each asset's percentile is
  // measured against its own client's work, whichever view it appears in.
  const assets = filterByClient(allAssets, filter.clientId);
  const medians = {
    static: medianOf(assets.filter((a) => a.format === "static").map((a) => a.score)),
    video: medianOf(assets.filter((a) => a.format === "video").map((a) => a.score)),
  };

  const analyseHref = filter.clientId ? `/signal/analyze?client=${encodeURIComponent(filter.clientId)}` : "/signal/analyze";

  if (allAssets.length === 0) {
    return (
      <AppMain>
        <PageHeader eyebrow="02 / Library" line1="Nothing analysed yet." sub="Statics and videos have separate medians. Scores are only comparable within a format." />
        <div style={{ maxWidth: 480 }}>
          <DropCard
            canUpload={canUpload}
            title={isLive ? "Analyse your first asset" : "Signal isn’t connected to a database yet"}
            body={isLive ? "Drop a static or video ad to get its first best-practice score — up to 500 MB." : "Analysis results will show up here once it is."}
          />
        </div>
      </AppMain>
    );
  }

  const rows = assets.map((asset) => ({ asset, percentile: percentileWithin(asset.score, asset.format, peersOf(allAssets, asset.clientId)) }));
  const topTheme = failureThemes[0] ?? null;
  const analysedThisWeek = countAnalysedThisWeek(assets);
  const campaigns = [...new Set(assets.map((a) => a.campaign).filter((c): c is string => Boolean(c)))].sort((a, b) => a.localeCompare(b));
  const clientNames = Object.fromEntries(clients.map((c) => [c.id, c.name]));
  const selectedClient = clients.find((c) => c.id === filter.key);
  const noClientCount = allAssets.filter((a) => a.clientId === null).length;

  return (
    <AppMain>
      <PageHeader
        eyebrow={`02 / Library${selectedClient ? ` · ${selectedClient.name}` : filter.key === "none" ? " · No client" : ""}`}
        line1={`${assets.length} asset${assets.length === 1 ? "" : "s"} scored.`}
        line2={topTheme ? `${topTheme.count} fail “${topTheme.name}.”` : undefined}
        sub={
          clients.length > 0
            ? "Scores are measured against the same client’s other work, and only within a format."
            : "Statics and videos have separate medians. Scores are only comparable within a format."
        }
        actions={
          <>
            <Button variant="ghost" href="/signal/compare">
              Compare
            </Button>
            {canUpload && (
              <Button variant="primary" icon="upload" href={analyseHref}>
                Analyse
              </Button>
            )}
          </>
        }
      />

      <ClientTabs clients={clients} selected={filter.key} baseHref="/signal" totalCount={allAssets.length} noClientCount={noClientCount} />

      <IntegrationPrompt product="signal" />

      <div style={{ display: "flex", flexWrap: "wrap", gap: 24, alignItems: "flex-start" }}>
        <div style={{ flex: "3 1 800px", minWidth: 0 }}>
          <LibraryGrid rows={rows} medians={medians} clientNames={clientNames} campaigns={campaigns} canExport={canExport} />
        </div>

        <div style={{ flex: "1 1 320px", minWidth: 0, display: "flex", flexDirection: "column", gap: 16 }}>
          {canUpload && <DropCard title="Drop an asset to analyse" href={analyseHref} />}

          {topTheme && (
            <div style={{ background: "var(--ws-warn-tint)", border: "1px solid var(--ws-warn-tint-border)", borderRadius: 22, padding: 22, display: "flex", flexDirection: "column", gap: 10 }}>
              <Mono style={{ fontSize: 10, color: "var(--ws-warn)" }}>{selectedClient ? `Across ${selectedClient.name}` : "Across your library"}</Mono>
              <span style={{ fontSize: 16, fontWeight: 700 }}>
                {topTheme.count} asset{topTheme.count === 1 ? "" : "s"} fail “{topTheme.name}”.
              </span>
              <span style={{ fontSize: 14, color: "var(--ws-ink-60)", lineHeight: 1.5 }}>It’s the most common failing check. Fixing it lifts the most scores at once.</span>
              <Link href={filter.clientId ? `/signal/benchmarks?client=${encodeURIComponent(filter.key)}` : "/signal/benchmarks"} style={{ fontSize: 13, fontWeight: 600 }}>
                See recurring failures →
              </Link>
            </div>
          )}

          <div style={{ background: "var(--ws-surface)", border: "1px solid var(--ws-hairline)", borderRadius: 22, padding: 22, display: "flex", flexDirection: "column", gap: 12 }}>
            <Mono className={s.cardLabel} style={{ fontSize: 11 }}>
              This week
            </Mono>
            {[
              ["Analysed", `${analysedThisWeek} asset${analysedThisWeek === 1 ? "" : "s"}`],
              ["Statics median", assets.filter((a) => a.format === "static").length >= MIN_PEERS_FOR_COMPARISON ? medians.static : "—"],
              ["Videos median", assets.filter((a) => a.format === "video").length >= MIN_PEERS_FOR_COMPARISON ? medians.video : "—"],
            ].map(([k, v]) => (
              <div key={k} style={{ display: "flex", justifyContent: "space-between", fontSize: 14 }}>
                <span style={{ color: "var(--ws-ink-45)" }}>{k}</span>
                <span style={{ fontWeight: 700 }}>{v}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </AppMain>
  );
}
