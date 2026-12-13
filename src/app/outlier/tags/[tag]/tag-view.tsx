import { transcriptState } from "@/lib/outlier/auto-analysis";
import type { Creator, Post } from "../../data";
import { getPlatformLabel } from "../../data";
import { formatCompact, formatScore } from "../../format";
import { AddCreatorButton, BatchRepurposeButton } from "../../creator-actions";
import { AppMain, PageHeader } from "@/components/app/ui";
import { BackLink, Callout, ItemList, Panel, PanelHead } from "@/components/signal/signal-ui";
import { PostCard, PostGrid } from "@/components/outlier/post-card";
import { EmptyPanel, Rail } from "@/components/outlier/outlier-ui";
import t from "./tag.module.css";

// One hook style across the whole watchlist, in the Signal v2 language: a grid of cream post cards beside a rail with the figures. One
// purpose: see who else uses this hook and how well it does. `posts` arrive ranked by score.
export function HookTagView({ label, posts, creators }: { label: string; posts: Post[]; creators: Creator[] }) {
  const creatorById = new Map(creators.map((c) => [c.id, c]));
  const above2x = posts.filter((p) => p.score >= 2);
  const avgScore = posts.length > 0 ? posts.reduce((sum, p) => sum + p.score, 0) / posts.length : 0;
  const creatorsUsing = new Set(posts.map((p) => p.creatorId)).size;

  return (
    <AppMain>
      <BackLink href="/outlier/feed">Feed</BackLink>

      <PageHeader
        eyebrow="Hook style"
        line1={`“${label}”`}
        sub={posts.length > 0 ? `${posts.length} post${posts.length === 1 ? "" : "s"} across your watchlist ${posts.length === 1 ? "uses" : "use"} this hook, ranked by score.` : undefined}
        actions={posts.length > 0 ? <BatchRepurposeButton posts={posts} variant="primary" size="md" /> : undefined}
      />

      {posts.length === 0 ? (
        <EmptyPanel title="No posts tagged this yet">This hook style hasn&rsquo;t shown up in any analysed post across your watchlist.</EmptyPanel>
      ) : (
        <section className={t.body} aria-label="Posts using this hook style">
          <PostGrid cols={3}>
            {posts.map((post) => {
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
                />
              );
            })}
          </PostGrid>

          <Rail>
            <Panel aria-label="How this hook style performs">
              <PanelHead title="How it performs" />
              <ItemList
                empty="No figures yet."
                items={[
                  { key: "above", label: "Posts above 2×", detail: String(above2x.length) },
                  { key: "avg", label: "Average score", detail: formatScore(avgScore) },
                  { key: "creators", label: "Creators using it", detail: `${creatorsUsing} of ${creators.length}` },
                ]}
              />
              {creatorsUsing < 2 && (
                <div className={t.note}>
                  <Callout title="Only one creator uses this hook so far.">It shows up in Trends once two or more creators use it. Track more creators in this space to see if it holds.</Callout>
                  <AddCreatorButton variant="ghost" size="sm" />
                </div>
              )}
            </Panel>
          </Rail>
        </section>
      )}
    </AppMain>
  );
}
