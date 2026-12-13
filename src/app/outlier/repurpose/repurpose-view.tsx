import type { CSSProperties } from "react";
import Link from "next/link";
import type { Beat, RepurposeDetail } from "../data";
import { formatScore } from "../format";
import { CopyScriptButton } from "./copy-script-button";
import { ShareToggle } from "./share-toggle";
import { AppMain, PageHeader } from "@/components/app/ui";
import { BackLink, Panel, PanelHead } from "@/components/signal/signal-ui";
import { FeatureCard, ItemTitle, Quiet, Rail, TopRow, cx } from "@/components/outlier/outlier-ui";
import r from "./repurpose.module.css";

// A repurposed script beside the post it borrows from. Signal styling only (the Signal frames do not apply to Outlier). The focal point is
// the cream Hook card; the person's topic is the rail; then the original beats and the reworked beats side by side, row for row.
// Presentational: every value comes from props.

export type RepurposeViewProps = {
  detail: RepurposeDetail;
  // The source creator's handle, when the creator is still tracked.
  handle?: string;
  sourceBeats: Beat[];
  sourceWordCount: number | null;
};

export function RepurposeView({ detail, handle, sourceBeats, sourceWordCount }: RepurposeViewProps) {
  const score = formatScore(detail.sourceScore);
  const reworkedWordCount = detail.beats.reduce((sum, beat) => sum + beat.script.split(/\s+/).filter(Boolean).length, 0);
  // Both panels span the same rows (a head plus one row per beat) so a beat and its rework line up.
  const rows = { "--rows": 1 + Math.max(sourceBeats.length || 1, detail.beats.length) } as CSSProperties;

  return (
    <AppMain>
      <BackLink href="/outlier">Home</BackLink>

      <PageHeader
        eyebrow={`Repurposed${handle ? ` · from @${handle}` : ""} · ${score}`}
        line1={detail.title}
        sub={
          <>
            Inspired by{" "}
            {handle ? (
              <Link href={`/outlier/video/${detail.postId}`} className={r.inlineLink}>
                @{handle}
              </Link>
            ) : (
              "a tracked creator"
            )}
            ’s {score} post
          </>
        }
        actions={
          <>
            <ShareToggle repurposeId={detail.id} initialPublic={detail.isPublic} />
            <CopyScriptButton hook={detail.hook} beats={detail.beats} />
          </>
        }
      />

      <TopRow label="Hook and topic">
        <FeatureCard kicker="Hook" aria-label="Hook">
          <ItemTitle as="p">{detail.hook}</ItemTitle>
        </FeatureCard>
        <Rail>
          <Panel aria-label="Your content">
            <PanelHead title="Your content" />
            <Quiet>{detail.topic}</Quiet>
          </Panel>
        </Rail>
      </TopRow>

      <div className={r.compare}>
        <Panel className={r.side} style={rows} aria-label="Original technique">
          <PanelHead title="Original · technique" sub={handle ? `The beats of @${handle}’s post.` : "The beats of the source post."} />
          {sourceBeats.length > 0 ? (
            sourceBeats.map((beat, i) => (
              <div key={`${beat.name}-${i}`} className={r.beat}>
                <p className={r.beatHead}>
                  <span className={r.beatName}>{beat.name}</span>
                  <span className={r.beatTime}>{beat.timecode}</span>
                </p>
                <p className={r.beatText}>{beat.analysis}</p>
              </div>
            ))
          ) : (
            <div className={r.beat}>
              <Quiet>Original structure no longer available.</Quiet>
            </div>
          )}
        </Panel>

        <Panel className={r.side} style={rows} aria-label="Reworked for your topic">
          <PanelHead title="Reworked · your topic" sub="The same beats, written for your content." />
          {detail.beats.map((beat, i) => (
            <div key={`${beat.name}-${i}`} className={r.beat}>
              <p className={r.beatHead}>
                <span className={r.beatName}>{beat.name}</span>
              </p>
              <p className={cx(r.beatText, r.beatScript)}>{beat.script}</p>
            </div>
          ))}
        </Panel>
      </div>

      <p className={r.meta}>
        Beats {detail.beats.length} / {sourceBeats.length || detail.beats.length}
        {sourceWordCount !== null && ` · ${reworkedWordCount} words vs ${sourceWordCount} original`}
      </p>
    </AppMain>
  );
}
