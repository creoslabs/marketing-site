"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { PLATFORMS, PLATFORM_LABEL, type Asset, type Format, type Platform } from "./data";
import { readinessTier } from "./methodology";
import { assetShapeLabel, readableTitle, readinessTone } from "./presentation";
import { useDeleteAsset } from "./delete-asset-button";
import { Button, StatusBadge, Tag, appStyles as s, cx } from "@/components/app/ui";
import { Icon, type IconName } from "@/components/app/icons";
import { Segmented } from "@/components/app/controls";
import { EmptyState } from "@/components/ws-empty-state";

// One library entry: the asset, and how it relates to the others (a revision of
// another asset, or the original of some).
export type LibraryRow = { asset: Asset; revisionOf: { id: string; title: string; scoreDelta: number } | null; revisionCount: number };

type SortValue = "recent" | "score-desc" | "score-asc" | "attention";
type View = "grid" | "list";
type ReadinessFilter = "all" | "ready" | "minor" | "revise";
type DateFilter = "all" | "7" | "30" | "90";

const DAY = 24 * 60 * 60 * 1000;
// Module-level so render stays pure.
const nowMs = () => Date.now();

const field = (label: string, value: string, onChange: (v: string) => void, options: { value: string; label: string }[]) => (
  <select className={s.input} value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} style={{ minWidth: 0, maxWidth: 190 }}>
    {options.map((o) => (
      <option key={o.value} value={o.value}>
        {o.label}
      </option>
    ))}
  </select>
);

// The creative at its own shape, never stretched or cropped: it sits inside a
// fixed frame with a neutral ground, so a 16:9 video and a 9:16 one line up.
function Thumb({ asset, height }: { asset: Asset; height: number }) {
  const [failed, setFailed] = useState(false);
  const icon: IconName = asset.format === "video" ? "video" : "image";
  return (
    <div style={{ height, width: "100%", borderRadius: "var(--ws-radius-sm)", background: "var(--ws-surface-header)", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden", color: "var(--ws-ink-45)" }}>
      {asset.assetUrl && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element -- a signed Supabase Storage URL, not a static asset next/image can optimize
        <img src={asset.assetUrl} alt="" onError={() => setFailed(true)} style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain", display: "block" }} />
      ) : (
        <Icon name={icon} size={height > 100 ? 34 : 22} />
      )}
    </div>
  );
}

function CardMenu({ asset, title }: { asset: Asset; title: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { remove, pending } = useDeleteAsset(asset.id, title);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", down);
      document.removeEventListener("keydown", key);
    };
  }, [open]);
  return (
    <div ref={ref} style={{ position: "relative" }}>
      <button type="button" className={s.iconBtn} aria-label={`Actions for ${title}`} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <Icon name="more" />
      </button>
      {open && (
        <div className={s.menu} role="menu" style={{ minWidth: 190, right: 0 }}>
          <Link role="menuitem" className={s.menuItem} href={`/signal/report/${asset.id}`}>
            Open report
          </Link>
          <Link role="menuitem" className={s.menuItem} href={`/signal/compare?ids=${asset.id}`}>
            Compare…
          </Link>
          <div className={s.menuRule} />
          <button
            type="button"
            role="menuitem"
            className={s.menuItem}
            style={{ color: "var(--ws-error)" }}
            disabled={pending}
            onClick={async () => {
              setOpen(false);
              await remove();
            }}
          >
            Delete
          </button>
        </div>
      )}
    </div>
  );
}

function AssetCard({ row, view, selected, onToggle, clientName }: { row: LibraryRow; view: View; selected: boolean; onToggle: () => void; clientName: string | null }) {
  const { asset } = row;
  const title = readableTitle(asset.filename);
  const score = Math.round(asset.score);
  const tier = readinessTier(score);
  const extra = asset.platforms.length - 1;
  const meta = [clientName, asset.campaign].filter(Boolean).join(" · ");
  const list = view === "list";
  return (
    <div
      style={{
        display: "flex",
        flexDirection: list ? "row" : "column",
        gap: list ? 16 : 10,
        alignItems: list ? "center" : "stretch",
        padding: 12,
        borderRadius: "var(--ws-radius)",
        background: "var(--ws-surface)",
        border: `1px solid ${selected ? "var(--ws-accent)" : "var(--ws-hairline)"}`,
        position: "relative",
        minWidth: 0,
      }}
    >
      <label style={{ position: "absolute", top: 18, left: 18, zIndex: 2, display: "flex", background: "var(--ws-ground)", borderRadius: "var(--ws-radius-sm)", padding: 3 }}>
        <input type="checkbox" checked={selected} onChange={onToggle} aria-label={`Select ${title} to compare`} />
      </label>
      <Link href={`/signal/report/${asset.id}`} style={{ color: "inherit", display: "block", width: list ? 110 : "100%", flex: "none" }} aria-label={`Open report for ${title}`}>
        <Thumb asset={asset} height={list ? 72 : 200} />
      </Link>
      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 6 }}>
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }}>
          <Link href={`/signal/report/${asset.id}`} title={asset.filename} style={{ color: "inherit", fontSize: 15, fontWeight: 700, lineHeight: 1.3, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", wordBreak: "break-word" }}>
            {title}
          </Link>
          <CardMenu asset={asset} title={title} />
        </div>
        <span style={{ fontSize: 13, color: "var(--ws-ink-60)" }}>
          {assetShapeLabel(asset)}
          {asset.format === "video" && asset.duration ? ` · ${asset.duration}` : ""}
        </span>
        {meta && <span style={{ fontSize: 13, color: "var(--ws-ink-60)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{meta}</span>}
        <span style={{ fontSize: 13, color: "var(--ws-ink-45)" }}>
          {PLATFORM_LABEL[asset.platforms[0]]}
          {extra > 0 ? ` +${extra} more` : ""} · {asset.postedAt}
        </span>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginTop: 2 }}>
          <span style={{ fontSize: 24, fontWeight: 800, letterSpacing: "-0.03em", lineHeight: 1 }} aria-label={`Readiness ${score} out of 100`}>
            {score}
          </span>
          <StatusBadge tone={readinessTone(score)}>{tier}</StatusBadge>
        </div>
        {(row.revisionOf || row.revisionCount > 0) && (
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {row.revisionOf && (
              <Tag title={`A revision of ${row.revisionOf.title}`}>
                Revision · {row.revisionOf.scoreDelta >= 0 ? "+" : ""}
                {row.revisionOf.scoreDelta} vs original
              </Tag>
            )}
            {row.revisionCount > 0 && (
              <Tag>
                {row.revisionCount} revision{row.revisionCount === 1 ? "" : "s"}
              </Tag>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function ExportMenu({ assetIds }: { assetIds: string[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", down);
    return () => document.removeEventListener("mousedown", down);
  }, [open]);
  const ids = encodeURIComponent(assetIds.slice(0, 200).join(","));
  return (
    <div ref={ref} style={{ position: "relative" }}>
      <button type="button" className={cx(s.btn, s.btnSm, s.btnGhost)} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <Icon name="download" />
        <span>Export</span>
      </button>
      {open && (
        <div className={s.menu} role="menu" style={{ minWidth: 220, right: 0 }}>
          <a role="menuitem" className={s.menuItem} href={`/api/signal/export?format=csv&ids=${ids}`} download onClick={() => setOpen(false)}>
            Spreadsheet (CSV)
          </a>
          <a role="menuitem" className={s.menuItem} href={`/api/signal/export?format=pdf&ids=${ids}`} download onClick={() => setOpen(false)}>
            Summary PDF
          </a>
        </div>
      )}
    </div>
  );
}

export function LibraryGrid({
  rows,
  clientNames,
  campaigns,
  canExport,
  canUpload,
}: {
  rows: LibraryRow[];
  clientNames: Record<string, string>;
  campaigns: string[];
  canExport: boolean;
  canUpload: boolean;
}) {
  const [query, setQuery] = useState("");
  const [format, setFormat] = useState<Format | "all">("all");
  const [platform, setPlatform] = useState<Platform | "all">("all");
  const [campaign, setCampaign] = useState("all");
  const [readiness, setReadiness] = useState<ReadinessFilter>("all");
  const [dates, setDates] = useState<DateFilter>("all");
  const [sort, setSort] = useState<SortValue>("recent");
  const [view, setView] = useState<View>("grid");
  const [picked, setPicked] = useState<string[]>([]);

  const videoCount = rows.filter((r) => r.asset.format === "video").length;
  const staticCount = rows.length - videoCount;
  const platformsPresent = PLATFORMS.filter((p) => rows.some((r) => r.asset.platforms.includes(p)));
  const filtering = query !== "" || format !== "all" || platform !== "all" || campaign !== "all" || readiness !== "all" || dates !== "all";

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const cutoff = dates === "all" ? 0 : nowMs() - Number(dates) * DAY;
    const out = rows.filter(({ asset: a }) => {
      if (format !== "all" && a.format !== format) return false;
      if (platform !== "all" && !a.platforms.includes(platform)) return false;
      if (campaign !== "all" && a.campaign !== campaign) return false;
      if (cutoff && new Date(a.createdAtIso).getTime() < cutoff) return false;
      const score = Math.round(a.score);
      if (readiness === "ready" && score < 85) return false;
      if (readiness === "minor" && (score < 70 || score >= 85)) return false;
      if (readiness === "revise" && score >= 70) return false;
      if (q && !`${a.filename} ${readableTitle(a.filename)} ${a.campaign ?? ""}`.toLowerCase().includes(q)) return false;
      return true;
    });
    out.sort((x, y) => {
      switch (sort) {
        case "score-desc":
          return y.asset.score - x.asset.score;
        case "score-asc":
          return x.asset.score - y.asset.score;
        case "attention":
          return x.asset.score - y.asset.score || y.asset.failedChecks - x.asset.failedChecks;
        default:
          return new Date(y.asset.createdAtIso).getTime() - new Date(x.asset.createdAtIso).getTime();
      }
    });
    return out;
  }, [rows, query, format, platform, campaign, readiness, dates, sort]);

  const pickedRows = picked.map((id) => rows.find((r) => r.asset.id === id)).filter((r): r is LibraryRow => Boolean(r));
  const sameFormat = pickedRows.length === 2 && pickedRows[0].asset.format === pickedRows[1].asset.format;
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= 2 ? [p[1], id] : [...p, id]));
  const clear = () => {
    setQuery("");
    setFormat("all");
    setPlatform("all");
    setCampaign("all");
    setReadiness("all");
    setDates("all");
  };

  return (
    <section style={{ display: "flex", flexDirection: "column", gap: 14 }} aria-label="Creative library">
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
        <label style={{ position: "relative", flex: "1 1 220px", maxWidth: 320 }}>
          <span className="sr-only" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>
            Search creative
          </span>
          <input className={s.input} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search creative" style={{ width: "100%" }} />
        </label>
        <Segmented
          label="Format"
          value={format}
          onChange={setFormat}
          options={[
            { value: "all", label: `All · ${rows.length}` },
            { value: "video", label: `Video · ${videoCount}` },
            { value: "static", label: `Static · ${staticCount}` },
          ]}
        />
        {platformsPresent.length > 1 && field("Placement", platform, (v) => setPlatform(v as Platform | "all"), [{ value: "all", label: "All placements" }, ...platformsPresent.map((p) => ({ value: p, label: PLATFORM_LABEL[p] }))])}
        {campaigns.length > 0 && field("Campaign", campaign, setCampaign, [{ value: "all", label: "All campaigns" }, ...campaigns.map((c) => ({ value: c, label: c }))])}
        {field("Readiness", readiness, (v) => setReadiness(v as ReadinessFilter), [
          { value: "all", label: "Any readiness" },
          { value: "ready", label: "Ready for review (85+)" },
          { value: "minor", label: "Minor improvements (70–84)" },
          { value: "revise", label: "Needs revision (under 70)" },
        ])}
        {field("Date", dates, (v) => setDates(v as DateFilter), [
          { value: "all", label: "All time" },
          { value: "7", label: "Last 7 days" },
          { value: "30", label: "Last 30 days" },
          { value: "90", label: "Last 90 days" },
        ])}
        <span style={{ marginLeft: "auto", display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          {field("Sort", sort, (v) => setSort(v as SortValue), [
            { value: "recent", label: "Most recent" },
            { value: "score-desc", label: "Highest readiness" },
            { value: "score-asc", label: "Lowest readiness" },
            { value: "attention", label: "Needs attention first" },
          ])}
          <div role="group" aria-label="View" style={{ display: "flex", gap: 2 }}>
            {(["grid", "list"] as const).map((v) => (
              <button key={v} type="button" className={s.iconBtn} aria-label={`${v === "grid" ? "Grid" : "List"} view`} aria-pressed={view === v} onClick={() => setView(v)} style={view === v ? { color: "var(--ws-accent)" } : undefined}>
                <Icon name={v === "grid" ? "grid" : "list"} />
              </button>
            ))}
          </div>
          {canExport && visible.length > 0 && <ExportMenu assetIds={visible.map((r) => r.asset.id)} />}
        </span>
      </div>

      {picked.length > 0 && (
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", padding: "10px 14px", borderRadius: "var(--ws-radius)", background: "var(--ws-surface)", border: "1px solid var(--ws-hairline)" }}>
          <span style={{ fontSize: 14 }}>
            {picked.length} selected.{" "}
            {picked.length < 2 ? "Pick one more to compare." : sameFormat ? "" : "Compare needs two creatives of the same format."}
          </span>
          {sameFormat ? (
            <Button variant="primary" href={`/signal/compare?ids=${picked.join(",")}`}>
              Compare selected
            </Button>
          ) : (
            <Button variant="primary" disabled>
              Compare selected
            </Button>
          )}
          <Button variant="ghost" onClick={() => setPicked([])}>
            Clear
          </Button>
        </div>
      )}

      <span style={{ fontSize: 13, color: "var(--ws-ink-45)" }} aria-live="polite">
        {filtering ? `${visible.length} of ${rows.length} creative${rows.length === 1 ? "" : "s"}` : `${rows.length} creative${rows.length === 1 ? "" : "s"}`}
      </span>

      {visible.length === 0 ? (
        <EmptyState
          emoji="🔍"
          title={rows.length === 0 ? "No creative here yet" : "Nothing matches these filters"}
          description={rows.length === 0 ? "Analyse a video or static to see it here." : "Try widening the filters, or clear them to see everything in this view."}
          action={
            rows.length === 0 ? (
              canUpload ? (
                <Button variant="primary" icon="upload" href="/signal/analyze">
                  Analyse creative
                </Button>
              ) : undefined
            ) : (
              <Button variant="ghost" onClick={clear}>
                Clear filters
              </Button>
            )
          }
        />
      ) : view === "grid" ? (
        <div style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fill, minmax(250px, 1fr))" }}>
          {visible.map((row) => (
            <AssetCard key={row.asset.id} row={row} view="grid" selected={picked.includes(row.asset.id)} onToggle={() => toggle(row.asset.id)} clientName={row.asset.clientId ? (clientNames[row.asset.clientId] ?? null) : null} />
          ))}
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {visible.map((row) => (
            <AssetCard key={row.asset.id} row={row} view="list" selected={picked.includes(row.asset.id)} onToggle={() => toggle(row.asset.id)} clientName={row.asset.clientId ? (clientNames[row.asset.clientId] ?? null) : null} />
          ))}
        </div>
      )}
    </section>
  );
}
