import type { CSSProperties, ComponentProps, ReactNode } from "react";
import u from "./signal-ui.module.css";

// Signal UI primitives: the approved Signal Design File patterns (panel, table, field, pill), built only from design tokens.
// Server-compatible. Tabs hold state and live in ./signal-tabs.tsx. Reference: .claude/skills/signal-design/references/components.md

const cx = (...p: Array<string | false | null | undefined>) => p.filter(Boolean).join(" ");

// ---------------------------------------------------------------- Panel --

export function Panel({ children, flush, className, as: Tag = "section", ...rest }: { children: ReactNode; flush?: boolean; className?: string; as?: "section" | "div" | "aside" | "article" } & Omit<ComponentProps<"div">, "children">) {
  return (
    <Tag className={cx(u.panel, flush && u.flush, className)} {...(rest as object)}>
      {children}
    </Tag>
  );
}

// Overline (optional), title, one quiet line, and an action on the right. One title per panel.
export function PanelHead({ overline, title, sub, action }: { overline?: string; title?: ReactNode; sub?: ReactNode; action?: ReactNode }) {
  return (
    <div className={u.panelHead}>
      <div className={u.headText}>
        {overline && <p className={u.overline}>{overline}</p>}
        {title && <h2 className={u.title}>{title}</h2>}
        {sub && <p className={u.sub}>{sub}</p>}
      </div>
      {action}
    </div>
  );
}

// ---------------------------------------------------------------- Field --

export function Field({ label, hint, error, children, htmlFor }: { label: string; hint?: ReactNode; error?: ReactNode; children: ReactNode; htmlFor?: string }) {
  return (
    <div className={u.field}>
      <label className={u.label} htmlFor={htmlFor}>
        {label}
      </label>
      {children}
      {error ? (
        <p className={u.error} role="alert">
          {error}
        </p>
      ) : (
        hint && <p className={u.hint}>{hint}</p>
      )}
    </div>
  );
}

export function TextInput({ className, ...rest }: ComponentProps<"input">) {
  return <input className={cx(u.input, className)} {...rest} />;
}

export function SelectInput({ className, children, ...rest }: ComponentProps<"select">) {
  return (
    <select className={cx(u.input, className)} {...rest}>
      {children}
    </select>
  );
}

// ---------------------------------------------------------------- Table --

// A grid table inside a flush Panel. `columns` is a CSS grid-template-columns value. Rows are plain elements: use TableRow.
export function Table({ columns, rowHeight, label, children }: { columns: string; rowHeight?: number; label: string; children: ReactNode }) {
  return (
    <div role="table" aria-label={label} className={u.table} style={{ "--cols": columns, ...(rowHeight ? { "--row-h": `${rowHeight}px` } : {}) } as CSSProperties}>
      {children}
    </div>
  );
}

export function TableHead({ children }: { children: ReactNode }) {
  return (
    <div role="row" className={cx(u.tr, u.th)}>
      {children}
    </div>
  );
}

export function TableRow({ children, href }: { children: ReactNode; href?: string }) {
  if (href) {
    return (
      <a role="row" href={href} className={u.tr}>
        {children}
      </a>
    );
  }
  return (
    <div role="row" className={cx(u.tr, u.trHover)}>
      {children}
    </div>
  );
}

export function Cell({ children, main, header }: { children?: ReactNode; main?: boolean; header?: boolean }) {
  return (
    <div role={header ? "columnheader" : "cell"} className={cx(u.td, main && u.tdMain)}>
      {children}
    </div>
  );
}

// ----------------------------------------------------------------- Pill --

export type PillTone = "good" | "amber" | "bad" | "neutral" | "accent";

// Status is always a word (never colour alone). Keep it to one or two words.
export function Pill({ tone = "neutral", children }: { tone?: PillTone; children: ReactNode }) {
  return <span className={cx(u.pill, u[tone])}>{children}</span>;
}
