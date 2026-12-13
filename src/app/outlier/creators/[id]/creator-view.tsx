import Link from "next/link";
import type { Creator, CreatorPatterns, Post } from "../../data";
import type { Cadence } from "@/lib/outlier/handle-health";
import { getPlatformLabel } from "../../data";
import { AddPlatformButton, BatchRepurposeButton, HandleCadenceSelect, PullWithLimit, RemoveHandleButton } from "../../creator-actions";
import { formatCompact, formatScore } from "../../format";
import { NotesField } from "./notes-field";
import { CreatorMoreMenu } from "./creator-menu";
import { CreatorPosts } from "./posts-grid";
import { AppMain, Avatar } from "@/components/app/ui";
import { AccentTitle } from "@/components/signal/accent-title";
import { BackLink, Callout, LinkTabs, Panel, PanelHead, Pill } from "@/components/signal/signal-ui";
import { FeatureCard, FeatureText, Figures, Quiet, Rail, Tag, ToolbarNote, TopRow } from "@/components/outlier/outlier-ui";
import m from "./creator.module.css";

// Outlier Creator: one creator's record. Signal language (capitals title with the accent last word, the cream feature card, flat panels,
// pills), laid out for Outlier's own content. One purpose: how this creator performs against their own median. The focal point is the
// cream "Creator figures" card; the rail holds the hook styles that work for them; the chart, notes and posts follow. Presentational:
// the page loads the data; client parts (actions, notes, posts) hold their own state.

export type CreatorDetailData = {
  creator: Creator;
  posts: Post[];
  patterns: CreatorPatterns;
  cadences: Record<string, Cadence>;
};

export function CreatorView({ data, platform, basePath }: { data: CreatorDetailData; platform?: string; basePath?: string }) {
  const { creator, posts, patterns, cadences } = data;
  const base = basePath ?? `/outlier/creators/${creator.id}`;
  const tabHref = (p: string) => `${base}${base.includes("?") ? "&" : "?"}platform=${p}`;
  const isThin = creator.handles.some((h) => h.thin);
  const multiPlatform = creator.platformStats.length > 1;
  const paused = creator.handles.filter((h) => h.paused);

  // Each platform is scored against its own median, so the chart and post
  // list below only ever show one platform at a time — blending TikTok and
  // Instagram posts into one bar chart would compare two different
  // baselines as if they were the same scale.
  const activePlatform = creator.platformStats.find((st) => st.platform === platform)?.platform ?? creator.platformStats[0]?.platform ?? null;
  const platformPosts = activePlatform ? posts.filter((p) => p.platform === activePlatform) : posts;
  const activeMedian = creator.platformStats.find((st) => st.platform === activePlatform)?.median ?? creator.median;
  const platformName = activePlatform ? getPlatformLabel(activePlatform) : null;

  // Latest 30 posts, oldest → newest, scaled so the median and the 2× line
  // both sit inside the chart.
  const history = [...platformPosts].sort((a, b) => new Date(a.postedAtIso).getTime() - new Date(b.postedAtIso).getTime()).slice(-30);
  const maxViews = Math.max(...history.map((h) => h.views), activeMedian * 2.2, 1);
  const medianPct = (activeMedian / maxViews) * 100;
  const twoXPct = (activeMedian * 2 * 100) / maxViews;
  const historyHits = history.filter((p) => p.score >= 2).length;

  const bestPost = platformPosts.length > 0 ? platformPosts.reduce((b, p) => (p.score > b.score ? p : b), platformPosts[0]) : null;
  const above2x = platformPosts.filter((p) => p.score >= 2).length;
  const trend = creator.medianTrend;
  const maxHookCount = Math.max(...patterns.hookTags.map((t) => t.count), 1);
  const handleFor = Object.fromEntries(creator.handles.map((h) => [h.platform, h.handle]));
  const filename = `${creator.displayName.replace(/\s+/g, "-").toLowerCase()}-posts.csv`;

  return (
    <AppMain>
      <BackLink href="/outlier/creators">Creators</BackLink>

      <header className={m.titleBlock}>
        <div className={m.identity}>
          <Avatar initials={creator.initials} src={creator.avatarUrl} size={48} />
          <div className={m.identityText}>
            <h1 className={m.name}>
              <AccentTitle>{creator.displayName}</AccentTitle>
            </h1>
            <div className={m.handles}>
              {isThin && <Pill tone="amber">Thin history</Pill>}
              {creator.handles.map((h) => (
                <span key={h.id} className={m.handle}>
                  <Tag>
                    {getPlatformLabel(h.platform)} @{h.handle}
                    <RemoveHandleButton handleId={h.id} handle={h.handle} />
                  </Tag>
                  {h.paused && <Pill tone="amber">Paused</Pill>}
                  <HandleCadenceSelect handleId={h.id} handle={h.handle} initial={cadences[h.id] ?? "auto"} />
                </span>
              ))}
            </div>
          </div>
        </div>
        <div className={m.actions}>
          <PullWithLimit handles={creator.handles} />
          <AddPlatformButton creatorId={creator.id} />
          <CreatorMoreMenu creatorId={creator.id} handle={creator.handles[0]?.handle ?? creator.displayName} posts={posts} filename={filename} />
        </div>
      </header>

      {paused.length > 0 && (
        <Callout tone="amber" title={`Scheduled pulls are paused for ${paused.map((h) => `@${h.handle}`).join(", ")}.`}>
          They stopped after several failed pulls in a row. Pull manually to resume.
        </Callout>
      )}

      {multiPlatform && (
        <div className={m.platforms}>
          <LinkTabs
            label="Platform"
            current={tabHref(activePlatform ?? "")}
            items={creator.platformStats.map((stat) => ({ href: tabHref(stat.platform), label: `${getPlatformLabel(stat.platform)} · ${stat.postCount} posts` }))}
          />
          <ToolbarNote>Each platform is scored against its own median, so scores stay comparable across them.</ToolbarNote>
        </div>
      )}

      <TopRow label="Creator figures and hook styles">
        <FeatureCard kicker={multiPlatform && platformName ? `Creator figures · ${platformName}` : "Creator figures"} aria-label="Creator figures">
          <FeatureText>
            {platformPosts.length > 0 ? (
              <>
                <b>{platformPosts.length}</b> pulled post{platformPosts.length === 1 ? "" : "s"}
                {platformName ? ` on ${platformName}` : ""}, each scored as its views divided by this creator&rsquo;s own running median.
              </>
            ) : (
              "No posts pulled yet. Pull this creator to start scoring their posts against their own median."
            )}
          </FeatureText>
          <Figures
            label="Creator figures"
            items={[
              { label: "Median views", value: formatCompact(activeMedian), note: "Running median" },
              { label: "Best 30D", value: formatScore(creator.bestScore), note: bestPost ? bestPost.caption.split("\n")[0] || "Untitled post" : "No posts yet" },
              { label: "Above 2×", value: above2x, note: above2x === 1 ? "Post at twice the median" : "Posts at twice the median" },
              { label: "Cadence", value: creator.cadence, note: trend === null ? "Not enough history for a trend" : `${trend >= 0 ? "+" : "−"}${Math.abs(trend)}% median vs earlier` },
            ]}
          />
        </FeatureCard>

        <Rail>
          <Panel aria-label="Hook styles">
            <PanelHead title="Hook styles" sub={patterns.analyzedCount > 0 ? `From ${patterns.analyzedCount} analysed post${patterns.analyzedCount === 1 ? "" : "s"}.` : undefined} />
            {patterns.analyzedCount === 0 ? (
              <Quiet>No analysed posts yet. Transcribe and analyse one of this creator&rsquo;s posts to see which hooks and beats work for them.</Quiet>
            ) : (
              <div className={m.panelBody}>
                <ul className={m.hooks} aria-label="Hook styles by post count">
                  {patterns.hookTags.map((tag) => (
                    <li key={tag.label} className={m.hook}>
                      <Link href={`/outlier/tags/${encodeURIComponent(tag.label)}`} className={m.hookLink} title={tag.label}>
                        {tag.label}
                      </Link>
                      <span className={m.hookTrack} aria-hidden="true">
                        {/* Data-driven width (layout only). */}
                        <span className={m.hookFill} style={{ width: `${(tag.count / maxHookCount) * 100}%` }} />
                      </span>
                      <span className={m.hookCount}>
                        {tag.count} post{tag.count === 1 ? "" : "s"}
                      </span>
                    </li>
                  ))}
                </ul>
                {patterns.beatNames.length > 0 && (
                  <div className={m.beats}>
                    <p className={m.overline}>Common beats</p>
                    <div className={m.tags}>
                      {patterns.beatNames.map((beat) => (
                        <Tag key={beat.label}>
                          {beat.label} · {beat.count}/{patterns.analyzedCount}
                        </Tag>
                      ))}
                    </div>
                  </div>
                )}
                <div>
                  <BatchRepurposeButton posts={posts} />
                </div>
              </div>
            )}
          </Panel>
        </Rail>
      </TopRow>

      <Panel aria-label="Every post vs their median">
        <PanelHead
          title={`Every post vs their median${multiPlatform && platformName ? ` · ${platformName}` : ""}`}
          sub={history.length > 0 ? `Views for the last ${history.length} post${history.length === 1 ? "" : "s"}, oldest to newest. ${historyHits} reached the 2× line and are in the accent.` : undefined}
        />
        {history.length === 0 ? (
          <Quiet>No posts pulled yet. Views per post need at least a few pulled posts before a median means anything.</Quiet>
        ) : (
          <div className={m.panelBody}>
            <div className={m.chart} role="img" aria-label={`Views for the last ${history.length} posts against a running median of ${formatCompact(activeMedian)}`}>
              {history.map((post) => (
                <div
                  key={post.id}
                  title={`${post.postedAt} · ${formatCompact(post.views)} views · ${formatScore(post.score)}`}
                  className={post.score >= 2 ? `${m.bar} ${m.barHit}` : m.bar}
                  // Data-driven bar height (layout only).
                  style={{ height: `${Math.max(4, (post.views / maxViews) * 100)}%` }}
                />
              ))}
              {/* Data-driven line positions (layout only). */}
              <div className={m.line} style={{ bottom: `${medianPct}%` }} />
              <span className={m.lineLabel} style={{ bottom: `calc(${medianPct}% + 4px)` }}>
                Median {formatCompact(activeMedian)}
              </span>
              {twoXPct <= 100 && (
                <>
                  <div className={`${m.line} ${m.lineTwoX}`} style={{ bottom: `${twoXPct}%` }} />
                  <span className={`${m.lineLabel} ${m.lineLabelTwoX}`} style={{ bottom: `calc(${twoXPct}% + 4px)` }}>
                    2× line
                  </span>
                </>
              )}
            </div>
            <div className={m.axis} aria-hidden="true">
              <span>{history[0].postedAt}</span>
              <span>{history[history.length - 1].postedAt}</span>
            </div>
          </div>
        )}
      </Panel>

      <NotesField creatorId={creator.id} initialNotes={creator.notes} />

      <CreatorPosts posts={platformPosts} creator={{ initials: creator.initials, avatarUrl: creator.avatarUrl, handleFor }} />
    </AppMain>
  );
}
