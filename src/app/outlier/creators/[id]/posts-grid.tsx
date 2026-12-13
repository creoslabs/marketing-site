"use client";

import { transcriptState } from "@/lib/outlier/auto-analysis";
import { useMemo, useState } from "react";
import type { Post } from "../../data";
import { getPlatformLabel } from "../../data";
import { formatCompact, formatScore } from "../../format";
import { Button } from "@/components/app/ui";
import { PostCard, PostGrid } from "@/components/outlier/post-card";
import { EmptyPanel, FilterPill, SectionHead, ToolbarGroup } from "@/components/outlier/outlier-ui";
import m from "./creator.module.css";

const PAGE_SIZE = 20;
type Order = "score" | "recent";

// A creator's posts: top score by default, most recent, or outliers only. A section title with its filter pills, then the post grid.
export function CreatorPosts({ posts, creator }: { posts: Post[]; creator: { initials: string; avatarUrl: string | null; handleFor: Record<string, string> } }) {
  const [order, setOrder] = useState<Order>("score");
  const [outliersOnly, setOutliersOnly] = useState(false);
  const [visible, setVisible] = useState(PAGE_SIZE);

  const outlierCount = useMemo(() => posts.filter((p) => p.score >= 2).length, [posts]);
  const ranked = useMemo(() => {
    const base = outliersOnly ? posts.filter((p) => p.score >= 2) : posts;
    return [...base].sort((a, b) => (order === "score" ? b.score - a.score : new Date(b.postedAtIso).getTime() - new Date(a.postedAtIso).getTime()));
  }, [posts, order, outliersOnly]);
  const shown = ranked.slice(0, visible);

  return (
    <section className={m.section} aria-labelledby="creator-posts-title">
      <div className={m.sectionRow}>
        <SectionHead id="creator-posts-title" title="Posts" sub={posts.length > 0 ? `${posts.length} post${posts.length === 1 ? "" : "s"} scored against this creator’s own median.` : undefined} />
        {posts.length > 0 && (
          <ToolbarGroup label="Order and filter posts">
            <FilterPill on={order === "score"} onClick={() => setOrder("score")}>
              Top score
            </FilterPill>
            <FilterPill on={order === "recent"} onClick={() => setOrder("recent")}>
              Most recent
            </FilterPill>
            <FilterPill on={outliersOnly} count={outlierCount} onClick={() => setOutliersOnly((v) => !v)}>
              Above 2× only
            </FilterPill>
          </ToolbarGroup>
        )}
      </div>

      {posts.length === 0 ? (
        <EmptyPanel title="No posts pulled yet">Pull this creator and their posts appear here, each scored against their own median.</EmptyPanel>
      ) : ranked.length === 0 ? (
        <EmptyPanel
          title="No posts above 2× yet"
          action={
            <Button variant="ghost" size="sm" onClick={() => setOutliersOnly(false)}>
              Show every post
            </Button>
          }
        >
          None of this creator&rsquo;s pulled posts has reached twice their median.
        </EmptyPanel>
      ) : (
        <>
          <PostGrid>
            {shown.map((post) => (
              <PostCard
                key={post.id}
                href={`/outlier/video/${post.id}`}
                platform={getPlatformLabel(post.platform)}
 transcript={transcriptState(post)}
                flag={post.thin ? { text: "Thin history", warn: true } : { text: post.duration }}
                thumbnail={post.thumbnailUrl}
                caption={post.caption.split("\n")[0]}
                handle={creator.handleFor[post.platform] ?? ""}
                date={post.postedAt}
                score={formatScore(post.score)}
                isOutlier={post.score >= 2}
                views={formatCompact(post.views)}
                engagement={`${post.engagement.toFixed(1)}%`}
              />
            ))}
          </PostGrid>
          <div className={m.more}>
            {visible < ranked.length && (
              <Button variant="ghost" onClick={() => setVisible((v) => v + PAGE_SIZE)}>
                Show {Math.min(PAGE_SIZE, ranked.length - visible)} more
              </Button>
            )}
            <span className={m.count}>
              Showing {shown.length} of {ranked.length}
            </span>
          </div>
        </>
      )}
    </section>
  );
}
