import type { CSSProperties, ComponentProps, ReactNode } from "react";
import { Icon } from "@/components/app/icons";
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
export function PanelHead({ overline, title, sub, action, flat }: { overline?: string; title?: ReactNode; sub?: ReactNode; action?: ReactNode; flat?: boolean }) {
  // `flat` drops the divider and the space under the head: for a panel that is only a head.
  return (
    <div className={cx(u.panelHead, flat && u.panelHeadFlat)}>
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

// `scale="lg"` is the focused-form scale from the first-time setup frames (14px fields, 12px labels): use it on sign-in, setup and
// invitation screens. The default is the dense scale of New analysis.
export type FieldScale = "md" | "lg";

export function Field({ label, hint, error, children, htmlFor, scale = "md" }: { label: string; hint?: ReactNode; error?: ReactNode; children: ReactNode; htmlFor?: string; scale?: FieldScale }) {
  return (
    <div className={cx(u.field, scale === "lg" && u.fieldLg)}>
      <label className={cx(u.label, scale === "lg" && u.labelLg)} htmlFor={htmlFor}>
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

export function TextInput({ className, scale = "md", ...rest }: ComponentProps<"input"> & { scale?: FieldScale }) {
  return <input className={cx(u.input, scale === "lg" && u.inputLg, className)} {...rest} />;
}

export function TextArea({ className, scale = "md", rows = 3, ...rest }: ComponentProps<"textarea"> & { scale?: FieldScale }) {
  return <textarea rows={rows} className={cx(u.input, u.textarea, scale === "lg" && u.inputLg, className)} {...rest} />;
}

export function SelectInput({ className, children, scale = "md", ...rest }: ComponentProps<"select"> & { scale?: FieldScale }) {
  return (
    <select className={cx(u.input, scale === "lg" && u.inputLg, className)} {...rest}>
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

// `wide` spans every column (an inline edit row).
export function Cell({ children, main, header, wide }: { children?: ReactNode; main?: boolean; header?: boolean; wide?: boolean }) {
  return (
    <div role={header ? "columnheader" : "cell"} className={cx(u.td, main && u.tdMain, wide && u.tdWide)}>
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

// ------------------------------------------------------------- Checkbox --

// A native checkbox with a clickable label (the label may contain links). Accent-coloured, 16px.
export function Checkbox({ children, ...rest }: Omit<ComponentProps<"input">, "type" | "children"> & { children: ReactNode }) {
  return (
    <label className={u.check}>
      <input type="checkbox" {...rest} />
      <span>{children}</span>
    </label>
  );
}

// --------------------------------------------------------- ActionButton --

// Signal's button for screens outside the shell (the shell restyles the shared Button itself). `primary` is the yellow action: one per
// view. `scale="lg"` and `full` are for focused forms. Renders an anchor when given `href`.
export function ActionButton({ variant = "primary", scale = "md", full, className, href, children, ...rest }: { variant?: "primary" | "secondary" | "link" | "dangerLink" | "danger"; scale?: FieldScale; full?: boolean; href?: string; children: ReactNode } & Omit<ComponentProps<"button">, "children">) {
  const cls = cx(u.btn, variant === "primary" && u.btnPrimary, variant === "secondary" && u.btnSecondary, variant === "danger" && u.btnDanger, (variant === "link" || variant === "dangerLink") && u.btnLink, variant === "dangerLink" && u.btnDangerLink, scale === "lg" && u.btnLg, full && u.btnFull, className);
  if (href) {
    return (
      <a href={href} className={cls}>
        {children}
      </a>
    );
  }
  return (
    <button type="button" className={cls} {...rest}>
      {children}
    </button>
  );
}

// -------------------------------------------------------------- BackLink --

// A quiet way back to the page a screen was opened from (a sub-page that has no tab strip of its own).
export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} className={u.back}>
      <Icon name="chevronLeft" size={14} />
      {children}
    </a>
  );
}

// ------------------------------------------------------------- LinkTabs --

// The tab strip where each tab is a page (Settings sections, and the pages that live under Settings). `current` is the active href.
export function LinkTabs({ label, items, current }: { label: string; items: Array<{ href: string; label: ReactNode }>; current: string }) {
  return (
    <nav aria-label={label} className={u.linkTabs}>
      {items.map((i) => (
        <a key={i.href} href={i.href} className={cx(u.tab, i.href === current && u.tabOn)} aria-current={i.href === current ? "page" : undefined}>
          {i.label}
        </a>
      ))}
    </nav>
  );
}

// ----------------------------------------------------------- OptionCard --

// One choice in a radio group, drawn as the platform card from New analysis: selected = tinted fill, accent border, filled radio.
// Wrap the cards in an element with role="radiogroup" and an aria-label.
export function OptionCard({ name, checked, disabled, onSelect, title, note }: { name: string; checked: boolean; disabled?: boolean; onSelect: () => void; title: ReactNode; note?: ReactNode }) {
  return (
    <label className={cx(u.option, checked && u.optionOn, disabled && u.optionOff)}>
      <input type="radio" name={name} checked={checked} disabled={disabled} onChange={onSelect} />
      <span className={u.radio} aria-hidden="true" />
      <span className={u.optionText}>
        <span className={u.optionTitle}>{title}</span>
        {note && <span className={u.optionNote}>{note}</span>}
      </span>
    </label>
  );
}

// ---------------------------------------------------------------- Meter --

// A labelled 4px bar with its value (0 to 100). `value` null draws an empty bar and a dash.
// `fill` overrides the bar colour (a score bar takes its band's colour); without it the bar is the accent.
export function Meter({ label, value, fill }: { label: string; value: number | null; fill?: string }) {
  return (
    <div className={u.meter}>
      <span>{label}</span>
      <span className={u.meterTrack} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value ?? undefined}>
        <span className={u.meterFill} style={{ width: `${value ?? 0}%`, background: fill }} />
      </span>
      <b className={u.meterValue}>{value ?? "—"}</b>
    </div>
  );
}

// -------------------------------------------------------------- Callout --

// A message inside a page: a note about what the person is looking at. Not for errors that stop work (use an inline error).
export function Callout({ tone = "neutral", title, children }: { tone?: "neutral" | "amber" | "bad"; title?: ReactNode; children: ReactNode }) {
  return (
    <div role="note" className={cx(u.callout, tone === "amber" && u.calloutAmber, tone === "bad" && u.calloutBad)}>
      {title && <b>{title}</b>}
      <span>{children}</span>
    </div>
  );
}

// ------------------------------------------------------------- ItemList --

// A plain list of rows inside a panel: a label, and a quiet detail on the right. Empty gives a sentence.
export function ItemList({ items, empty }: { items: Array<{ key: string; label: ReactNode; detail?: ReactNode }>; empty: string }) {
  if (items.length === 0) return <p className={u.empty}>{empty}</p>;
  return (
    <ul className={u.list}>
      {items.map((i) => (
        <li key={i.key}>
          <span>{i.label}</span>
          {i.detail && <small>{i.detail}</small>}
        </li>
      ))}
    </ul>
  );
}

// ------------------------------------------------------------------ Row --

// One line of a settings panel: a label, its value, and an action on the right. While a value is being edited pass the form as
// `form` (it takes the rest of the row) and `note` for a message beneath it. `quiet` greys a value that is not set.
export function Row({ label, children, action, form, note, quiet }: { label: string; children?: ReactNode; action?: ReactNode; form?: ReactNode; note?: { tone: "error" | "ok" | "info"; text: ReactNode } | null; quiet?: boolean }) {
  return (
    <div className={u.srow}>
      <span className={u.srowLabel}>{label}</span>
      {form ? <div className={u.srowForm}>{form}</div> : <span className={cx(u.srowValue, quiet && u.srowQuiet)}>{children}</span>}
      {!form && action && <span className={u.srowAction}>{action}</span>}
      {note && (
        <p className={cx(u.srowNote, note.tone === "error" && u.srowError, note.tone === "ok" && u.srowOk)} role={note.tone === "error" ? "alert" : "status"}>
          {note.text}
        </p>
      )}
    </div>
  );
}
