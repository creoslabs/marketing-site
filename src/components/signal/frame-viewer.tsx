"use client";

import { useEffect, useRef, type CSSProperties, type KeyboardEvent } from "react";
import { formatClock } from "@/app/signal/format";
import styles from "./slide-viewer.module.css";
import f from "./frame-viewer.module.css";
import { GUIDE_ORDER, isVerticalRatio, SAFE_ZONE_GUIDES, type GuideId } from "@/app/signal/safe-zone-guides";
import { SafeZoneGuide } from "./safe-zone-guide";

// The frames Signal sampled from a video, one at a time: the evidence the analysis looked at. It is never presented as playback: the
// heading says "Sampled frame", each frame carries its real timestamp, and a moment asked for that was not sampled is named with the
// nearest frame that was. Controlled, like the carousel viewer (same anatomy and styles), because recommendations and the timeline
// choose frames from elsewhere in the report. On a vertical video, Meta's or TikTok's safe-zone guide can be drawn over the frame
// (app/signal/safe-zone-guides.ts): a guide for the reviewer, not the scoring's measurement.

export type SampledFrame = { t: number; url: string };

// The sampled frame nearest a moment, and whether it is that moment exactly.
export function nearestFrameIndex(frames: SampledFrame[], t: number): { index: number; exact: boolean } {
  if (frames.length === 0) return { index: 0, exact: false };
  let best = 0;
  for (let i = 1; i < frames.length; i++) if (Math.abs(frames[i].t - t) < Math.abs(frames[best].t - t)) best = i;
  return { index: best, exact: Math.abs(frames[best].t - t) < 0.5 };
}

export function FrameViewer({
  frames,
  index,
  onIndex,
  requested,
  duration,
  ratio,
  overlay,
  onOverlay,
  caption,
}: {
  frames: SampledFrame[];
  index: number;
  onIndex: (next: number) => void;
  // The moment someone asked to see (a recommendation's timestamp), when it differs from the frame shown.
  requested?: number | null;
  duration?: number | null;
  ratio: number;
  // The safe-zone guide shown, if any; a second press on the same one hides it.
  overlay?: GuideId | null;
  onOverlay?: (id: GuideId | null) => void;
  caption?: string;
}) {
  const last = frames.length - 1;
  const frame = frames[index];
  const thumbs = useRef<HTMLDivElement>(null);
  const go = (next: number) => onIndex(Math.max(0, Math.min(last, next)));
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight" && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    go(e.key === "Home" ? 0 : e.key === "End" ? last : index + (e.key === "ArrowLeft" ? -1 : 1));
  };
  // Keep the chosen thumbnail in view in the strip.
  useEffect(() => {
    const el = thumbs.current?.querySelector<HTMLElement>(`[data-i="${index}"]`);
    el?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [index]);
  if (!frame) return null;
  const guides = onOverlay && isVerticalRatio(ratio) ? GUIDE_ORDER : [];
  const shown = overlay && guides.includes(overlay) ? overlay : null;
  const notSampled = requested != null && Math.abs(requested - frame.t) >= 0.5;

  return (
    <section className={`${styles.viewer} ${f.viewer}`} data-wide={ratio > 0.8 ? "true" : undefined} style={{ "--r": ratio } as CSSProperties} aria-label="Sampled frames" onKeyDown={onKey} id="sampled-frames">
      <div className={styles.head}>
        <p className={styles.kicker}>Sampled frame · {formatClock(frame.t)}</p>
        <span className={styles.ratio}>
          {index + 1} of {frames.length}
        </span>
      </div>
      <div className={`${styles.stage} ${f.stage}`}>
        <span className={f.frame}>
          {/* eslint-disable-next-line @next/next/no-img-element -- a signed storage URL, not a static asset next/image can optimize */}
          <img className={f.img} src={frame.url} alt={`${caption ? `${caption}: ` : ""}sampled frame at ${formatClock(frame.t)}`} />
          {shown && <SafeZoneGuide id={shown} />}
        </span>
      </div>
      {notSampled && (
        <p className={f.notice} role="status">
          {formatClock(requested!)} was not sampled. Showing the nearest sampled frame, {formatClock(frame.t)}.
        </p>
      )}
      <div className={styles.nav}>
        <button type="button" className={styles.arrow} onClick={() => go(index - 1)} disabled={index === 0} aria-label="Previous sampled frame">
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
            <path d="M7.5 2.5 4 6l3.5 3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <span className={styles.count} aria-live="polite">
          {formatClock(frame.t)}
          {duration ? ` / ${formatClock(duration)}` : ""}
        </span>
        <button type="button" className={styles.arrow} onClick={() => go(index + 1)} disabled={index === last} aria-label="Next sampled frame">
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
            <path d="M4.5 2.5 8 6l-3.5 3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>
      {guides.length > 0 && onOverlay && (
        <div className={f.overlays} role="group" aria-label="Safe zones">
          <span className={f.overlayLabel} aria-hidden="true">
            Safe zones
          </span>
          {guides.map((id) => (
            <button key={id} type="button" className={f.overlayBtn} aria-pressed={shown === id} aria-label={`${SAFE_ZONE_GUIDES[id].label} safe zone`} title={SAFE_ZONE_GUIDES[id].describe} onClick={() => onOverlay(shown === id ? null : id)}>
              {SAFE_ZONE_GUIDES[id].label}
            </button>
          ))}
        </div>
      )}
      <div className={f.thumbs} ref={thumbs}>
        {frames.map((x, i) => (
          <button key={x.t} type="button" data-i={i} className={`${styles.thumb} ${f.thumb}`} aria-current={i === index} aria-label={`Show the frame at ${formatClock(x.t)}`} onClick={() => go(i)}>
            <span className={styles.thumbImg}>
              {/* eslint-disable-next-line @next/next/no-img-element -- a signed storage URL */}
              <img src={x.url} alt="" />
            </span>
            {formatClock(x.t)}
          </button>
        ))}
      </div>
      <p className={f.foot}>Frames sampled from the video for analysis. This is evidence, not playback.</p>
    </section>
  );
}
