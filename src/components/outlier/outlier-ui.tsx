import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { Avatar } from "@/components/app/ui";
import { Icon } from "@/components/app/icons";
import o from "./outlier-ui.module.css";

// Outlier's screen parts in the Signal Design File v2 language. Server-compatible; tokens only. Each names the Signal pattern it copies.
// Reference: .claude/skills/signal-design/references/components.md, docs/outlier-design-audit.md.

export const cx = (...p: Array<string | false | null | undefined>) => p.filter(Boolean).join(" ");

// A section title in capitals with a quiet line and one link on the right (Overview "RECENT ANALYSES").
export function SectionHead({ title, sub, action, id }: { title: string; sub?: ReactNode; action?: { href: string; label: string }; id?: string }) {
  return (
    <div className={o.sectionHead}>
      <div>
        <h2 className={o.sectionTitle} id={id}>
          {title}
        </h2>
        {sub && <p className={o.sectionSub}>{sub}</p>}
      </div>
      {action && (
        <Link href={action.href} className={o.sectionAction}>
          {action.label}
        </Link>
      )}
    </div>
  );
}

// The cream feature card: the one main object of a screen. Inside it every token is re-pointed at the feature values.
export function FeatureCard({ kicker, title, children, className, as: Tag = "article", ...rest }: { kicker?: string; title?: ReactNode; children: ReactNode; className?: string; as?: "article" | "section" | "div" } & Omit<ComponentProps<"article">, "children" | "title">) {
  return (
    <Tag className={cx(o.feature, className)} {...rest}>
      {kicker && (
        <p className={o.featureKicker}>
          <span className={o.featureDot} aria-hidden="true" />
          {kicker}
        </p>
      )}
      {title && <h2 className={o.featureTitle}>{title}</h2>}
      {children}
    </Tag>
  );
}

export function FeatureText({ children }: { children: ReactNode }) {
  return <p className={o.featureText}>{children}</p>;
}

export function FeatureActions({ children }: { children: ReactNode }) {
  return <div className={o.featureActions}>{children}</div>;
}

// The black pill: the one action on a feature card.
export function InversePill({ href, children, ...rest }: { href?: string; children: ReactNode } & Omit<ComponentProps<"button">, "children">) {
  if (href) {
    return (
      <Link href={href} className={o.inverse}>
        {children}
      </Link>
    );
  }
  return (
    <button type="button" className={o.inverse} {...rest}>
      {children}
    </button>
  );
}

export const inversePillClass = o.inverse;

// Figures: an overline, one value, one line (All workspaces stat cards; on a feature card they sit on chip-coloured tiles).
export function Figures({ items, label }: { items: Array<{ label: string; value: ReactNode; note?: ReactNode }>; label: string }) {
  return (
    <dl className={o.figures} aria-label={label}>
      {items.map((f) => (
        <div key={f.label} className={o.figure}>
          <dt className={o.figureLabel}>{f.label}</dt>
          <dd className={o.figureValue} style={{ margin: 0 }}>
            {f.value}
          </dd>
          {f.note && (
            <dd className={o.figureNote} style={{ margin: 0 }}>
              {f.note}
            </dd>
          )}
        </div>
      ))}
    </dl>
  );
}

// The one big numeral of a score card, with its unit word.
export function ScoreNumber({ value, unit }: { value: string; unit: string }) {
  return (
    <div className={o.score}>
      <span className={o.scoreNum}>{value}</span>
      <span className={o.scoreUnit}>{unit}</span>
    </div>
  );
}

export function Tag({ href, children, title }: { href?: string; children: ReactNode; title?: string }) {
  return href ? (
    <Link href={href} className={o.tag} title={title}>
      {children}
    </Link>
  ) : (
    <span className={o.tag} title={title}>
      {children}
    </span>
  );
}

// An empty or not-yet state in the place the content would be: a title, one sentence, one action.
export function EmptyPanel({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className={o.empty}>
      <h2 className={o.emptyTitle}>{title}</h2>
      <p className={o.emptyText}>{children}</p>
      {action}
    </section>
  );
}

export function Quiet({ children }: { children: ReactNode }) {
  return <p className={o.quiet}>{children}</p>;
}

// A person: avatar, name (a link when given one) and one quiet line.
export function Person({ initials, avatarUrl, name, meta, href, size = 30 }: { initials: string; avatarUrl?: string | null; name: ReactNode; meta?: ReactNode; href?: string; size?: number }) {
  return (
    <span className={o.person}>
      <Avatar initials={initials} src={avatarUrl} size={size} />
      <span className={o.personText}>
        {href ? (
          <Link href={href} className={o.personName}>
            {name}
          </Link>
        ) : (
          <span className={o.personName}>{name}</span>
        )}
        {meta && <span className={o.personMeta}>{meta}</span>}
      </span>
    </span>
  );
}

// Layout: the Overview's top row (focal card and rail), a vertical stack, two equal columns.
export function TopRow({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <section className={o.top} aria-label={label}>
      {children}
    </section>
  );
}

export function Rail({ children }: { children: ReactNode }) {
  return <div className={o.rail}>{children}</div>;
}

export function Stack({ children }: { children: ReactNode }) {
  return <div className={o.stack}>{children}</div>;
}

export function Pair({ children }: { children: ReactNode }) {
  return <div className={o.pair}>{children}</div>;
}

// The filter row (Creative library toolbar). Pills are toggle buttons or links; one row per screen.
export function Toolbar({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <div className={o.toolbar} role={label ? "group" : undefined} aria-label={label}>
      {children}
    </div>
  );
}

export function ToolbarGroup({ children, label }: { children: ReactNode; label: string }) {
  return (
    <div className={o.toolbarGroup} role="group" aria-label={label}>
      {children}
    </div>
  );
}

export function ToolbarRight({ children }: { children: ReactNode }) {
  return <div className={o.toolbarRight}>{children}</div>;
}

export function ToolbarDivider() {
  return <span className={o.toolbarDivider} aria-hidden="true" />;
}

export function ToolbarNote({ children }: { children: ReactNode }) {
  return <span className={o.toolbarNote}>{children}</span>;
}

export function FilterPill({ on, count, children, href, ...rest }: { on: boolean; count?: number; children: ReactNode; href?: string } & Omit<ComponentProps<"button">, "children">) {
  const body = (
    <>
      {children}
      {count !== undefined && <span className={o.pillCount}>{count}</span>}
    </>
  );
  if (href) {
    return (
      <Link href={href} className={cx(o.pill, on && o.pillOn)} aria-current={on ? "page" : undefined}>
        {body}
      </Link>
    );
  }
  return (
    <button type="button" aria-pressed={on} className={cx(o.pill, on && o.pillOn)} {...rest}>
      {body}
    </button>
  );
}

export function SearchField({ label, ...rest }: { label: string } & Omit<ComponentProps<"input">, "type">) {
  return (
    <label className={o.search}>
      <Icon name="searchGlass" size={14} />
      <input type="search" aria-label={label} {...rest} />
    </label>
  );
}
