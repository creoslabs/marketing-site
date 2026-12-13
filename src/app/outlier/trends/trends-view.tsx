import type { ReactNode } from "react";
import type { HookStylePattern } from "../live-data";
import { formatScore } from "../format";
import { AppMain, PageHeader } from "@/components/app/ui";
import { Panel, PanelHead } from "@/components/signal/signal-ui";
import { Item, Quiet, Rail, TopRow } from "@/components/outlier/outlier-ui";
import t from "./trends.module.css";

// Outlier Trends, in the Signal language ("Summary and list" with a cream focal card; laid out for Outlier's own content). One purpose: see
// which hook styles beat the median across the watchlist. Focal point: the cream "Worth repurposing" card for the top style, in the rail.
// The main panel ranks every style as a bar of one series colour (the accent) on the track, scaled to the top average.

export function TrendsView({ patterns, worthRepurposing }: { patterns: HookStylePattern[]; worthRepurposing?: ReactNode }) {
  const top = patterns[0] ?? null;
  const maxScore = top ? top.avgScore : 1;

  const list = (
    <Panel aria-labelledby="trends-styles">
      <PanelHead title={<span id="trends-styles">Hook styles beating the median</span>} sub="Topic-agnostic: shared by at least two creators." />
      {patterns.length > 0 ? (
        <ol className={t.rows} aria-label="Hook styles, highest average score first">
          {patterns.map((p) => (
            <li key={p.tag} className={t.row}>
              <Item href={`/outlier/tags/${encodeURIComponent(p.tag)}`} name={p.tag} meta={`${p.postCount} post${p.postCount === 1 ? "" : "s"} · ${p.creatorCount} creator${p.creatorCount === 1 ? "" : "s"}`} />
              <span className={t.track} aria-hidden="true">
                <span className={t.fill} style={{ width: `${Math.max(2, Math.min(100, (p.avgScore / maxScore) * 100))}%` }} />
              </span>
              <span className={t.value}>
                <span className={t.srOnly}>Average score </span>
                {formatScore(p.avgScore)}
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <Quiet>No hook style has enough analysed posts across two or more creators yet. Analyse a few more posts to see patterns emerge.</Quiet>
      )}
    </Panel>
  );

  return (
    <AppMain>
      <PageHeader line1="What’s" line2="working" sub="Hook styles that beat the median regardless of topic, across the creators you track. Thin-history handles are excluded." />
      {top && worthRepurposing ? (
        <TopRow label="Hook styles and the one worth repurposing">
          {list}
          <Rail>{worthRepurposing}</Rail>
        </TopRow>
      ) : (
        list
      )}
    </AppMain>
  );
}
