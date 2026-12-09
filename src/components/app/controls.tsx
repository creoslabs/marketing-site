"use client";

import type { CSSProperties, ReactNode } from "react";
import styles from "./app.module.css";
import { Icon } from "./icons";
import { cx } from "./ui";

// role="switch" with aria-checked; accent when on.
export function Switch({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className={cx(styles.switch, checked && styles.switchOn)}
      onClick={() => onChange(!checked)}
    >
      <span className={styles.switchKnob} />
    </button>
  );
}

// role="radiogroup"; the selected option uses the paper fill.
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: Array<{ value: T; label: ReactNode }>;
  onChange: (next: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={styles.seg}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          className={styles.segBtn}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

// The one show/hide pattern: a native <details> (keyboard and screen reader behaviour for free) with a chevron that turns when open.
// `summary` is the visible label; pass two spans for a title on the left and a quiet note beside the chevron. `inline` shrinks the
// trigger to its label for toolbar and caption disclosures.
export function Disclosure({
  summary,
  children,
  open,
  inline,
  id,
  className,
  style,
  summaryStyle,
}: {
  summary: ReactNode;
  children?: ReactNode;
  open?: boolean;
  inline?: boolean;
  id?: string;
  className?: string;
  style?: CSSProperties;
  summaryStyle?: CSSProperties;
}) {
  return (
    <details id={id} open={open} className={cx(styles.disc, inline && styles.discInline, className)} style={style}>
      <summary style={summaryStyle}>
        <span className={styles.discLabel}>{summary}</span>
        <Icon name="chevronRight" size={14} className={styles.discChev} />
      </summary>
      {children}
    </details>
  );
}
