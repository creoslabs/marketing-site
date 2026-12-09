import { AppMain, PageHeader } from "@/components/app/ui";
import styles from "./dashboard.module.css";

// Shown while PostHog answers. The shape matches the page, so nothing jumps when the numbers arrive.
export default function Loading() {
  return (
    <AppMain className={styles.wide}>
      <PageHeader eyebrow="Admin · Platform" line1="Product" line2="analytics." sub="How people and organisations use Signal, read from PostHog. Only you can see this page." />
      <div className={styles.page} aria-busy="true" aria-live="polite">
        <span className={styles.muted}>Loading the latest numbers from PostHog…</span>
        <div className={styles.kpis}>
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className={styles.skel} />
          ))}
        </div>
        <div className={styles.cols2}>
          <div className={styles.skel} style={{ height: 220 }} />
          <div className={styles.skel} style={{ height: 220 }} />
        </div>
      </div>
    </AppMain>
  );
}
