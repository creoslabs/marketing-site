"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { FORMAT_LABEL, PLATFORM_LABEL, type Asset } from "./data";
import { objectiveLabel, readinessTier } from "./methodology";
import { assetShapeLabel, assetTitle, readinessTone } from "./presentation";
import { REVIEW_LABEL, normaliseStatus } from "@/lib/signal/review";
import { DIMENSIONS, labelFor } from "@/lib/signal/taxonomy";
import { Tag, appStyles as s, cx } from "@/components/app/ui";
import { Icon, type IconName } from "@/components/app/icons";
import type { LibraryRow } from "./library-grid";

type Group = { row: LibraryRow; others: LibraryRow[] };

const TONE_COLOUR = { good: "var(--ws-success)", amber: "var(--ws-amber)", bad: "var(--ws-error)" } as const;
const TONE_ICON: Record<"good" | "amber" | "bad", IconName> = { good: "check", amber: "alert", bad: "cross" };

// A classification cell: the label, marked when a person corrected it, and shown plainly as inferred otherwise.
function Classified({ asset, dimension }: { asset: Asset; dimension: string }) {
  const c = asset.classification?.[dimension];
  if (!c) return <span style={{ color: "var(--ws-ink-45)" }}>—</span>;
  const title = c.source === "user" ? `Corrected by your team${c.inferredValue ? ` (Signal inferred ${labelFor(dimension, c.inferredValue)})` : ""}` : `Inferred by Signal${c.confidence ? `, ${c.confidence} confidence` : ""}${c.evidence ? `: ${c.evidence}` : ""}`;
  return (
    <span title={title} style={{ fontStyle: c.source === "inferred" ? "italic" : "normal" }}>
      {labelFor(dimension, c.value)}
      {c.source === "user" && <Icon name="check" size={11} style={{ marginLeft: 4, color: "var(--ws-accent-text)" }} />}
    </span>
  );
}

const dash = <span style={{ color: "var(--ws-ink-45)" }}>—</span>;

type Column = {
  key: string;
  label: string;
  defaultOn: boolean;
  // A value to sort by; omitted for columns that do not sort.
  sort?: (a: Asset) => number | string;
  render: (g: Group, workspace: string | null) => React.ReactNode;
};

const classColumn = (dimension: string, label: string, defaultOn: boolean): Column => ({
  key: dimension,
  label,
  defaultOn,
  sort: (a) => a.classification?.[dimension]?.value ?? "~",
  render: ({ row }) => <Classified asset={row.asset} dimension={dimension} />,
});

export const COLUMNS: Column[] = [
  {
    key: "score",
    label: "Readiness",
    defaultOn: true,
    // An analysis without a readiness score sorts below every scored one and shows no number.
    sort: (a) => a.score ?? -1,
    render: ({ row }) => {
      if (row.asset.score === null) return <span style={{ whiteSpace: "nowrap", color: "var(--ws-ink-60)" }}>Analysis incomplete</span>;
      const score = Math.round(row.asset.score);
      const tone = readinessTone(score);
      return (
        <span style={{ display: "inline-flex", alignItems: "center", gap: 8, whiteSpace: "nowrap" }}>
          <span style={{ fontSize: 18, fontWeight: 800, minWidth: 28 }}>{score}</span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 5, color: TONE_COLOUR[tone], fontSize: 12, fontWeight: 600 }}>
            <Icon name={TONE_ICON[tone]} size={12} />
            {readinessTier(score)}
          </span>
        </span>
      );
    },
  },
  { key: "strategic", label: "Strategic", defaultOn: false, sort: (a) => a.strategicScore ?? -1, render: ({ row }) => (row.asset.strategicScore != null ? <span className={s.tabular}>{row.asset.strategicScore}</span> : <span title="Analyses made before Signal kept this are not recomputed">{dash}</span>) },
  { key: "technical", label: "Technical", defaultOn: false, sort: (a) => a.technicalScore ?? -1, render: ({ row }) => (row.asset.technicalScore != null ? <span className={s.tabular}>{row.asset.technicalScore}</span> : <span title="Not available for this analysis">{dash}</span>) },
  { key: "review", label: "Status", defaultOn: true, sort: (a) => a.reviewStatus ?? "", render: ({ row }) => <ReviewTag status={row.asset.reviewStatus} /> },
  { key: "format", label: "Format", defaultOn: false, sort: (a) => a.format, render: ({ row }) => <span>{FORMAT_LABEL[row.asset.format]}</span> },
  classColumn("visualFormat", "Creative format", true),
  classColumn("messagingAngle", "Messaging angle", true),
  classColumn("hookTactic", "Hook tactic", false),
  classColumn("funnelStage", "Funnel stage", false),
  classColumn("toneOfVoice", "Tone", false),
  classColumn("ctaType", "CTA", false),
  { key: "objective", label: "Objective", defaultOn: false, sort: (a) => a.objective ?? "", render: ({ row }) => (row.asset.objective ? <span>{objectiveLabel(row.asset.objective)}</span> : dash) },
  { key: "placement", label: "Placements", defaultOn: true, sort: (a) => a.platforms[0], render: ({ row }) => <span style={{ whiteSpace: "nowrap" }}>{PLATFORM_LABEL[row.asset.platforms[0]]}{row.asset.platforms.length > 1 ? ` +${row.asset.platforms.length - 1}` : ""}</span> },
  { key: "campaign", label: "Campaign", defaultOn: false, sort: (a) => a.campaign ?? "~", render: ({ row }) => (row.asset.campaign ? <span>{row.asset.campaign}</span> : dash) },
  { key: "classified", label: "Classification", defaultOn: false, sort: (a) => (a.classification && Object.keys(a.classification).length > 0 ? 1 : 0), render: ({ row }) => { const n = Object.keys(row.asset.classification ?? {}).length; return n > 0 ? <span>{n} label{n === 1 ? "" : "s"}</span> : <span title="Not classified yet. Classify it from the Creative opportunities page, or re-analyse it." style={{ color: "var(--ws-ink-45)" }}>Not classified</span>; } },
  { key: "tags", label: "Tags", defaultOn: false, render: ({ row }) => (row.asset.tags?.length ? <span style={{ display: "inline-flex", gap: 4, flexWrap: "wrap" }}>{row.asset.tags.map((t) => <Tag key={t}>{t}</Tag>)}</span> : dash) },
  { key: "version", label: "Version", defaultOn: false, sort: (a) => a.versionLabel ?? "", render: ({ row }) => <span>{row.asset.versionLabel ?? (row.revisionOf ? `Revision (${row.revisionOf.scoreDelta >= 0 ? "+" : ""}${row.revisionOf.scoreDelta})` : row.revisionCount > 0 ? `${row.revisionCount} revision${row.revisionCount === 1 ? "" : "s"}` : "Original")}</span> },
  { key: "date", label: "Assessed", defaultOn: true, sort: (a) => new Date(a.createdAtIso).getTime(), render: ({ row }) => <span style={{ whiteSpace: "nowrap" }}>{row.asset.postedAt}</span> },
];

export const DEFAULT_COLUMNS = COLUMNS.filter((c) => c.defaultOn).map((c) => c.key);

export function ReviewTag({ status }: { status: Asset["reviewStatus"] }) {
  const st = normaliseStatus(status);
  const done = st === "analysis_complete";
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 600, color: done ? "var(--ws-success)" : "var(--ws-ink-60)", whiteSpace: "nowrap" }}>
      {done && <Icon name="check" size={12} />}
      {REVIEW_LABEL[st]}
    </span>
  );
}

export function ColumnChooser({ visible, onChange }: { visible: string[]; onChange: (keys: string[]) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  return (
    <div ref={ref} style={{ position: "relative" }} onBlur={(e) => { if (!ref.current?.contains(e.relatedTarget as Node)) setOpen(false); }}>
      <button type="button" className={cx(s.btn, s.btnSm, s.btnGhost)} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <Icon name="sliders" />
        <span>Columns</span>
      </button>
      {open && (
        <div className={s.menu} role="dialog" aria-label="Columns" style={{ minWidth: 220, right: 0, display: "flex", flexDirection: "column", gap: 2, padding: 12, maxHeight: 360, overflowY: "auto" }}>
          {COLUMNS.map((c) => (
            <label key={c.key} style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 4px", fontSize: 14, cursor: "pointer" }}>
              <input type="checkbox" checked={visible.includes(c.key)} onChange={(e) => onChange(e.target.checked ? COLUMNS.map((x) => x.key).filter((k) => visible.includes(k) || k === c.key) : visible.filter((k) => k !== c.key))} />
              {c.label}
            </label>
          ))}
          <button type="button" className={cx(s.btn, s.btnSm, s.btnGhost)} style={{ marginTop: 8 }} onClick={() => onChange(DEFAULT_COLUMNS)}>
            Reset to default
          </button>
        </div>
      )}
    </div>
  );
}

export function LibraryTable({
  groups,
  workspaceOf,
  visible,
  selected,
  onToggle,
  onToggleAll,
  sort,
  onSort,
  menu,
}: {
  groups: Group[];
  workspaceOf: (a: Asset) => string | null;
  visible: string[];
  selected: Set<string>;
  onToggle: (id: string) => void;
  onToggleAll: (ids: string[], on: boolean) => void;
  sort: { key: string; dir: "asc" | "desc" } | null;
  onSort: (key: string) => void;
  menu: (asset: Asset, title: string) => React.ReactNode;
}) {
  const cols = COLUMNS.filter((c) => visible.includes(c.key));
  const th: React.CSSProperties = { textAlign: "left", padding: "10px 12px", fontSize: 12, fontWeight: 600, color: "var(--ws-ink-45)", whiteSpace: "nowrap" };
  const td: React.CSSProperties = { padding: "10px 12px", fontSize: 14, verticalAlign: "middle", borderTop: "1px solid var(--ws-hairline)" };
  const ids = groups.map((g) => g.row.asset.id);
  const allOn = ids.length > 0 && ids.every((id) => selected.has(id));
  const sorted = (() => {
    const col = sort ? COLUMNS.find((c) => c.key === sort.key) : null;
    if (!col?.sort || !sort) return groups;
    const f = col.sort;
    return [...groups].sort((x, y) => {
      const a = f(x.row.asset);
      const b = f(y.row.asset);
      const c = typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b));
      return sort.dir === "asc" ? c : -c;
    });
  })();

  return (
    <div style={{ overflowX: "auto", minWidth: 0, maxWidth: "100%", border: "1px solid var(--ws-hairline)", borderRadius: "var(--ws-radius)", background: "var(--ws-surface)" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 760 }}>
        <thead>
          <tr>
            <th scope="col" style={{ ...th, width: 40 }}>
              <input type="checkbox" aria-label="Select all shown" checked={allOn} onChange={(e) => onToggleAll(ids, e.target.checked)} />
            </th>
            <th scope="col" style={th}>
              Creative
            </th>
            {cols.map((c) => (
              <th key={c.key} scope="col" style={th} aria-sort={sort?.key === c.key ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}>
                {c.sort ? (
                  <button type="button" onClick={() => onSort(c.key)} style={{ all: "unset", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4, color: sort?.key === c.key ? "var(--ws-ink)" : "inherit" }}>
                    {c.label}
                    {sort?.key === c.key && <Icon name="chevronDown" size={12} style={{ transform: sort.dir === "asc" ? "rotate(180deg)" : "none" }} />}
                  </button>
                ) : (
                  c.label
                )}
              </th>
            ))}
            <th scope="col" style={{ ...th, width: 48 }}>
              <span style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((g) => {
            const { asset } = g.row;
            const title = assetTitle(asset);
            const on = selected.has(asset.id);
            return (
              <tr key={asset.id} style={on ? { background: "var(--ws-surface-header)" } : undefined}>
                <td style={td}>
                  <input type="checkbox" aria-label={`Select ${title}`} checked={on} onChange={() => onToggle(asset.id)} />
                </td>
                <td style={td}>
                  <Link href={`/signal/report/${asset.id}`} style={{ display: "flex", alignItems: "center", gap: 12, color: "inherit", minWidth: 0 }}>
                    <span style={{ width: 76, height: 48, flex: "none", borderRadius: "var(--ws-radius-sm)", background: "var(--ws-ground)", overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--ws-ink-45)" }}>
                      {asset.assetUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element -- a signed Supabase Storage URL
                        <img src={asset.assetUrl} alt="" loading="lazy" decoding="async" style={{ width: "100%", height: "100%", objectFit: "contain" }} />
                      ) : (
                        <Icon name={asset.format === "video" ? "video" : "image"} size={20} />
                      )}
                    </span>
                    <span style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
                      <span title={asset.filename} style={{ fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 300 }}>
                        {title}
                      </span>
                      <span style={{ fontSize: 12, color: "var(--ws-ink-60)" }}>
                        {[workspaceOf(asset), assetShapeLabel(asset), asset.format === "video" ? asset.duration : null].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                  </Link>
                </td>
                {cols.map((c) => (
                  <td key={c.key} style={{ ...td, color: "var(--ws-ink-60)" }}>
                    {c.render(g, workspaceOf(asset))}
                  </td>
                ))}
                <td style={td}>{menu(asset, title)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export { DIMENSIONS };
