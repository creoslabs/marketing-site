import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AppMain, Card, CardHead, Chip, Mono, PageHeader, StatsRow, appStyles as s } from "@/components/app/ui";
import { createAdminClient } from "@/lib/supabase/admin";
import { getActiveOrg } from "@/lib/signal/org";
import { can } from "@/lib/signal/roles";
import { getOrgEntitlements } from "@/lib/signal/entitlements-server";
import { getAllowance, getWorkspaceAllowance } from "@/lib/signal/usage";
import { summarisePortfolio, QUIET_AFTER_DAYS, type PortfolioAsset } from "@/lib/signal/portfolio";
import { getClients } from "../live-data";
import { UpgradeCard } from "../upgrade-card";

export const metadata: Metadata = {
  title: "Overview — Signal",
  robots: { index: false, follow: false },
};

const MAX_ASSETS = 5000;
// Recent creative whose failed checks are tallied into recurring themes.
const RECENT_FOR_THEMES = 400;

const fmtDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" }) : "Not yet");

// An agency-wide view for the people who run the account. It is made only of counts and
// dates from the account's own data. It does not average readiness across clients,
// because their creative, placements and objectives differ and an average would mislead.
export default async function OverviewPage() {
  const org = await getActiveOrg();
  if (!org) redirect("/signal");
  // Oversight of every client is for owners and admins.
  if (!can.manageTeam(org.role)) redirect("/signal");

  const { entitlements } = await getOrgEntitlements(org.org.id);
  if (!entitlements.portfolioIntelligence) {
    return (
      <AppMain>
        <PageHeader line1="Portfolio overview" sub="Every client workspace at a glance." />
        <div style={{ maxWidth: 560 }}>
          <UpgradeCard
            upgradeTo="Agency Pro"
            title="See every client at a glance."
            body="The portfolio overview shows activity, creative needing attention and recurring weaknesses across all your client workspaces, with Signal Agency Pro."
          />
        </div>
      </AppMain>
    );
  }

  const admin = createAdminClient();
  const [clients, allowance, workspaces, assetResult] = await Promise.all([
    getClients(),
    getAllowance(admin, org.org.id).catch(() => null),
    getWorkspaceAllowance(admin, org.org.id).catch(() => null),
    admin
      .from("signal_assets")
      .select("id, client_id, created_at, failed_checks, revision_of")
      .eq("org_id", org.org.id)
      .eq("status", "done")
      .order("created_at", { ascending: false })
      .limit(MAX_ASSETS),
  ]);

  const rows = (assetResult.data ?? []) as { id: string; client_id: string | null; created_at: string; failed_checks: number | null; revision_of: string | null }[];
  const assets: PortfolioAsset[] = rows.map((r) => ({ id: r.id, clientId: r.client_id, createdAt: r.created_at, failedChecks: r.failed_checks ?? 0, isRevision: Boolean(r.revision_of) }));

  // The weaknesses behind the recent creative, by name. Counts only.
  const recentIds = rows.slice(0, RECENT_FOR_THEMES).map((r) => r.id);
  const { data: failRows } = recentIds.length
    ? await admin.from("signal_criteria").select("asset_id, name").in("asset_id", recentIds).eq("verdict", "fail")
    : { data: [] as { asset_id: string; name: string }[] };
  const fails = (failRows ?? []).map((f) => ({ assetId: f.asset_id, name: f.name }));

  const summary = summarisePortfolio({ clients: clients.map((c) => ({ id: c.id, name: c.name })), assets, fails });
  const truncated = rows.length >= MAX_ASSETS;

  return (
    <AppMain>
      <PageHeader line1="Portfolio overview" sub={`${org.org.name} · every client workspace, from counts and dates in your own data`} />

      <StatsRow
        stats={[
          { label: "Client workspaces", value: workspaces ? (workspaces.limit === null ? String(workspaces.used) : `${workspaces.used} of ${workspaces.limit}`) : String(clients.length), note: workspaces?.limit === null ? "No cap on this account" : "In use" },
          { label: "Analyses this month", value: allowance ? (allowance.unlimited ? `${allowance.used}` : `${allowance.used} of ${allowance.limit.toLocaleString("en-AU")}`) : "—", note: allowance?.unlimited ? "Unlimited" : "Shared across every workspace" },
          { label: "Analysed in 7 days", value: String(summary.totals.last7Days), note: `${summary.totals.last30Days} in 30 days` },
          { label: "Creatives needing attention", value: String(summary.totals.needingAttention), note: `of ${summary.totals.analysed} analysed · a confirmed technical issue or a weak strategic area` },
          { label: "Revisions in 30 days", value: String(summary.totals.revisionsLast30Days), note: "New versions analysed" },
        ]}
      />

      <Card style={{ gap: 6, padding: 0 }}>
        <div style={{ padding: "20px 22px 8px" }}>
          <CardHead label={`Client workspaces · ${summary.clients.length}`} />
        </div>
        {summary.clients.length === 0 ? (
          <span style={{ padding: "8px 22px 22px", fontSize: 14, color: "var(--ws-ink-60)" }}>No client workspaces yet.</span>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14, minWidth: 640 }}>
              <thead>
                <tr style={{ textAlign: "left", color: "var(--ws-ink-45)", fontSize: 12 }}>
                  <th style={{ padding: "8px 22px", fontWeight: 600 }}>Workspace</th>
                  <th style={{ padding: "8px 12px", fontWeight: 600 }}>Analysed</th>
                  <th style={{ padding: "8px 12px", fontWeight: 600 }}>Last 30 days</th>
                  <th style={{ padding: "8px 12px", fontWeight: 600 }} title="Creatives with a confirmed technical issue or a weak strategic area">Needing attention</th>
                  <th style={{ padding: "8px 12px", fontWeight: 600 }}>Revisions (30d)</th>
                  <th style={{ padding: "8px 22px 8px 12px", fontWeight: 600 }}>Last analysed</th>
                </tr>
              </thead>
              <tbody>
                {summary.clients.map((c) => (
                  <tr key={c.id} style={{ borderTop: "1px solid var(--ws-hairline)" }}>
                    <td style={{ padding: "12px 22px", fontWeight: 700 }}>
                      <Link href={`/signal?client=${encodeURIComponent(c.id)}`}>{c.name}</Link>
                    </td>
                    <td style={{ padding: "12px" }}>{c.analysed}</td>
                    <td style={{ padding: "12px" }}>{c.last30Days}</td>
                    <td style={{ padding: "12px" }}>{c.needingAttention > 0 ? <Chip variant="outline">{c.needingAttention} creative</Chip> : <span style={{ color: "var(--ws-ink-45)" }}>None</span>}</td>
                    <td style={{ padding: "12px" }}>{c.revisionsLast30Days}</td>
                    <td style={{ padding: "12px 22px 12px 12px", color: "var(--ws-ink-60)" }}>{fmtDate(c.lastAnalysedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 20, alignItems: "stretch" }}>
        <Card style={{ flex: "1 1 420px", gap: 10 }}>
          <CardHead label="Recurring weaknesses" />
          {summary.recurring.length === 0 ? (
            <span style={{ fontSize: 14, color: "var(--ws-ink-60)", lineHeight: 1.5 }}>No weakness has shown up on more than one recent creative yet.</span>
          ) : (
            summary.recurring.map((r) => (
              <div key={r.name} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "8px 0", borderTop: "1px solid var(--ws-hairline)", fontSize: 14 }}>
                <span style={{ fontWeight: 600 }}>{r.label}</span>
                <span style={{ color: "var(--ws-ink-60)", whiteSpace: "nowrap" }}>
                  {r.creatives} creatives · {r.clients} client{r.clients === 1 ? "" : "s"}
                </span>
              </div>
            ))
          )}
          <Mono className={s.cardLabel} style={{ fontSize: 10 }}>
            From your {Math.min(RECENT_FOR_THEMES, rows.length)} most recent analyses
          </Mono>
        </Card>
        <Card style={{ flex: "1 1 420px", gap: 10 }}>
          <CardHead label="Workspaces to look at" />
          {summary.quiet.length === 0 ? (
            <span style={{ fontSize: 14, color: "var(--ws-ink-60)", lineHeight: 1.5 }}>Every workspace has had creative analysed in the last {QUIET_AFTER_DAYS} days.</span>
          ) : (
            summary.quiet.map((c) => (
              <div key={c.id} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "8px 0", borderTop: "1px solid var(--ws-hairline)", fontSize: 14 }}>
                <Link href={`/signal?client=${encodeURIComponent(c.id)}`} style={{ fontWeight: 600 }}>
                  {c.name}
                </Link>
                <span style={{ color: "var(--ws-ink-60)" }}>{c.analysed === 0 ? "Nothing analysed yet" : `Last analysed ${fmtDate(c.lastAnalysedAt)}`}</span>
              </div>
            ))
          )}
        </Card>
      </div>

      <span style={{ fontSize: 12, color: "var(--ws-ink-45)", lineHeight: 1.5, maxWidth: 720 }}>
        These are counts and dates. Readiness scores are deliberately not averaged across clients, because their creative, placements and campaign objectives differ.
        {truncated ? ` Showing the most recent ${MAX_ASSETS.toLocaleString("en-AU")} analyses.` : ""}
      </span>
    </AppMain>
  );
}
