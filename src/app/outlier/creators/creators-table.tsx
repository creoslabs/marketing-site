"use client";

import { useMemo, useState } from "react";
import type { Creator, Platform } from "../data";
import { AddCreatorButton, CreatorRowMenu } from "../creator-actions";
import { formatCompact, formatScore } from "../format";
import { AppMain, Button, PageHeader } from "@/components/app/ui";
import { FilterMenu } from "@/components/app/filter-menu";
import { Cell, Panel, Pill, Table, TableHead, TableRow } from "@/components/signal/signal-ui";
import { EmptyPanel, FilterPill, Person, SearchField, Toolbar, ToolbarDivider, ToolbarGroup, ToolbarRight } from "@/components/outlier/outlier-ui";
import c from "./creators.module.css";

// Outlier Creators: the watchlist as one table. Signal language (capitals title with the accent last word, one filter row, the grid table
// in a flush panel); laid out for Outlier's own content. One purpose: see who you watch and who is beating their own median. Cadence lives on
// the creator page. Client component: it holds the search, filter and sort state.

const ALL_PLATFORMS: Platform[] = ["TT", "IG", "YT"];
const PLATFORM_LABEL: Record<Platform, string> = { TT: "TikTok", IG: "Instagram", YT: "YouTube" };

type SortValue = "recent" | "best" | "above2x" | "trend" | "median";

const SORT_OPTIONS: { value: SortValue; label: string }[] = [
  { value: "recent", label: "Recently added" },
  { value: "best", label: "Best score" },
  { value: "above2x", label: "Most above 2×" },
  { value: "trend", label: "Fastest growing" },
  { value: "median", label: "Highest median" },
];

const COLUMNS = "minmax(0, 2.6fr) minmax(0, 1fr) minmax(0, 0.9fr) minmax(0, 0.9fr) minmax(0, 1.4fr) 36px";

function Spark({ values, trend }: { values: number[]; trend: number | null }) {
  const max = Math.max(...values, 1);
  const last = values.length - 1;
  return (
    <span className={c.spark} aria-hidden="true">
      {values.map((v, i) => (
        <span
          key={i}
          className={[c.sparkBar, i === last && trend !== null ? (trend >= 0 ? c.sparkUp : c.sparkDown) : ""].filter(Boolean).join(" ")}
          // Data-driven bar height (layout only).
          style={{ height: `${Math.max(16, (v / max) * 100)}%` }}
        />
      ))}
    </span>
  );
}

function trendText(trend: number | null) {
  return trend === null ? "—" : `${trend >= 0 ? "+" : "−"}${Math.abs(trend)}%`;
}

export function CreatorsTable({ creators: allCreators }: { creators: Creator[] }) {
  const [sort, setSort] = useState<SortValue>("recent");
  const [search, setSearch] = useState("");
  const [platformFilter, setPlatformFilter] = useState<Platform | null>(null);
  const [thinOnly, setThinOnly] = useState(false);

  const handleCount = allCreators.reduce((sum, creator) => sum + creator.handles.length, 0);
  const thinCount = allCreators.filter((creator) => creator.handles.some((h) => h.thin)).length;
  const platformsPresent = useMemo(() => ALL_PLATFORMS.filter((p) => allCreators.some((c) => c.handles.some((h) => h.platform === p))), [allCreators]);

  const creators = useMemo(() => {
    const query = search.trim().toLowerCase();
    let filtered = query
      ? allCreators.filter((c) => c.displayName.toLowerCase().includes(query) || c.handles.some((h) => h.handle.toLowerCase().includes(query)))
      : allCreators;

    if (platformFilter) filtered = filtered.filter((c) => c.handles.some((h) => h.platform === platformFilter));
    if (thinOnly) filtered = filtered.filter((c) => c.handles.some((h) => h.thin));

    if (sort === "recent") return filtered;

    // Every field sorted on here is already a ratio/percentage relative to
    // each creator's own history (bestScore, hitsAbove2x, medianTrend), not
    // a raw view count — that's what makes comparing them across creators
    // of very different sizes a fair benchmark instead of just "who's
    // biggest". medianTrend is null for creators with too little history to
    // trust a trend; those sort last rather than reading as "worst".
    return [...filtered].sort((a, b) => {
      if (sort === "best") return b.bestScore - a.bestScore;
      if (sort === "above2x") return b.hitsAbove2x - a.hitsAbove2x;
      if (sort === "median") return b.median - a.median;
      if (a.medianTrend === null) return 1;
      if (b.medianTrend === null) return -1;
      return b.medianTrend - a.medianTrend;
    });
  }, [allCreators, sort, search, platformFilter, thinOnly]);

  const isRanked = sort !== "recent";
  const noFilters = !platformFilter && !thinOnly;
  const empty = allCreators.length === 0;

  function clearFilters() {
    setSearch("");
    setPlatformFilter(null);
    setThinOnly(false);
  }

  return (
    <AppMain>
      <PageHeader
        line1="Who you’re"
        line2="watching"
        sub={
          empty
            ? "Nobody on your watchlist yet."
            : `${allCreators.length} creator${allCreators.length === 1 ? "" : "s"} · ${handleCount} handle${handleCount === 1 ? "" : "s"} · ${thinCount} with thin history.`
        }
        // While the list is empty the action sits in the empty panel instead, so the view keeps one primary.
        actions={empty ? undefined : <AddCreatorButton variant="primary" />}
      />

      {empty ? (
        <EmptyPanel title="You’re not tracking anyone yet" action={<AddCreatorButton variant="primary" />}>
          Add a creator by handle and Outlier starts scoring their posts against their own median.
        </EmptyPanel>
      ) : (
        <>
          <Toolbar>
            <SearchField label="Search creators" placeholder="Search creators" value={search} onChange={(e) => setSearch(e.target.value)} />
            <ToolbarDivider />
            <ToolbarGroup label="Filter creators">
              <FilterPill
                on={noFilters}
                count={allCreators.length}
                onClick={() => {
                  setPlatformFilter(null);
                  setThinOnly(false);
                }}
              >
                All
              </FilterPill>
              {platformsPresent.length > 1 &&
                platformsPresent.map((p) => (
                  <FilterPill key={p} on={platformFilter === p} count={allCreators.filter((c) => c.handles.some((h) => h.platform === p)).length} onClick={() => setPlatformFilter((prev) => (prev === p ? null : p))}>
                    {PLATFORM_LABEL[p]}
                  </FilterPill>
                ))}
              {thinCount > 0 && (
                <FilterPill on={thinOnly} count={thinCount} onClick={() => setThinOnly((v) => !v)}>
                  Thin history
                </FilterPill>
              )}
            </ToolbarGroup>
            <ToolbarRight>
              <FilterMenu label="Sort" value={sort} options={SORT_OPTIONS} onChange={setSort} align="right" />
            </ToolbarRight>
          </Toolbar>

          {creators.length === 0 ? (
            <EmptyPanel
              title="No creators match"
              action={
                <Button variant="ghost" size="sm" onClick={clearFilters}>
                  Clear search and filters
                </Button>
              }
            >
              Nobody on your watchlist matches this search and these filters.
            </EmptyPanel>
          ) : (
            <Panel flush aria-label="Creators">
              <Table label="Creators you watch" columns={COLUMNS} rowHeight={60}>
                <TableHead>
                  <Cell header>Creator</Cell>
                  <Cell header>Median views</Cell>
                  <Cell header>Best 30D</Cell>
                  <Cell header>Above 2×</Cell>
                  <Cell header>Trend</Cell>
                  <Cell header>
                    <span className={c.srOnly}>Actions</span>
                  </Cell>
                </TableHead>
                {creators.map((creator, i) => {
                  const isThin = creator.handles.some((h) => h.thin);
                  const trend = creator.medianTrend;
                  return (
                    <TableRow key={creator.id}>
                      <Cell>
                        <span className={c.creator}>
                          {isRanked && (
                            <span className={c.rank}>
                              <span className={c.srOnly}>Rank </span>
                              {i + 1}
                            </span>
                          )}
                          <Person
                            initials={creator.initials}
                            avatarUrl={creator.avatarUrl}
                            size={32}
                            name={creator.displayName}
                            href={`/outlier/creators/${creator.id}`}
                            meta={isThin ? <Pill tone="amber">Thin history</Pill> : creator.handles.map((h) => `@${h.handle}`).join(" · ")}
                          />
                        </span>
                      </Cell>
                      <Cell>
                        <span className={c.cellLabel}>Median views</span>
                        <span className={c.figure}>{formatCompact(creator.median)}</span>
                      </Cell>
                      <Cell>
                        <span className={c.cellLabel}>Best 30D</span>
                        <span className={c.figure}>{formatScore(creator.bestScore)}</span>
                      </Cell>
                      <Cell>
                        <span className={c.cellLabel}>Above 2×</span>
                        <span className={c.figure}>{creator.hitsAbove2x}</span>
                      </Cell>
                      <Cell>
                        <span className={c.cellLabel}>Trend</span>
                        <span className={c.trend}>
                          <Spark values={creator.spark} trend={trend} />
                          <span className={trend !== null && trend >= 0 ? c.trendUp : c.trendQuiet}>
                            {trendText(trend)}
                            <span className={c.srOnly}>{trend === null ? " Not enough history for a trend" : " median against earlier posts"}</span>
                          </span>
                        </span>
                      </Cell>
                      <Cell>
                        <span className={c.menuCell}>
                          <CreatorRowMenu creatorId={creator.id} handle={creator.handles[0]?.handle ?? creator.displayName} />
                        </span>
                      </Cell>
                    </TableRow>
                  );
                })}
              </Table>
            </Panel>
          )}
        </>
      )}
    </AppMain>
  );
}
