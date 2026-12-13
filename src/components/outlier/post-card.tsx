"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Icon } from "@/components/app/icons";
import { Pill } from "@/components/signal/signal-ui";
import { RemoteImage } from "@/components/app/remote-image";
import p from "./post-card.module.css";

const cx = (...c: Array<string | false | null | undefined>) => c.filter(Boolean).join(" ");

// A post's thumbnail on the dark stage (black in both themes), contained at its own ratio: a 9:16 short and a 16:9 video sit side by side
// uncropped. A missing or failed image shows the video glyph, never the caption.
export function PostStage({ src, height, width, imageSizes = "(max-width: 760px) 50vw, 240px", children, label }: { src?: string | null; height: number | string; width?: number | string; imageSizes?: string; children?: ReactNode; label?: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className={p.stage} style={{ height, width }} role={label ? "img" : undefined} aria-label={label}>
      {src && !failed ? <RemoteImage src={src} className={p.stageImg} sizes={imageSizes} onFailed={() => setFailed(true)} /> : <Icon name="video" size={26} />}
      {children}
    </div>
  );
}

export type PostCardProps = {
  href: string;
  platform: string;
  // A word for the head row's right side: "New", the duration, or a warning such as "Thin history" (`warn`).
  flag?: { text: string; warn?: boolean } | null;
  thumbnail: string | null;
  caption: string;
  handle: string;
  date: string;
  score: string;
  isOutlier: boolean;
  views: string;
  engagement: string;
  stageHeight?: number;
  overlay?: ReactNode;
  // Multi-select: the card toggles instead of opening.
  selectMode?: boolean;
  selected?: boolean;
  onToggle?: () => void;
};

// Head (platform, one flag), stage, caption and handle with the score, then views and engagement with an "Outlier" status pill at 2x.
export function PostCard({ href, platform, flag, thumbnail, caption, handle, date, score, isOutlier, views, engagement, stageHeight = 220, overlay, selectMode, selected, onToggle }: PostCardProps) {
  const name = caption.trim() || "Untitled post";
  const label = `${name}, ${score} from @${handle}${isOutlier ? ", an outlier" : ""}. ${selectMode ? (selected ? "Selected" : "Not selected") : "Open post"}`;
  return (
    <div className={cx(p.wrap, selected && p.selected)}>
      <Link
        href={href}
        className={p.card}
        aria-label={label}
        aria-pressed={selectMode ? Boolean(selected) : undefined}
        role={selectMode ? "button" : undefined}
        onClick={(e) => {
          if (selectMode) {
            e.preventDefault();
            onToggle?.();
          }
        }}
      >
        <span className={p.head}>
          <span className={p.platform}>{platform}</span>
          {flag && <span className={cx(p.flag, flag.warn && p.flagWarn)}>{flag.text}</span>}
        </span>
        <PostStage src={thumbnail} height={stageHeight}>
          {selectMode && (
            <span className={cx(p.check, selected && p.checkOn)} aria-hidden="true">
              {selected && <Icon name="check" size={13} />}
            </span>
          )}
        </PostStage>
        <span className={p.body}>
          <span className={p.text}>
            <span className={p.name} title={name}>
              {name}
            </span>
            <span className={p.meta}>
              @{handle} · {date}
            </span>
          </span>
          <span className={p.score}>{score}</span>
        </span>
        <span className={p.foot}>
          <span>
            {views} views · {engagement}
          </span>
          {isOutlier && <Pill tone="good">Outlier</Pill>}
        </span>
      </Link>
      {overlay && !selectMode && <div className={p.overlay}>{overlay}</div>}
    </div>
  );
}

export function PostGrid({ children, cols }: { children: ReactNode; cols?: 3 | 4 }) {
  return (
    <div className={p.grid} data-cols={cols}>
      {children}
    </div>
  );
}
