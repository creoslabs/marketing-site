"use client";

import { transcriptState } from "@/lib/outlier/auto-analysis";
import { useState } from "react";
import type { Collection, Creator, Post } from "../data";
import { getPlatformLabel } from "../data";
import { formatCompact, formatScore } from "../format";
import { CollectionMenu, NewCollectionButton } from "../collection-menu";
import { AppMain, Button, PageHeader } from "@/components/app/ui";
import { PostCard, PostGrid } from "@/components/outlier/post-card";
import { EmptyPanel, FilterPill, Toolbar, ToolbarGroup } from "@/components/outlier/outlier-ui";
import v from "./favourites.module.css";

// Favourites, in the Signal v2 language (Browse: header, one filter row of collections, a grid of cream post cards). One purpose: get back
// to a saved post. Each card carries its collection control.
export function FavouritesGrid({ posts, creators, collections }: { posts: Post[]; creators: Creator[]; collections: Collection[] }) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const creatorById = new Map(creators.map((c) => [c.id, c]));
  const visiblePosts = activeId ? posts.filter((p) => collections.find((c) => c.id === activeId)?.postIds.includes(p.id)) : posts;

  return (
    <AppMain>
      <PageHeader
        eyebrow="Favourites"
        line1="Saved"
        line2="posts"
        sub={`${posts.length} saved · ${collections.length} collection${collections.length === 1 ? "" : "s"}`}
        actions={posts.length > 0 ? <NewCollectionButton primary /> : undefined}
      />

      {posts.length === 0 ? (
        <EmptyPanel
          title="No favourites yet"
          action={
            <div className={v.actions}>
              <Button variant="primary" href="/outlier/feed">
                Browse top outliers
              </Button>
              <NewCollectionButton />
            </div>
          }
        >
          Star a post from its page to save it here, then group favourites into collections such as &ldquo;hooks to steal&rdquo; or &ldquo;Q4 ideas&rdquo;.
        </EmptyPanel>
      ) : (
        <>
          <Toolbar>
            <ToolbarGroup label="Collection">
              <FilterPill on={activeId === null} count={posts.length} onClick={() => setActiveId(null)}>
                All
              </FilterPill>
              {collections.map((c) => (
                <FilterPill key={c.id} on={activeId === c.id} count={c.postIds.length} onClick={() => setActiveId(c.id)}>
                  {c.name}
                </FilterPill>
              ))}
            </ToolbarGroup>
          </Toolbar>

          {visiblePosts.length === 0 ? (
            <EmptyPanel title="Nothing in this collection yet">Add a favourite to it from its card&rsquo;s + button.</EmptyPanel>
          ) : (
            <PostGrid>
              {visiblePosts.map((post) => {
                const creator = creatorById.get(post.creatorId);
                const handle = creator?.handles.find((h) => h.platform === post.platform)?.handle ?? "";
                return (
                  <PostCard
                    key={post.id}
                    href={`/outlier/video/${post.id}`}
                    platform={getPlatformLabel(post.platform)}
 transcript={transcriptState(post)}
                    flag={post.thin ? { text: "Thin history", warn: true } : { text: post.duration }}
                    thumbnail={post.thumbnailUrl}
                    caption={post.caption.split("\n")[0]}
                    handle={handle}
                    date={post.postedAt}
                    score={formatScore(post.score)}
                    isOutlier={post.score >= 2}
                    views={formatCompact(post.views)}
                    engagement={`${post.engagement.toFixed(1)}%`}
                    overlay={<CollectionMenu postId={post.id} collections={collections} trigger="icon" />}
                  />
                );
              })}
            </PostGrid>
          )}
        </>
      )}
    </AppMain>
  );
}
