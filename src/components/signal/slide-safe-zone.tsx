import styles from "./slide-safe-zone.module.css";

// One slide with the placement's guideline margins over it: shaded where the interface may cover the picture, dashed around where key content
// should stay. The margins are the placement's own numbers (SAFE_ZONE_THRESHOLDS), not a measurement of this slide.
export function SlideSafeZone({ url, topPct, bottomPct, alt }: { url: string | null; topPct: number; bottomPct: number; alt: string }) {
  if (!url) return null;
  return (
    <span className={styles.frame}>
      {/* eslint-disable-next-line @next/next/no-img-element -- a signed storage URL, not a static asset next/image can optimize */}
      <img className={styles.img} src={url} alt={alt} />
      <span className={`${styles.band} ${styles.top}`} style={{ height: `${topPct}%` }} aria-hidden="true" />
      <span className={`${styles.band} ${styles.bottom}`} style={{ height: `${bottomPct}%` }} aria-hidden="true" />
      <span className={styles.safe} style={{ top: `${topPct}%`, bottom: `${bottomPct}%` }} aria-hidden="true" />
    </span>
  );
}
