"use client";

import { useCallback, type KeyboardEvent } from "react";
import { ratioLabel } from "@/app/signal/format";
import styles from "./slide-viewer.module.css";

// A carousel's slides, one at a time, with every slide reachable from the thumbnails. Controlled: the report owns which slide is selected,
// because the findings and the safe-zone card beside it follow the same choice. Pictures are never cropped.

export type ViewerSlide = { position: number; url: string | null; width: number | null; height: number | null };

const two = (n: number) => String(n).padStart(2, "0");

export function SlideViewer({ slides, index, onIndex, caption }: { slides: ViewerSlide[]; index: number; onIndex: (next: number) => void; caption?: string }) {
  const last = slides.length - 1;
  const slide = slides[index];
  const go = useCallback((next: number) => onIndex(Math.max(0, Math.min(last, next))), [last, onIndex]);
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    go(index + (e.key === "ArrowLeft" ? -1 : 1));
  };
  if (!slide) return null;

  return (
    <section className={styles.viewer} aria-label="Carousel slides" onKeyDown={onKey}>
      <div className={styles.head}>
        <p className={styles.kicker}>
          Slide {two(slide.position)} of {two(slides.length)}
        </p>
        {slide.width && slide.height ? <span className={styles.ratio}>{ratioLabel(slide.width, slide.height)}</span> : null}
      </div>
      <div className={styles.stage}>
        {slide.url ? (
          // eslint-disable-next-line @next/next/no-img-element -- a signed storage URL, not a static asset next/image can optimize
          <img className={styles.slide} src={slide.url} alt={caption ? `${caption}, slide ${slide.position} of ${slides.length}` : `Slide ${slide.position} of ${slides.length}`} />
        ) : null}
      </div>
      <div className={styles.nav}>
        <button type="button" className={styles.arrow} onClick={() => go(index - 1)} disabled={index === 0} aria-label="Previous slide">
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
            <path d="M7.5 2.5 4 6l3.5 3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <span className={styles.count} aria-live="polite">
          Slide {two(slide.position)} / {two(slides.length)}
        </span>
        <button type="button" className={styles.arrow} onClick={() => go(index + 1)} disabled={index === last} aria-label="Next slide">
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
            <path d="M4.5 2.5 8 6l-3.5 3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>
      <div className={styles.thumbs}>
        {slides.map((s, i) => (
          <button key={s.position} type="button" className={styles.thumb} aria-current={i === index} aria-label={`Show slide ${s.position}`} onClick={() => go(i)}>
            <span className={styles.thumbImg}>
              {s.url ? (
                // eslint-disable-next-line @next/next/no-img-element -- a signed storage URL
                <img src={s.url} alt="" />
              ) : null}
            </span>
            {two(s.position)}
          </button>
        ))}
      </div>
    </section>
  );
}
