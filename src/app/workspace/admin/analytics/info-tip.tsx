import { useId } from "react";
import styles from "./dashboard.module.css";

// A short explanation that stays out of the way: it opens on hover, on keyboard focus and on tap, and is read out
// as the button's description. Used instead of repeating the same sentence under every metric.
export function InfoTip({ label, children, inline = false }: { label: string; children: string; inline?: boolean }) {
  const id = useId();
  return (
    <span className={`${styles.tip} ${inline ? styles.tipInline : ""}`}>
      <button type="button" className={styles.tipBtn} aria-label={label} aria-describedby={id}>
        <span aria-hidden="true">i</span>
      </button>
      <span role="tooltip" id={id} className={styles.tipBody}>
        {children}
      </span>
    </span>
  );
}
