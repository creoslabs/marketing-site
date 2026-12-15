import Link from "next/link";
import { AppMain, Button, PageHeader } from "@/components/app/ui";
import { Disclosure } from "@/components/app/controls";
import { Cell, ItemList, Panel, PanelHead, Table, TableHead, TableRow } from "@/components/signal/signal-ui";
import { UpgradeCard } from "../upgrade-card";
import type { Cohort } from "@/lib/signal/insights";
import type { StrategicItem } from "@/lib/signal/strategic-insights";
import { Pill } from "@/components/signal/signal-ui";
import i from "./insights-screen.module.css";

type Theme = { name: string; label: string; count: number };

export type InsightsProps =
  | { state: "upgrade" }
  | {
      state: "ready";
      assetCount: number;
      strategic?: { items: StrategicItem[]; withheld: string[] };
      cohorts: Cohort[];
      themes: Theme[];
      strengths: Theme[];
      revisions: Array<{ id: string; title: string; delta: number | null; reason: string | null }>;
      activity: Array<{ weekStart: string; count: number }>;
      marked: { resolved: number; inProgress: number; dismissed: number };
      minPeers: number;
      minTrend: number;
    };

const HEADER_ACTIONS = (
  <>
    <Button variant="ghost" href="/signal/benchmarks">
      Benchmarks
    </Button>
    <Button variant="ghost" href="/signal/opportunities">
      Creative opportunities
    </Button>
  </>
);

// What recurs in a client's creative and how it is changing, using only like-for-like comparisons. Every figure says how many analyses
// stand behind it, and anything that would compare scores made differently is explained instead of calculated.
export function InsightsScreen(props: InsightsProps) {
  if (props.state === "upgrade") {
    return (
      <AppMain>
        <PageHeader eyebrow="Workspace" line1="Insights" sub="Recurring strengths and weaknesses, and how a brand’s creative is changing." />
        <UpgradeCard upgradeTo="Agency" title="Benchmark a brand against its own history." body="Insights compare each analysis only with comparable ones, and show recurring weaknesses, revision progress and activity, with Signal Agency." />
      </AppMain>
    );
  }
  const { assetCount, cohorts, themes, strengths, revisions, activity, marked, minPeers, minTrend, strategic } = props;
  const peak = Math.max(1, ...activity.map((w) => w.count));
  const noBenchmark = assetCount > 0 && cohorts.every((c) => c.median === null);
  return (
    <AppMain>
      <div className={i.page}>
        <PageHeader eyebrow="Workspace" line1="Insights" sub={`${assetCount} analysed creative${assetCount === 1 ? "" : "s"}. Scores are only compared with analyses made the same way.`} actions={HEADER_ACTIONS} />

        {strategic && strategic.items.length > 0 && (
          <Panel>
            <PanelHead overline="Worth acting on" title="What this workspace's creative suggests" sub="Observed in this workspace's own creative. A test is a hypothesis to learn from, not a prediction of results." />
            <ul className={i.strategic}>
              {strategic.items.map((it) => (
                <li key={it.id} className={i.strategicItem}>
                  <p className={i.strategicObserved}>
                    <Pill tone={it.kind === "weakness" ? "amber" : "neutral"}>Observed</Pill> {it.observed}
                  </p>
                  <p className={i.note}>{it.why}</p>
                  <p className={i.strategicNext}>
                    <Pill tone={it.nextKind === "test" ? "accent" : "good"}>{it.nextKind === "test" ? "Hypothesis to test" : "Next edits"}</Pill> {it.next}
                  </p>
                  <p className={i.foot}>
                    Based on {it.basis} creative{it.basis === 1 ? "" : "s"}
                    {it.href && (
                      <>
                        {" · "}
                        <Link href={it.href} className={i.itemLink}>
                          View these creatives
                        </Link>
                      </>
                    )}
                  </p>
                </li>
              ))}
            </ul>
          </Panel>
        )}

        {noBenchmark && (
          <Panel>
            <PanelHead
              flat
              title={assetCount === 1 ? "There is one analysed creative, so there is nothing to benchmark yet." : `There are ${assetCount} analysed creatives, but no group of comparable ones is large enough for a benchmark yet.`}
              sub={`A median or a trend only means something against creatives made the same way, in the same format, for the same placement and objective, under the same scoring method, and it needs at least ${minPeers} others. Until then Signal shows no median and no trend rather than imply one.`}
            />
            <div className={i.links}>
              <Button variant="primary" size="sm" href="/signal/analyze">
                Analyse a creative
              </Button>
              <Button variant="ghost" size="sm" href="/signal">
                Open the library
              </Button>
            </div>
          </Panel>
        )}

        <Panel flush>
          <PanelHead overline="Comparable readiness" title="Readiness against like-for-like analyses" sub="Readiness is a rating against best practice, not a prediction of results." />
          {cohorts.length === 0 ? (
            <p className={i.foot}>Nothing analysed in this workspace yet.</p>
          ) : (
            <Table label="Comparable readiness" columns="minmax(0, 3fr) minmax(0, 0.8fr) minmax(0, 0.8fr) minmax(0, 0.9fr) minmax(0, 1.1fr)">
              <TableHead>
                <Cell header>Group</Cell>
                <Cell header>Analyses</Cell>
                <Cell header>Median</Cell>
                <Cell header>Range</Cell>
                <Cell header>Newer vs earlier</Cell>
              </TableHead>
              {cohorts.map((c) => (
                <TableRow key={c.key}>
                  <Cell main>
                    {c.label}
                    {(c.median === null || !c.range) && <small>Not enough comparable analyses for a median yet</small>}
                  </Cell>
                  <Cell>{c.n}</Cell>
                  <Cell>{c.median !== null && c.range ? <span className={i.num}>{c.median}</span> : "—"}</Cell>
                  <Cell>{c.median !== null && c.range ? `${c.range[0]}–${c.range[1]}` : "—"}</Cell>
                  <Cell>
                    {c.trend !== null ? (
                      <span className={`${i.num} ${c.trend < 0 ? i.down : ""}`}>
                        {c.trend >= 0 ? "+" : "−"}
                        {Math.abs(c.trend)}
                      </span>
                    ) : (
                      "—"
                    )}
                  </Cell>
                </TableRow>
              ))}
            </Table>
          )}
          <div className={i.foot}>
            <Disclosure summary="How groups are formed">
              <p className={i.note}>
                A score depends on the format, the placement, the campaign objective and the scoring method. Analyses are grouped only with others that match on all four. A median needs at least {minPeers} in the group and a trend at least {minTrend}.
              </p>
            </Disclosure>
          </div>
        </Panel>

        <div className={i.pair}>
          <Panel>
            <PanelHead overline="Recurring weaknesses" title="Weak on more than one creative" />
            <ItemList
              empty="Nothing has been weak on more than one creative yet."
              items={themes.slice(0, 6).map((t) => ({
                key: t.name,
                label: (
                  <Link href={`/signal?issue=${encodeURIComponent(t.name)}`} className={i.itemLink}>
                    {t.label}
                  </Link>
                ),
                detail: `${t.count} creatives`,
              }))}
            />
          </Panel>
          <Panel>
            <PanelHead overline="Frequently strong" title="Strong on more than one creative" />
            <ItemList empty="No strength has shown up repeatedly yet." items={strengths.slice(0, 6).map((t) => ({ key: t.name, label: t.label, detail: `${t.count} creatives` }))} />
          </Panel>
        </div>

        <Panel>
          <PanelHead overline="Revisions" title="Did the changes help?" />
          <ItemList
            empty="No revisions analysed yet. Upload a revision from a report to see whether the changes helped."
            items={revisions.slice(0, 10).map((r) => ({
              key: r.id,
              label: (
                <Link href={`/signal/report/${r.id}`} className={i.itemLink}>
                  {r.title}
                </Link>
              ),
              detail: r.delta !== null ? `${r.delta >= 0 ? "+" : "−"}${Math.abs(r.delta)} points on the previous version` : `Not compared. ${r.reason}.`,
            }))}
          />
        </Panel>

        <div className={i.pair}>
          <Panel>
            <PanelHead overline="Analysis activity" title="Analyses per week" sub="The last eight weeks." />
            <div className={i.bars} role="img" aria-label={`Analyses per week for the last eight weeks: ${activity.map((w) => w.count).join(", ")}`}>
              {activity.map((w) => (
                <div key={w.weekStart} className={i.bar} title={`Week of ${w.weekStart}: ${w.count}`}>
                  <span>{w.count}</span>
                  <span className={`${i.barFill} ${w.count === 0 ? i.barEmpty : ""}`} style={{ height: `${Math.max(4, (w.count / peak) * 60)}px` }} />
                </div>
              ))}
            </div>
          </Panel>
          <Panel>
            <PanelHead overline="Recommendation activity" title="What your team has marked" sub="Resolved is the team’s own mark; it is checked only when a revision is analysed." />
            <div className={i.figures}>
              <div className={i.figure}>
                <span className={i.figureNum}>{marked.resolved}</span>
                <span className={i.figureLabel}>Resolved</span>
              </div>
              <div className={i.figure}>
                <span className={i.figureNum}>{marked.inProgress}</span>
                <span className={i.figureLabel}>In progress</span>
              </div>
              <div className={i.figure}>
                <span className={i.figureNum}>{marked.dismissed}</span>
                <span className={i.figureLabel}>Dismissed</span>
              </div>
            </div>
          </Panel>
        </div>
      </div>
    </AppMain>
  );
}
