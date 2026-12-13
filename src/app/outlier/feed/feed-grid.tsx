"use client";

import { transcriptState } from "@/lib/outlier/auto-analysis";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Creator, Platform, Post } from "../data";
import { getPlatformLabel } from "../data";
import { formatCompact, formatScore } from "../format";
import { AddCreatorButton, PullHandlesButton } from "../creator-actions";
import { useToast } from "@/components/ws-toast";
import { AppMain, Button, PageHeader } from "@/components/app/ui";
import { Switch } from "@/components/app/controls";
import { FilterMenu } from "@/components/app/filter-menu";
import { PostCard, PostGrid } from "@/components/outlier/post-card";
import { EmptyPanel, FilterPill, Quiet, Toolbar, ToolbarDivider, ToolbarGroup, ToolbarNote, ToolbarRight } from "@/components/outlier/outlier-ui";
import f from "./feed.module.css";

// The Feed, in the Signal v2 language (Browse: header, one filter row, a grid of cream post cards, "Show more"). One purpose: find the
// posts worth studying. The focal point is the grid, ranked by score; the filter row narrows it; selection is hidden until asked.

const OUTLIER_THRESHOLD = 2;
const NEW_WINDOW_MS = 24 * 60 * 60 * 1000;
const PAGE_SIZE = 20;
const DAY_MS = 86_400_000;
// Module-level so render stays pure (the lint rule flags Date.now() inside a component).
const nowMs = () => Date.now();

type SortValue = "score" | "views" | "newest" | "oldest";
const SORT_OPTIONS: Array<{ value: SortValue; label: string }> = [
  { value: "score", label: "Score" },
  { value: "views", label: "Views" },
  { value: "newest", label: "Newest" },
  { value: "oldest", label: "Oldest" },
];

type RangeValue = "all" | "7" | "30" | "90";
const RANGE_OPTIONS: Array<{ value: RangeValue; label: string }> = [
  { value: "all", label: "All time" },
  { value: "7", label: "Last 7 days" },
  { value: "30", label: "Last 30 days" },
  { value: "90", label: "Last 90 days" },
];

function isFreshlyPulled(post: Post) {
  return Date.now() - new Date(post.createdAtIso).getTime() < NEW_WINDOW_MS;
}

// The card's one flag: a thin-history warning first, then "New" for a post pulled in the last day, else its duration.
function flagFor(post: Post) {
  if (post.thin) return { text: "Thin history", warn: true };
  if (isFreshlyPulled(post)) return { text: "New" };
  return { text: post.duration };
}

// Every tracked creator's posts, ranked. It opens with just the outliers (the default view); the rest of the posts are fetched the first
// time they're needed: turning the outliers filter off, or filtering to a creator who has none. Filters, sort and the outliers-only switch
// then run client-side, and the grid is paginated ("Show 20 more").
export function FeedGrid({
  creators,
  initialPosts,
  outlierCount,
  platforms: platformsPresent,
  hookOptions,
  initialLoadedAll,
}: {
  creators: Creator[];
  initialPosts: Post[];
  outlierCount: number;
  platforms: Platform[];
  hookOptions: [string, string][];
  initialLoadedAll: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [sort, setSort] = useState<SortValue>("score");
  const [platformFilter, setPlatformFilter] = useState<Platform | null>(null);
  const [creatorFilter, setCreatorFilter] = useState("all");
  const [hookFilter, setHookFilter] = useState("all");
  const [range, setRange] = useState<RangeValue>("all");
  const [outliersOnly, setOutliersOnly] = useState(true);
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [favouriting, setFavouriting] = useState(false);
  const [allPosts, setAllPosts] = useState(initialPosts);
  const [loadedAll, setLoadedAll] = useState(initialLoadedAll);
  const fetchingAll = useRef(false);
  const above2x = outlierCount;

  const creatorById = useMemo(() => new Map(creators.map((c) => [c.id, c])), [creators]);
  const filtered = useMemo(() => {
    const cutoff = range === "all" ? 0 : nowMs() - Number(range) * DAY_MS;
    return allPosts.filter((p) => {
      if (platformFilter && p.platform !== platformFilter) return false;
      if (creatorFilter !== "all" && p.creatorId !== creatorFilter) return false;
      if (hookFilter !== "all" && !p.hookTags.some((t) => t.trim().toLowerCase() === hookFilter)) return false;
      if (cutoff && new Date(p.postedAtIso).getTime() < cutoff) return false;
      return true;
    });
  }, [allPosts, platformFilter, creatorFilter, hookFilter, range]);

  const outliers = useMemo(() => filtered.filter((p) => p.score >= OUTLIER_THRESHOLD), [filtered]);
  // Nothing has crossed the bar in this view: show everything rather than an empty grid with no way to see what exists.
  const noOutliersYet = filtered.length > 0 && outliers.length === 0;
  const effectiveOutliersOnly = outliersOnly && !noOutliersYet;

  // The rest of the posts load once, the first time the view needs them.
  const needsAll = !loadedAll && (!outliersOnly || filtered.length === 0);
  useEffect(() => {
    if (!needsAll || fetchingAll.current) return;
    fetchingAll.current = true;
    fetch("/api/outlier/feed-all")
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("Couldn't load every post."))))
      .then((data: { posts: Post[] }) => {
        setAllPosts(data.posts);
        setLoadedAll(true);
      })
      .catch(() => toast("Couldn't load every post. Try again.", "error"))
      .finally(() => {
        fetchingAll.current = false;
      });
  }, [needsAll, toast]);

  const ranked = useMemo(
    () =>
      [...(effectiveOutliersOnly ? outliers : filtered)].sort((a, b) => {
        if (sort === "views") return b.views - a.views;
        if (sort === "newest") return new Date(b.postedAtIso).getTime() - new Date(a.postedAtIso).getTime();
        if (sort === "oldest") return new Date(a.postedAtIso).getTime() - new Date(b.postedAtIso).getTime();
        return b.score - a.score;
      }),
    [effectiveOutliersOnly, outliers, filtered, sort]
  );
  const shown = ranked.slice(0, visible);

  function resetPaging<T>(setter: (v: T) => void) {
    return (v: T) => {
      setter(v);
      setVisible(PAGE_SIZE);
    };
  }

  function toggleSelectMode() {
    setSelectMode((v) => !v);
    setSelectedIds(new Set());
  }

  function toggleSelected(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function favouriteSelected() {
    const ids = [...selectedIds];
    if (ids.length === 0) return;
    setFavouriting(true);
    // A favourite is a single cheap row write, not an external API call, so there's no rate-limit reason to do these one at a time.
    const results = await Promise.all(
      ids.map((id) =>
        fetch(`/api/outlier/posts/${id}/favourite`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ favourited: true }),
        }).then((res) => res.ok)
      )
    );
    const successCount = results.filter(Boolean).length;
    setFavouriting(false);
    if (successCount > 0) toast(`Favourited ${successCount} post${successCount === 1 ? "" : "s"}.`, "success");
    if (successCount < ids.length) toast(`${ids.length - successCount} couldn't be favourited.`, "error");
    setSelectMode(false);
    setSelectedIds(new Set());
    router.refresh();
  }

  const sortLabel = SORT_OPTIONS.find((o) => o.value === sort)?.label.toLowerCase() ?? "score";
  const hasPosts = allPosts.length > 0;
  const includingUnder2x = !effectiveOutliersOnly && !noOutliersYet && outliers.length < filtered.length;

  return (
    <AppMain>
      <PageHeader
        eyebrow="Feed"
        line1="Top"
        line2="outliers"
        sub={
          !hasPosts
            ? undefined
            : noOutliersYet
              ? "No posts have crossed 2× yet: showing everything pulled."
              : `${above2x} post${above2x === 1 ? "" : "s"} above 2× across ${creators.length} creator${creators.length === 1 ? "" : "s"}, ranked by ${sortLabel}.`
        }
        actions={
          // One primary per view: while there are no posts the empty panel holds it.
          creators.length > 0 ? (
            <>
              {hasPosts && (
                <Button variant="ghost" onClick={toggleSelectMode} aria-pressed={selectMode}>
                  {selectMode ? "Cancel" : "Select"}
                </Button>
              )}
              <AddCreatorButton variant={hasPosts ? "primary" : "ghost"} />
            </>
          ) : undefined
        }
      />

      {hasPosts && (
        <Toolbar label="Filter posts">
          {platformsPresent.length > 1 && (
            <>
              <ToolbarGroup label="Platform">
                <FilterPill on={platformFilter === null} onClick={() => resetPaging(setPlatformFilter)(null)}>
                  All
                </FilterPill>
                {platformsPresent.map((p) => (
                  <FilterPill key={p} on={platformFilter === p} onClick={() => resetPaging(setPlatformFilter)(platformFilter === p ? null : p)}>
                    {getPlatformLabel(p)}
                  </FilterPill>
                ))}
              </ToolbarGroup>
              <ToolbarDivider />
            </>
          )}
          <FilterMenu
            label="Creator"
            value={creatorFilter}
            onChange={resetPaging(setCreatorFilter)}
            options={[{ value: "all", label: "All creators" }, ...creators.map((c) => ({ value: c.id, label: c.displayName }))]}
          />
          <FilterMenu
            label="Hook style"
            value={hookFilter}
            onChange={resetPaging(setHookFilter)}
            options={[{ value: "all", label: "Any hook style" }, ...hookOptions.map(([key, label]) => ({ value: key, label }))]}
          />
          <FilterMenu label="Date range" value={range} onChange={resetPaging(setRange)} options={RANGE_OPTIONS} />
          <ToolbarRight>
            <ToolbarNote>Score ≥ 2× only</ToolbarNote>
            <Switch checked={effectiveOutliersOnly} onChange={resetPaging(setOutliersOnly)} label="Score at least 2x only" disabled={noOutliersYet} />
            <FilterMenu label="Sort" prefix="Sort: " value={sort} onChange={resetPaging(setSort)} options={SORT_OPTIONS} align="right" />
          </ToolbarRight>
        </Toolbar>
      )}

      {!hasPosts ? (
        creators.length === 0 ? (
          <EmptyPanel title="Nothing to show yet" action={<AddCreatorButton variant="primary" />}>
            Add a creator to your watchlist to start seeing their posts ranked here.
          </EmptyPanel>
        ) : (
          <EmptyPanel title="No posts pulled yet" action={<PullHandlesButton handles={creators.flatMap((c) => c.handles)} variant="primary" icon="refresh" />}>
            Your watchlist is set up. Pull now to start scoring posts against each creator&rsquo;s own median.
          </EmptyPanel>
        )
      ) : ranked.length === 0 && needsAll ? (
        <Quiet>Loading every post…</Quiet>
      ) : ranked.length === 0 ? (
        <EmptyPanel title="No posts match these filters">Try a different creator, hook style or date range.</EmptyPanel>
      ) : (
        <>
          <PostGrid>
            {shown.map((post) => {
              const creator = creatorById.get(post.creatorId);
              const handle = creator?.handles.find((h) => h.platform === post.platform)?.handle ?? "";
              return (
                <PostCard
                  key={post.id}
                  href={`/outlier/video/${post.id}`}
                  platform={getPlatformLabel(post.platform)}
 transcript={transcriptState(post)}
                  flag={flagFor(post)}
                  thumbnail={post.thumbnailUrl}
                  caption={post.caption.split("\n")[0]}
                  handle={handle}
                  date={post.postedAt}
                  score={formatScore(post.score)}
                  isOutlier={post.score >= OUTLIER_THRESHOLD}
                  views={formatCompact(post.views)}
                  engagement={`${post.engagement.toFixed(1)}%`}
                  selectMode={selectMode}
                  selected={selectedIds.has(post.id)}
                  onToggle={() => toggleSelected(post.id)}
                />
              );
            })}
          </PostGrid>
          <div className={f.more}>
            {visible < ranked.length && (
              <Button variant="ghost" onClick={() => setVisible((v) => v + PAGE_SIZE)}>
                Show {Math.min(PAGE_SIZE, ranked.length - visible)} more
              </Button>
            )}
            <Quiet>
              Showing {shown.length} of {ranked.length}
              {includingUnder2x ? ", including posts under 2×" : ""}
            </Quiet>
          </div>
        </>
      )}

      {selectMode && selectedIds.size > 0 && (
        <div className={f.selectBar} role="region" aria-label="Selected posts">
          <span className={f.selectCount} aria-live="polite">
            {selectedIds.size} selected
          </span>
          <Button variant="primary" size="sm" onClick={favouriteSelected} disabled={favouriting}>
            {favouriting ? "Favouriting…" : "Favourite all"}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setSelectedIds(new Set())}>
            Clear
          </Button>
        </div>
      )}
    </AppMain>
  );
}
