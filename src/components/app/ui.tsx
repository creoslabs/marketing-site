import type { ComponentProps, CSSProperties, ReactNode } from "react";
import Link from "next/link";
import styles from "./app.module.css";
import { Icon, type IconName } from "./icons";

export function cx(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

export const appStyles = styles;

// ---------------------------------------------------------------- Button --

export type ButtonVariant = "primary" | "paper" | "ghost" | "ink" | "danger" | "link" | "linkDanger";

const BUTTON_CLASS: Record<ButtonVariant, string> = {
  primary: styles.btnPrimary,
  paper: styles.btnPaper,
  ghost: styles.btnGhost,
  ink: styles.btnInk,
  danger: styles.btnDanger,
  link: cx(styles.btnLink),
  linkDanger: cx(styles.btnLink, styles.btnLinkDanger),
};

type ButtonOwnProps = {
  variant?: ButtonVariant;
  size?: "md" | "sm";
  icon?: IconName;
  href?: string;
  external?: boolean;
  // Open the link in a new tab (an off-site page the person should not lose their place to). Adds rel="noopener noreferrer".
  newTab?: boolean;
  children: ReactNode;
};

// Pill button, 40px (36px small). Renders a Link when given an href.
export function Button({
  variant = "ghost",
  size = "md",
  icon,
  href,
  external,
  newTab,
  className,
  style,
  children,
  ...rest
}: ButtonOwnProps & Omit<ComponentProps<"button">, "children">) {
  const cls = cx(styles.btn, size === "sm" && styles.btnSm, BUTTON_CLASS[variant], className);
  const content = (
    <>
      {icon && <Icon name={icon} />}
      <span>{children}</span>
    </>
  );
  if (href) {
    if (external || href.startsWith("http") || href.startsWith("mailto:")) {
      return (
        <a href={href} className={cls} style={style} {...(newTab ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
          {content}
        </a>
      );
    }
    return (
      <Link href={href} className={cls} style={style}>
        {content}
      </Link>
    );
  }
  return (
    <button type="button" className={cls} style={style} {...rest}>
      {content}
    </button>
  );
}

// ------------------------------------------------------------------ Chip --

export type ChipVariant = "outline" | "soft" | "paper" | "white" | "accent" | "ink" | "fail";

const CHIP_CLASS: Record<ChipVariant, string> = {
  outline: styles.chipOutline,
  soft: styles.chipSoft,
  paper: styles.chipPaper,
  white: styles.chipWhite,
  accent: styles.chipAccent,
  ink: styles.chipInk,
  fail: styles.chipFail,
};

export function Chip({
  variant = "soft",
  children,
  className,
  style,
  title,
}: {
  variant?: ChipVariant;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  title?: string;
}) {
  return (
    <span className={cx(styles.mono, styles.chip, CHIP_CLASS[variant], className)} style={style} title={title}>
      {children}
    </span>
  );
}

// ------------------------------------------------------------ Typography --

export function Emoji({ children, size, className }: { children: ReactNode; size?: number; className?: string }) {
  return (
    <span className={cx(styles.emo, className)} style={size ? { fontSize: size } : undefined} aria-hidden="true">
      {children}
    </span>
  );
}

export function Mono({ children, className, style }: { children: ReactNode; className?: string; style?: CSSProperties }) {
  return (
    <span className={cx(styles.mono, className)} style={style}>
      {children}
    </span>
  );
}

// ------------------------------------------------------------------ Card --

export function Card({
  children,
  paper,
  ring,
  className,
  style,
  as: Tag = "div",
}: {
  children: ReactNode;
  paper?: boolean;
  ring?: boolean;
  className?: string;
  style?: CSSProperties;
  as?: "div" | "section" | "article" | "aside";
}) {
  return (
    <Tag className={cx(styles.card, paper && styles.cardPaper, ring && styles.cardRing, className)} style={style}>
      {children}
    </Tag>
  );
}

export function CardHead({
  label,
  paper,
  right,
}: {
  label: ReactNode;
  paper?: boolean;
  right?: ReactNode;
}) {
  return (
    <div className={styles.cardHead}>
      <span className={cx(styles.mono, styles.cardLabel, paper && styles.cardLabelPaper)}>{label}</span>
      {right}
    </div>
  );
}

// ---------------------------------------------------------------- Avatar --

export function Avatar({
  initials,
  src,
  size = 24,
  paper,
}: {
  initials: string;
  src?: string | null;
  size?: number;
  paper?: boolean;
}) {
  return (
    <span className={cx(styles.avatar, paper && styles.avatarPaper)} style={{ "--s": `${size}px` } as CSSProperties} aria-hidden="true">
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- scraped CDN avatar URL, not optimisable by next/image
        <img src={src} alt="" className={styles.avatarImg} referrerPolicy="no-referrer" />
      ) : (
        initials
      )}
    </span>
  );
}

// ------------------------------------------------------------ PageHeader --

// Accent eyebrow, two-line uppercase headline (second line grey), one-line
// summary, actions aligned right.
// The old numbered section labels ("02 / Library") are dropped: navigation
// already says where you are. Anything else passes through unchanged.
function eyebrowText(eyebrow: ReactNode): ReactNode {
  return typeof eyebrow === "string" ? eyebrow.replace(/^\d+\s*\/\s*/, "") : eyebrow;
}

export function PageHeader({
  eyebrow,
  line1,
  line2,
  sub,
  actions,
  large,
}: {
  eyebrow?: ReactNode;
  line1: ReactNode;
  line2?: ReactNode;
  sub?: ReactNode;
  actions?: ReactNode;
  // The Overview greeting is drawn larger (34px) than other page titles (30px) in the Signal file.
  large?: boolean;
}) {
  return (
    <div className={styles.pageHead}>
      <div className={styles.pageHeadText}>
        {eyebrowText(eyebrow) && <span className={cx(styles.mono, styles.eyebrow)}>{eyebrowText(eyebrow)}</span>}
        <h1 className={cx(styles.disp, styles.h1, large && styles.h1Large)}>
          {line1}
          {line2 && (
            <>
              {" "}
              <span className={styles.h1Grey}>{line2}</span>
            </>
          )}
        </h1>
        {sub && <p className={styles.pageSub}>{sub}</p>}
      </div>
      {actions && <div className={styles.pageActions}>{actions}</div>}
    </div>
  );
}

export function AppMain({ children, className }: { children: ReactNode; className?: string }) {
  return <main className={cx(styles.main, className)}>{children}</main>;
}

// ----------------------------------------------------------------- Alert --

// Error surface: states the problem, what is safe, and the fix as buttons.
export function Alert({
  title,
  children,
  actions,
  compact,
  icon = "⚠️",
}: {
  title?: ReactNode;
  children: ReactNode;
  actions?: ReactNode;
  compact?: boolean;
  icon?: string;
}) {
  return (
    <div className={cx(styles.alert, compact && styles.alertCompact)} role="alert">
      <span className={cx(styles.emo, styles.alertIcon)} aria-hidden="true">
        {icon}
      </span>
      <div className={styles.alertBody}>
        {title && <b>{title}</b>}
        <span>{children}</span>
      </div>
      {actions && <div className={styles.alertActions}>{actions}</div>}
    </div>
  );
}

// ------------------------------------------------------------- StatsRow --

export type Stat = { label: string; value: ReactNode; note?: ReactNode; accent?: boolean };

// One bordered strip split into cells; the key metric in accent.
export function StatsRow({ stats }: { stats: Stat[] }) {
  return (
    <div className={styles.stats}>
      {stats.map((s) => (
        <div key={s.label} className={styles.stat}>
          <span className={cx(styles.mono, styles.statLabel)}>{s.label}</span>
          <span className={cx(styles.disp, styles.statValue, s.accent && styles.statValueAccent)}>{s.value}</span>
          {s.note && <span className={styles.statNote}>{s.note}</span>}
        </div>
      ))}
    </div>
  );
}

// A small sentence-case label for facts (format, objective, revision). Unlike
// Chip it isn't set in capitals, which are hard to read at this size.
export function Tag({ children, title }: { children: ReactNode; title?: string }) {
  return (
    <span title={title} style={{ display: "inline-flex", alignItems: "center", padding: "2px 10px", borderRadius: 999, border: "1px solid var(--ws-hairline-strong)", fontSize: 12, lineHeight: 1.5, color: "var(--ws-ink-60)", whiteSpace: "nowrap" }}>
      {children}
    </span>
  );
}

// ----------------------------------------------------------- StatusBadge --

export type StatusTone = "good" | "amber" | "bad" | "neutral";

const TONE_STYLE: Record<StatusTone, { color: string; background: string; icon: IconName }> = {
  good: { color: "var(--ws-success)", background: "var(--ws-success-tint)", icon: "check" },
  amber: { color: "var(--ws-amber)", background: "var(--ws-amber-tint)", icon: "alert" },
  bad: { color: "var(--ws-error)", background: "var(--ws-error-tint)", icon: "cross" },
  neutral: { color: "var(--ws-neutral)", background: "var(--ws-neutral-tint)", icon: "dash" },
};

// The one status badge used everywhere a result is shown: a distinct icon and a
// word on a tinted ground, so meaning never depends on colour alone. Strong is
// green, Opportunity amber, Weak or a confirmed issue red, and Not applicable
// or Unable to verify neutral grey.
export function StatusBadge({ tone, children, unverified }: { tone: StatusTone; children: ReactNode; unverified?: boolean }) {
  const t = TONE_STYLE[tone];
  return (
    <span
      style={{ display: "inline-flex", alignItems: "center", gap: 5, padding: "3px 10px 3px 8px", borderRadius: 999, fontSize: 12, fontWeight: 600, lineHeight: 1.3, whiteSpace: "nowrap", color: t.color, background: t.background, border: `1px solid ${t.color}33` }}
    >
      <Icon name={unverified ? "help" : t.icon} size={12} />
      {children}
    </span>
  );
}

// ---------------------------------------------------------------- Status --

export type StatusKind = "pass" | "partial" | "fail";

const STATUS_META: Record<StatusKind, { emoji: string; label: string }> = {
  pass: { emoji: "✅", label: "Pass" },
  partial: { emoji: "⚠️", label: "Partial" },
  fail: { emoji: "❌", label: "Fail" },
};

export function statusEmoji(kind: StatusKind) {
  return STATUS_META[kind].emoji;
}

// Emoji plus a text label — never colour alone.
export function Status({ kind, label }: { kind: StatusKind; label?: string }) {
  return (
    <span className={cx(styles.mono, styles.status, kind === "fail" && styles.statusFail, kind === "partial" && styles.statusPartial)}>
      {label ?? STATUS_META[kind].label}
    </span>
  );
}

export function StatusCountChip({ kind, count }: { kind: StatusKind; count: number }) {
  return (
    <Chip variant={kind === "fail" ? "fail" : "soft"}>
      <span className={styles.emo} aria-hidden="true">
        {STATUS_META[kind].emoji}
      </span>
      {count} {STATUS_META[kind].label.toLowerCase()}
    </Chip>
  );
}
