import { transcriptState } from "@/lib/outlier/auto-analysis";
import type { ReactNode } from "react";
import type { Creator, Job, Post, RepurposeSummary } from "./data";
import type { HookStylePattern, PostSummary } from "./live-data";
import type { PullFailureGroup } from "./pull-errors";
import { getPlatformLabel } from "./data";
import { formatCompact, formatScore } from "./format";
import { relativeTime } from "@/lib/relative-time";
import { AddCreatorButton, PullHandlesButton } from "./creator-actions";
import { OnboardingChecklist } from "./onboarding-checklist";
import { Greeting, TodayLine } from "@/app/signal/dashboard/greeting";
import { AppMain, Button, PageHeader } from "@/components/app/ui";
import { Skeleton } from "@/components/app/skeletons";
import { Callout, Panel, PanelHead } from "@/components/signal/signal-ui";
import { PlatformLogo, PostCard, PostGrid, PostStage } from "@/components/outlier/post-card";
import { EmptyPanel, FeatureActions, FeatureCard, FeatureText, Figures, Indeterminate, InversePill, Item, ItemTitle, Person, Quiet, Rail, RowItem, Rows, ScoreNumber, SectionHead, TextLink, TopRow } from "@/components/outlier/outlier-ui";
import Link from "next/link";
import h from "./home.module.css";

// Outlier Home. Closest approved screen: Signal Overview (Figma 1:2352 dark, 2024:3 light), "Summary and list". One purpose: see what broke
// out since the last visit. The focal point is the cream "Top outlier" card; the rail holds the pattern worth taking and what is running;
// the next best posts and the lists that need action sit below.

export type HomeData = {
  firstName: string | null;
  creators: Creator[];
  topPosts: Post[];
  summary: PostSummary;
  jobs: Job[];
  paused: PullFailureGroup | null;
  recentRepurposes: RepurposeSummary[];
  topPattern: HookStylePattern | null;
};

function handleFor(creator: Creator | undefined, post: Post) {
  return creator?.handles.find((x) => x.platform === post.platform)?.handle ?? creator?.handles[0]?.handle ?? "";
}

export function HomeView({ data, notices, patternAction }: { data: HomeData; notices?: ReactNode; patternAction?: ReactNode }) {
  const { firstName, creators, topPosts, summary, jobs, paused, recentRepurposes, topPattern } = data;
  const creatorById = new Map(creators.map((c) => [c.id, c]));
  const allHandles = creators.flatMap((c) => c.handles);
  const running = jobs.filter((j) => j.state === "running");
  const thin = creators.filter((c) => c.handles.some((x) => x.thin));
  const hasPosts = summary.total > 0;
  const best = topPosts[0] ?? null;
  const next = topPosts.slice(1, 5);
  const bestCreator = best ? creatorById.get(best.creatorId) : undefined;
  const onboarding = <OnboardingChecklist creators={creators} hasPost={hasPosts} hasAnalyzed={summary.anyAnalyzed} bestPost={best} />;

  const header = (
    <PageHeader
      eyebrow={<TodayLine />}
      large
      line1={<Greeting firstName={firstName} />}
      line2={firstName || undefined}
      sub={hasPosts ? `${summary.outlierCount} outlier${summary.outlierCount === 1 ? "" : "s"} across ${summary.total} posts from ${creators.length} creator${creators.length === 1 ? "" : "s"}.` : "Nothing pulled yet."}
      actions={
        creators.length > 0 ? (
          <>
            <AddCreatorButton variant="ghost" />
            <PullHandlesButton handles={allHandles} variant="primary" icon="refresh" />
          </>
        ) : undefined
      }
    />
  );

  if (creators.length === 0) {
    return (
      <AppMain>
        {header}
        <div className={h.narrow}>{onboarding}</div>
      </AppMain>
    );
  }

  return (
    <AppMain>
      {header}

      {(notices || paused) && (
        <div className={h.notices}>
          {paused && (
            <Callout tone="bad" title="Pulls are paused.">
              {paused.kind === "limit" ? "The monthly limit for fetching posts was reached" : "Fetching posts is failing on our side"}: {paused.jobs.length} pull{paused.jobs.length === 1 ? "" : "s"} failed. Your posts and scores are safe.{" "}
              <TextLink href="/outlier/progress">See what failed</TextLink>
            </Callout>
          )}
          {notices}
        </div>
      )}

      {onboarding}

      <TopRow label="Top outlier and what to look at">
        {best ? (
          <FeatureCard kicker="Top outlier" aria-label="Top outlier">
            <div className={h.bestBody}>
              <Link href={`/outlier/video/${best.id}`} className={h.bestStage} aria-label={`Open the post: ${best.caption.split("\n")[0]}`}>
                <PostStage src={best.thumbnailUrl} imageSizes="200px" />
              </Link>
              <div className={h.bestText}>
                <div className={h.bestMeta}>
                  <PlatformLogo platform={getPlatformLabel(best.platform)} size={22} />
                  <Person initials={bestCreator?.initials ?? "?"} avatarUrl={bestCreator?.avatarUrl} name={`@${handleFor(bestCreator, best)}`} meta={best.postedAt} size={24} />
                </div>
                <ItemTitle>{best.caption.split("\n")[0] || "Untitled post"}</ItemTitle>
                <ScoreNumber value={formatScore(best.score)} unit="Outlier score" />
                <FeatureText>
                  <b>{formatCompact(best.views)}</b> views against a running median of <b>{formatCompact(best.median)}</b> for this creator on {getPlatformLabel(best.platform)}.
                </FeatureText>
                <Figures
                  label="Top outlier figures"
                  items={[
                    { label: "Engagement", value: `${best.engagement.toFixed(1)}%` },
                    { label: "Hook style", value: best.hookTags[0] ?? "Not analysed" },
                  ]}
                />
                <FeatureActions>
                  <InversePill href={`/outlier/video/${best.id}`}>Open post</InversePill>
                </FeatureActions>
              </div>
            </div>
          </FeatureCard>
        ) : (
          <EmptyPanel title="No posts pulled yet" action={<PullHandlesButton handles={allHandles} variant="primary" icon="refresh" />}>
            Pull your watchlist to start scoring posts against each creator&rsquo;s own median.
          </EmptyPanel>
        )}

        <Rail>
          {topPattern && (
            <Panel aria-label="Pattern worth taking">
              <PanelHead overline="Pattern worth taking" title={topPattern.tag} sub={`Beat the median for all ${topPattern.creatorCount} creators who used it, averaging ${formatScore(topPattern.avgScore)}.`} />
              <div className={h.actions}>
                {patternAction ?? null}
                <Button variant="ghost" size="sm" href="/outlier/trends">
                  See in Trends
                </Button>
              </div>
            </Panel>
          )}

          <Panel aria-label="Processing now">
            <PanelHead title="Processing now" action={<TextLink href="/outlier/progress">Progress</TextLink>} />
            {running.length > 0 ? (
              <Rows label="Running pulls">
                {running.map((job) => {
                  const c = creatorById.get(job.creatorId);
                  return (
                    <RowItem key={job.id}>
                      <div className={h.job}>
                        <Person initials={c?.initials ?? "?"} avatarUrl={c?.avatarUrl} name={`@${job.handle}`} meta={`${job.scope} · ${job.stage}`} size={26} />
                        <Indeterminate label={`Pulling @${job.handle}`} />
                      </div>
                    </RowItem>
                  );
                })}
              </Rows>
            ) : (
              <Quiet>{paused ? "Nothing running: pulls are paused until the limit resets." : "Nothing running right now."}</Quiet>
            )}
          </Panel>
        </Rail>
      </TopRow>

      {next.length > 0 && (
        <section className={h.section} aria-labelledby="home-top">
          <SectionHead id="home-top" title="Today’s top outliers" sub="Ranked by score against each creator’s own median." action={{ href: "/outlier/feed", label: `All ${summary.total} in Feed` }} />
          <PostGrid cols={4}>
            {next.map((post) => {
              const c = creatorById.get(post.creatorId);
              return (
                <PostCard
                  key={post.id}
                  href={`/outlier/video/${post.id}`}
                  platform={getPlatformLabel(post.platform)}
 transcript={transcriptState(post)}
                  flag={post.thin ? { text: "Thin history", warn: true } : { text: post.duration }}
                  thumbnail={post.thumbnailUrl}
                  caption={post.caption.split("\n")[0]}
                  handle={handleFor(c, post)}
                  date={post.postedAt}
                  score={formatScore(post.score)}
                  isOutlier={post.score >= 2}
                  views={formatCompact(post.views)}
                  engagement={`${post.engagement.toFixed(1)}%`}
                />
              );
            })}
          </PostGrid>
        </section>
      )}

      {(thin.length > 0 || recentRepurposes.length > 0) && (
        <div className={h.lists}>
          {thin.length > 0 && (
            <Panel aria-label="Needs attention">
              <PanelHead title="Needs attention" sub="Too few posts for a reliable median yet." />
              <Rows>
                {thin.map((creator) => {
                  const handle = creator.handles.find((x) => x.thin)!;
                  return (
                    <RowItem
                      key={creator.id}
                      side={
                        <PullHandlesButton handles={[handle]} variant="ghost" size="sm">
                          Pull more
                        </PullHandlesButton>
                      }
                    >
                      <Person initials={creator.initials} avatarUrl={creator.avatarUrl} name={creator.displayName} meta={`${handle.postCount} posts on ${getPlatformLabel(handle.platform)}`} href={`/outlier/creators/${creator.id}`} />
                    </RowItem>
                  );
                })}
              </Rows>
            </Panel>
          )}

          {recentRepurposes.length > 0 && (
            <Panel aria-label="Your recent repurposes">
              <PanelHead title="Recent repurposes" />
              <Rows>
                {recentRepurposes.map((item) => {
                  const c = creatorById.get(item.creatorId);
                  return (
                    <RowItem key={item.id} side={relativeTime(item.createdAtIso)}>
                      <Item href={`/outlier/repurpose/${item.id}`} name={item.title} meta={`From @${c?.handles[0]?.handle ?? "a tracked creator"} · ${formatScore(item.sourceScore)}`} />
                    </RowItem>
                  );
                })}
              </Rows>
            </Panel>
          )}
        </div>
      )}
    </AppMain>
  );
}

export function PatternActionFallback() {
  return <Skeleton style={{ width: 150, height: 32, borderRadius: "var(--sg-radius-pill)" }} />;
}
