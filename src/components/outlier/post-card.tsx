"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Icon } from "@/components/app/icons";
import { Pill } from "@/components/signal/signal-ui";
import { RemoteImage } from "@/components/app/remote-image";
import p from "./post-card.module.css";

const cx = (...c: Array<string | false | null | undefined>) => c.filter(Boolean).join(" ");

// A post's thumbnail on the dark stage, 9:16 with rounded corners (shorts, reels and TikToks are vertical): the picture fills it. With no height given
// the stage is 9:16 at the width it is given; a fixed height (the small thumbnails) keeps its own box. A missing or failed image shows the video
// glyph, never the caption.
export function PostStage({ src, height, width, imageSizes = "(max-width: 760px) 50vw, 240px", children, label }: { src?: string | null; height?: number | string; width?: number | string; imageSizes?: string; children?: ReactNode; label?: string }) {
  const [failed, setFailed] = useState(false);
  // With no size given the stage is 9:16 and takes its width from where it sits (a card gives it its margins; elsewhere it is the full width), so it
  // can never be wider than its container.
  const box = height === undefined ? { ...(width !== undefined ? { width } : {}), aspectRatio: "9 / 16" } : { height, width };
  return (
    <div className={p.stage} style={box} role={label ? "img" : undefined} aria-label={label}>
      {src && !failed ? <RemoteImage src={src} className={p.stageImg} sizes={imageSizes} onFailed={() => setFailed(true)} /> : <Icon name="video" size={26} />}
      {children}
    </div>
  );
}

// The platform's own mark (single colour, in the text colour), never its name in words. The name stays as the accessible label.
const MARK: Record<string, string> = { TikTok: "/brand/platforms/tiktok.svg", Instagram: "/brand/platforms/instagram.svg", YouTube: "/brand/platforms/youtube.svg" };
export function PlatformLogo({ platform, size = 20 }: { platform: string; size?: number }) {
  const url = MARK[platform];
  if (!url) return <span className={p.platformWord}>{platform}</span>;
  return <span role="img" aria-label={platform} title={platform} className={p.logo} style={{ width: size, height: size, WebkitMaskImage: `url(${url})`, maskImage: `url(${url})` }} />;
}

export type PostCardProps = {
  href: string;
  platform: string;
  // A caution shown on the thumbnail, such as "Thin history" (`warn`). The card shows nothing else on the thumbnail: no "New", duration or transcript chips.
  flag?: { text: string; warn?: boolean } | null;
  thumbnail: string | null;
  caption: string;
  handle: string;
  date: string;
  score: string;
  isOutlier: boolean;
  views: string;
  engagement: string;
  // Kept for callers that still pass it; the card's thumbnail is always 9:16.
  stageHeight?: number;
  overlay?: ReactNode;
  // Multi-select: the card toggles instead of opening.
  selectMode?: boolean;
  selected?: boolean;
  onToggle?: () => void;
};

// Head (the creator's handle at the left, the platform's mark at the right), the clean 9:16 thumbnail (only a caution such as "Thin history" sits on it),
// the caption, then the score and the views set large, and the date, engagement and an "Outlier" status pill.
export function PostCard({ href, platform, flag, thumbnail, caption, handle, date, score, isOutlier, views, engagement, overlay, selectMode, selected, onToggle }: PostCardProps) {
  const name = caption.trim() || "Untitled post";
  const label = `${name}, ${platform}, ${score} from @${handle}${isOutlier ? ", an outlier" : ""}. ${selectMode ? (selected ? "Selected" : "Not selected") : "Open post"}`;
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
          <span className={p.handle} title={`@${handle}`}>
            @{handle}
          </span>
          <PlatformLogo platform={platform} />
        </span>
        <PostStage src={thumbnail}>
          {selectMode && (
            <span className={cx(p.check, selected && p.checkOn)} aria-hidden="true">
              {selected && <Icon name="check" size={13} />}
            </span>
          )}
          {flag?.warn && <span className={cx(p.chip, p.chipRight, p.chipFailed)}>{flag.text}</span>}
        </PostStage>
        <span className={p.body}>
          <span className={p.name} title={name}>
            {name}
          </span>
          <span className={p.figures}>
            <span className={p.score} aria-label={`Outlier score ${score}`}>
              {score}
            </span>
            <span className={p.views}>
              <b>{views}</b> views
            </span>
          </span>
        </span>
        <span className={p.foot}>
          <span>
            {date} · {engagement} engagement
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
