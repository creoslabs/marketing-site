import type { Collection, Creator, Post } from "../data";
import type { PostRow } from "../live-data";
import { getPlatformLabel } from "../data";
import { formatCompact, formatScore } from "../format";
import { SendToMenu } from "@/components/integrations/send-to-menu";
import { CollectionMenu } from "../collection-menu";
import { AnalyzePostButton, FavouriteButton, OpenOnPlatformButton, RepurposeButton } from "./video-actions";
import { AppMain } from "@/components/app/ui";
import { BackLink, Callout, Panel, PanelHead } from "@/components/signal/signal-ui";
import { PlatformLogo, PostStage } from "@/components/outlier/post-card";
import { AUTO_ANALYZE_MIN_MULTIPLE, TRANSCRIPT_LABEL, transcriptState } from "@/lib/outlier/auto-analysis";
import { FeatureCard, FeatureText, Indeterminate, Person, Quiet, ScoreNumber, Tag, cx } from "@/components/outlier/outlier-ui";
import v from "./post.module.css";

// Outlier Post: one post, scored against its creator's own running median. Signal styling only (the Signal frames do not apply to
// Outlier): the focal point is the cream "Outlier score" card; the post sits on a dark stage at its own ratio on the left; the structure and
// caption follow the score; the transcript is the rail. Presentational: every value comes from props.

export type PostViewRow = Pick<PostRow, "url" | "video_url" | "thumbnail_url" | "platform" | "analysis_status" | "analysis_error" | "transcript" | "beats" | "hook_tags" | "saves" | "followers">;

export type PostViewProps = {
  post: Post;
  creator: Creator;
  rank: number;
  outOf: number;
  row: PostViewRow;
  collections: Collection[];
};

function parseSeconds(tc: string): number | null {
  const m = tc.match(/(\d+):(\d{2})\s*[–-]\s*(\d+):(\d{2})/);
  if (!m) return null;
  return Number(m[3]) * 60 + Number(m[4]) - (Number(m[1]) * 60 + Number(m[2]));
}

// The beat bar's fills: the hook (the first beat) is the accent; the others alternate two neutrals. Each beat is also named in text.
const BEAT_FILL = ["accent", "ink", "track"] as const;
const beatFill = (i: number) => (i === 0 ? BEAT_FILL[0] : BEAT_FILL[1 + ((i - 1) % 2)]);

export function PostView({ post, creator, rank, outOf, row, collections }: PostViewProps) {
  const handle = creator.handles.find((h) => h.platform === post.platform)?.handle ?? creator.handles[0]?.handle ?? "";
  const platform = getPlatformLabel(post.platform);
  const firstLine = post.caption.split("\n")[0]?.replace(/#\S+/g, "").trim();

  // Every thumbnail is 9:16 with rounded corners (Outlier tracks short-form: reels, TikToks and Shorts).
  const state = transcriptState({ platform: post.platform, analysisStatus: row.analysis_status, score: post.score });

  const transcript = row.transcript ?? [];
  const beats = row.beats ?? [];
  const hookTags = row.hook_tags ?? [];
  const status = row.analysis_status;
  const canAnalyse = Boolean(row.video_url) || row.platform === "TT";
  const wordCount = transcript.reduce((sum, line) => sum + line.text.split(/\s+/).filter(Boolean).length, 0);
  const beatWeights = beats.map((b) => Math.max(1, parseSeconds(b.timecode) ?? 1));
  const hashtags = post.caption.match(/#\S+/g) ?? [];
  const captionText = post.caption.replace(/#\S+/g, "").trim();

  // The three figures that explain the score are set large; the rest sit in one quiet row beneath.
  const keyFigures = [
    { label: "Views", value: formatCompact(post.views), note: "At the last pull" },
    { label: "Median", value: formatCompact(post.median), note: "This creator’s baseline" },
    { label: "Engagement", value: `${post.engagement.toFixed(1)}%`, note: "Interactions ÷ views" },
  ];
  const moreFigures = [
    { label: "Likes", value: formatCompact(post.likes) },
    { label: "Comments", value: post.comments.toLocaleString() },
    { label: "Shares", value: formatCompact(post.shares) },
    ...(row.saves != null ? [{ label: "Saves", value: formatCompact(row.saves) }] : []),
    ...(row.followers != null ? [{ label: "Followers", value: formatCompact(row.followers) }] : []),
  ];

  const meta = [platform, post.postedAt, post.duration].filter(Boolean).join(" · ");

  return (
    <AppMain>
      <h1 className={v.srOnly}>
        Post by @{handle}
        {firstLine ? `: ${firstLine}` : ""}
      </h1>

      <div className={v.head}>
        <BackLink href="/outlier/feed">Feed</BackLink>
        <div className={v.headRow}>
          <Person initials={creator.initials} avatarUrl={creator.avatarUrl} name={`@${handle}`} meta={meta} href={`/outlier/creators/${creator.id}`} size={34} />
          <div className={v.actions}>
            <SendToMenu kind="outlier" id={post.id} product="outlier" />
            <CollectionMenu postId={post.id} collections={collections} />
            <RepurposeButton postId={post.id} ready={status === "done"} />
          </div>
        </div>
      </div>

      <div className={v.frame}>
      <div className={v.body}>
        <div className={v.media}>
          <div className={v.stage}>
            <PostStage src={row.thumbnail_url} imageSizes="300px" label={`Thumbnail of the post${firstLine ? `: ${firstLine}` : ""}`} />
          </div>
          <div className={v.mediaActions}>
            <FavouriteButton postId={post.id} initialFavourited={post.favourite} />
            <OpenOnPlatformButton label={platform} url={row.url} />
          </div>
        </div>

        <div className={v.main}>
          <FeatureCard aria-label="Outlier score">
            <div className={v.scoreRow}>
              <ScoreNumber value={formatScore(post.score)} unit="Outlier score" />
              <span className={v.rank}>
                <PlatformLogo platform={platform} size={16} />#{rank} of {outOf} from @{handle}
              </span>
            </div>
            <FeatureText>
              <b>{formatCompact(post.views)}</b> views ÷ <b>{formatCompact(post.median)}</b> running median
            </FeatureText>
            <hr className={v.rule} />
            <dl className={v.keyStats} aria-label="Key figures">
              {keyFigures.map((f) => (
                <div key={f.label} className={v.keyStat}>
                  <dt className={v.statLabel}>{f.label}</dt>
                  <dd className={v.keyValue}>{f.value}</dd>
                  <dd className={v.statNote}>{f.note}</dd>
                </div>
              ))}
            </dl>
            <hr className={v.rule} />
            <dl className={v.moreStats} aria-label="More figures">
              {moreFigures.map((f) => (
                <div key={f.label} className={v.moreStat}>
                  <dt className={v.statLabel}>{f.label}</dt>
                  <dd className={v.moreValue}>{f.value}</dd>
                </div>
              ))}
            </dl>
          </FeatureCard>

          <Panel aria-label="Structure">
            <PanelHead title="Structure" sub={beats.length > 0 ? `${beats.length} beats${post.duration ? ` · ${post.duration}` : ""}` : status === "analyzing" ? "Analysing" : (TRANSCRIPT_LABEL[state]?.short ?? undefined)} />

            {status === "failed" && (
              <div className={v.block}>
                <Callout tone="bad" title="Analysis failed.">
                  {row.analysis_error || "Something went wrong while analysing this post."}
                </Callout>
              </div>
            )}

            {beats.length > 0 ? (
              <>
                <div className={v.beatBar} aria-hidden="true">
                  {beats.map((beat, i) => (
                    <div key={beat.name + beat.timecode} className={v.beatSeg} style={{ flexGrow: beatWeights[i] }}>
                      <span className={v.beatFill} data-fill={beatFill(i)} />
                      <span className={cx(v.beatName, i === 0 && v.beatNameHook)}>{beat.name}</span>
                    </div>
                  ))}
                </div>
                <ol className={v.beats} aria-label="Beats">
                  {beats.map((beat, i) => (
                    <li key={beat.name + beat.timecode} className={v.beat}>
                      <span className={v.beatFill} data-fill={beatFill(i)} data-swatch aria-hidden="true" />
                      <div className={v.beatText}>
                        <p className={v.beatHead}>
                          <span className={v.beatTitle}>{beat.name}</span>
                          <span className={v.beatTime}>
                            {beat.timecode}
                            {i === 0 && " · Hook"}
                          </span>
                        </p>
                        <p className={v.beatBody}>{beat.analysis}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              </>
            ) : status === "analyzing" ? (
              <div className={v.block}>
                <Quiet>Transcribing the audio and finding the hook, structure and beats.</Quiet>
                <Indeterminate label="Analysing this post" />
                <div>
                  <AnalyzePostButton postId={post.id} status={status} />
                </div>
              </div>
            ) : canAnalyse ? (
              <div className={v.block}>
                {status !== "failed" && (
                  <Quiet>
                    {state === "due"
                      ? `Due to be transcribed on the next pull of @${handle}: it is at ${AUTO_ANALYZE_MIN_MULTIPLE}× the creator’s median or more and not analysed yet (one post is picked each pull). You can transcribe it now.`
                      : `Not analysed yet. Outlier transcribes by itself only the best post at ${AUTO_ANALYZE_MIN_MULTIPLE}× the creator’s median or more on each pull; this one waits until you ask. Transcribe the audio to find the hook, structure and beats.`}
                  </Quiet>
                )}
                <div>
                  <AnalyzePostButton postId={post.id} status={status} />
                </div>
              </div>
            ) : (
              <Quiet>{post.platform === "YT" ? "YouTube Shorts can’t be transcribed: there is no video file to read, so there is no transcript or structure." : "No downloadable video for this post, so its structure can’t be analysed."}</Quiet>
            )}

            {hookTags.length > 0 && (
              <div className={v.hookTags}>
                <span className={v.overline}>Hook style</span>
                <ul className={v.tagList}>
                  {hookTags.map((tag) => (
                    <li key={tag}>
                      <Tag href={`/outlier/tags/${encodeURIComponent(tag)}`}>{tag}</Tag>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Panel>

          <Panel aria-label="Caption">
            <PanelHead title="Caption" />
            <p className={v.caption}>{captionText || "No caption."}</p>
            {hashtags.length > 0 && (
              <ul className={cx(v.tagList, v.hashtags)} aria-label="Hashtags">
                {hashtags.map((tag, i) => (
                  <li key={`${tag}-${i}`}>
                    <Tag>{tag}</Tag>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <Panel as="aside" aria-label="Transcript" className={v.rail}>
          <PanelHead title="Transcript" sub={transcript.length > 0 ? `Auto · ${wordCount} words` : undefined} />
          {transcript.length === 0 ? (
            <Quiet>{status === "analyzing" ? "Transcribing now." : canAnalyse ? "No transcript yet. It appears once the post is analysed." : "No transcript: this post has no downloadable video."}</Quiet>
          ) : (
            <ol className={v.lines}>
              {transcript.map((line, i) => (
                <li key={`${line.t}-${i}`} className={cx(v.line, line.isHook && v.lineHook)}>
                  <span className={v.lineTime}>{line.t}</span>
                  <span className={v.lineText}>
                    {line.isHook && <span className={v.overline}>Hook</span>}
                    {line.text}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </Panel>
      </div>
      </div>
    </AppMain>
  );
}
