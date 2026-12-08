import type { Metadata } from "next";
import Link from "next/link";
import { AppMain, Card, CardHead, Chip, Mono, PageHeader, appStyles as s } from "@/components/app/ui";
import { createAdminClient } from "@/lib/supabase/admin";
import { getActiveOrg } from "@/lib/signal/org";
import { getOrgEntitlements } from "@/lib/signal/entitlements-server";
import { getClientScope } from "@/lib/signal/scope";
import { buildCohorts, revisionResults, weeklyActivity, MIN_FOR_TREND, type InsightAsset } from "@/lib/signal/insights";
import { MIN_PEERS_FOR_COMPARISON } from "../methodology";
import { displayName } from "../presentation";
import { assetTitle } from "../presentation";
import { filterByClient } from "../data";
import { getFailureThemes, getLibrary, getRecurringPasses } from "../live-data";
import { UpgradeCard } from "../upgrade-card";

export const metadata: Metadata = {
  title: "Insights — Signal",
  robots: { index: false, follow: false },
};

// What recurs in a client's creative and how it is changing, using only like-for-like
// comparisons. Every figure says how many analyses stand behind it, and anything that
// would compare scores made differently is explained instead of calculated.
export default async function InsightsPage(props: PageProps<"/signal/insights">) {
  const { client: clientParam } = await props.searchParams;
  const org = await getActiveOrg();
  const entitlements = org ? (await getOrgEntitlements(org.org.id)).entitlements : null;

  if (org && entitlements && !entitlements.advancedBenchmarking) {
    return (
      <AppMain>
        <PageHeader line1="Insights" sub="Recurring strengths and weaknesses, and how a brand's creative is changing." />
        <div style={{ maxWidth: 560 }}>
          <UpgradeCard
            upgradeTo="Agency"
            title="Benchmark a brand against its own history."
            body="Insights compare each analysis only with comparable ones, and show recurring weaknesses, revision progress and activity, with Signal Agency."
          />
        </div>
      </AppMain>
    );
  }

  const filter = await getClientScope(clientParam);
  const [live, themes, strengths] = await Promise.all([getLibrary("none"), getFailureThemes(filter.clientId), getRecurringPasses(filter.clientId)]);
  const assets = filterByClient(live.assets, filter.clientId);

  const insightAssets: InsightAsset[] = assets.map((a) => ({
    id: a.id,
    score: a.score,
    format: a.format,
    platform: a.platforms[0],
    objective: a.objective,
    methodologyVersion: a.methodologyVersion,
    createdAtIso: a.createdAtIso,
    revisionOf: a.revisionOf,
  }));
  const cohorts = buildCohorts(insightAssets);
  const revisions = revisionResults(insightAssets);
  const activity = weeklyActivity(insightAssets, 8);
  const peak = Math.max(1, ...activity.map((w) => w.count));
  const titleOf = new Map(assets.map((a) => [a.id, assetTitle(a)]));

  // How many recommendations the team has acted on, from what they marked. The number
  // still open isn't known without rebuilding every brief, so only what was marked is shown.
  let marked = { resolved: 0, inProgress: 0, dismissed: 0 };
  if (org && assets.length > 0) {
    const { data } = await createAdminClient().from("signal_assets").select("recommendation_status").in("id", assets.map((a) => a.id).slice(0, 1000));
    for (const row of (data ?? []) as { recommendation_status: Record<string, string> | null }[]) {
      for (const v of Object.values(row.recommendation_status ?? {})) {
        if (v === "resolved") marked.resolved++;
        else if (v === "in_progress") marked.inProgress++;
        else if (v === "dismissed") marked.dismissed++;
      }
    }
  }
  marked = { ...marked };

  return (
    <AppMain>
      <PageHeader line1="Insights" sub={`${assets.length} analysed creative${assets.length === 1 ? "" : "s"}. Scores are only compared with analyses made the same way.`} />

      {assets.length > 0 && cohorts.every((c) => c.median === null) && (
        <Card style={{ gap: 8, padding: 18 }}>
          <span style={{ fontSize: 16, fontWeight: 700 }}>{assets.length === 1 ? "There is one analysed creative, so there is nothing to benchmark yet." : `There are ${assets.length} analysed creatives, but no group of comparable ones is large enough for a benchmark yet.`}</span>
          <span style={{ fontSize: 14, lineHeight: 1.55, color: "var(--ws-ink-60)", maxWidth: 680 }}>
            A median or a trend only means something against creatives made the same way, in the same format, for the same placement and objective, under the same scoring method, and it needs at least {MIN_PEERS_FOR_COMPARISON} others. Until then Signal shows no median and no trend rather than imply one.
            Analyse more creative for the same placement and objective, or upload a revision of this one to see a before and after.
          </span>
          <span style={{ display: "flex", gap: 14, flexWrap: "wrap", fontSize: 14, fontWeight: 600 }}>
            <Link href="/signal/analyze">Analyse a creative</Link>
            <Link href="/signal">Open the library</Link>
          </span>
        </Card>
      )}

      <Card style={{ gap: 6 }}>
        <CardHead label="Comparable readiness" />
        <span style={{ fontSize: 13, color: "var(--ws-ink-60)", lineHeight: 1.5, paddingBottom: 6 }}>
          A score depends on the format, the placement, the campaign objective and the scoring method. Analyses are grouped only with others that match on all four. A median needs at least {MIN_PEERS_FOR_COMPARISON} in the group and a trend at least {MIN_FOR_TREND}. Readiness is a rating against best practice, not a prediction of results.
        </span>
        {cohorts.length === 0 ? (
          <span style={{ fontSize: 14, color: "var(--ws-ink-60)" }}>Nothing analysed in this workspace yet.</span>
        ) : (
          cohorts.map((c) => (
            <div key={c.key} style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 8, padding: "12px 0", borderTop: "1px solid var(--ws-hairline)" }}>
              <span style={{ fontSize: 14, fontWeight: 600, flex: "1 1 320px" }}>{c.label}</span>
              <span style={{ fontSize: 14, color: "var(--ws-ink-60)", display: "flex", gap: 14, flexWrap: "wrap" }}>
                <span>{c.n} analys{c.n === 1 ? "is" : "es"}</span>
                {c.median !== null && c.range ? (
                  <>
                    <span>
                      Median <b style={{ color: "var(--ws-ink)" }}>{c.median}</b>
                    </span>
                    <span>
                      Range {c.range[0]}–{c.range[1]}
                    </span>
                  </>
                ) : (
                  <span>Not enough comparable analyses for a median yet</span>
                )}
                {c.trend !== null && (
                  <span>
                    Newer vs earlier <b style={{ color: c.trend >= 0 ? "var(--ws-ink)" : "var(--ws-warn)" }}>{c.trend >= 0 ? "+" : "−"}{Math.abs(c.trend)}</b>
                  </span>
                )}
              </span>
            </div>
          ))
        )}
      </Card>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 20, alignItems: "stretch" }}>
        <Card style={{ flex: "1 1 380px", gap: 8 }}>
          <CardHead label="Recurring weaknesses" />
          {themes.length === 0 ? (
            <span style={{ fontSize: 14, color: "var(--ws-ink-60)", lineHeight: 1.5 }}>Nothing has been weak on more than one creative yet.</span>
          ) : (
            themes.slice(0, 6).map((t) => (
              <div key={t.name} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "8px 0", borderTop: "1px solid var(--ws-hairline)", fontSize: 14 }}>
                <Link href={`/signal?issue=${encodeURIComponent(t.name)}`} style={{ fontWeight: 600 }}>
                  {displayName(t.name)}
                </Link>
                <span style={{ color: "var(--ws-ink-60)" }}>{t.count} creatives</span>
              </div>
            ))
          )}
        </Card>
        <Card style={{ flex: "1 1 380px", gap: 8 }}>
          <CardHead label="Frequently strong" />
          {strengths.length === 0 ? (
            <span style={{ fontSize: 14, color: "var(--ws-ink-60)", lineHeight: 1.5 }}>No strength has shown up repeatedly yet.</span>
          ) : (
            strengths.slice(0, 6).map((t) => (
              <div key={t.name} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "8px 0", borderTop: "1px solid var(--ws-hairline)", fontSize: 14 }}>
                <span style={{ fontWeight: 600 }}>{displayName(t.name)}</span>
                <span style={{ color: "var(--ws-ink-60)" }}>{t.count} creatives</span>
              </div>
            ))
          )}
        </Card>
      </div>

      <Card style={{ gap: 8 }}>
        <CardHead label="Revisions" />
        {revisions.length === 0 ? (
          <span style={{ fontSize: 14, color: "var(--ws-ink-60)", lineHeight: 1.5 }}>No revisions analysed yet. Upload a revision from a report to see whether the changes helped.</span>
        ) : (
          revisions.slice(0, 10).map((r) => (
            <div key={r.id} style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 8, padding: "10px 0", borderTop: "1px solid var(--ws-hairline)", fontSize: 14 }}>
              <Link href={`/signal/report/${r.id}`} style={{ fontWeight: 600 }}>
                {titleOf.get(r.id) ?? "Revision"}
              </Link>
              {r.delta !== null ? (
                <span style={{ color: r.delta >= 0 ? "var(--ws-ink)" : "var(--ws-warn)" }}>
                  {r.delta >= 0 ? "+" : "−"}
                  {Math.abs(r.delta)} points on the previous version
                </span>
              ) : (
                <span style={{ color: "var(--ws-ink-60)" }}>Not compared. {r.reason}.</span>
              )}
            </div>
          ))
        )}
      </Card>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 20, alignItems: "stretch" }}>
        <Card style={{ flex: "1 1 380px", gap: 10 }}>
          <CardHead label="Analysis activity" />
          <div style={{ display: "flex", alignItems: "flex-end", gap: 8, height: 90 }} role="img" aria-label={`Analyses per week for the last eight weeks: ${activity.map((w) => w.count).join(", ")}`}>
            {activity.map((w) => (
              <div key={w.weekStart} title={`Week of ${w.weekStart}: ${w.count}`} style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "flex-end", alignItems: "center", gap: 4, height: "100%" }}>
                <span style={{ fontSize: 11, color: "var(--ws-ink-60)" }}>{w.count}</span>
                <span style={{ width: "100%", height: `${Math.max(4, (w.count / peak) * 60)}px`, background: w.count > 0 ? "var(--ws-accent)" : "var(--ws-hairline-strong)", borderRadius: 4 }} />
              </div>
            ))}
          </div>
          <Mono className={s.cardLabel} style={{ fontSize: 10 }}>
            Analyses per week, last eight weeks
          </Mono>
        </Card>
        <Card style={{ flex: "1 1 380px", gap: 10 }}>
          <CardHead label="Recommendation activity" />
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Chip variant="soft">{marked.resolved} marked resolved</Chip>
            <Chip variant="outline">{marked.inProgress} in progress</Chip>
            <Chip variant="outline">{marked.dismissed} dismissed</Chip>
          </div>
          <span style={{ fontSize: 13, color: "var(--ws-ink-60)", lineHeight: 1.5 }}>What your team has marked on revision briefs. &ldquo;Resolved&rdquo; is the team&rsquo;s own mark; it is checked only when a revision is analysed.</span>
        </Card>
      </div>
    </AppMain>
  );
}
