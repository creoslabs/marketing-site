"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { PLATFORMS, PLATFORM_LABEL, type Asset, type Format, type Platform } from "./data";
import { readinessTier } from "./methodology";
import { assetShapeLabel, readableTitle, readinessTone } from "./presentation";
import { groupByCreative } from "./grouping";
import { objectiveLabel } from "./methodology";
import { useDeleteAsset } from "./delete-asset-button";
import { Button, Tag, appStyles as s, cx } from "@/components/app/ui";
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
const VIEW_KEY = "signal:library-view";
// Module-level so render stays pure.
const nowMs = () => Date.now();

const TONE_COLOUR = { good: "var(--ws-success)", amber: "var(--ws-amber)", bad: "var(--ws-error)" } as const;
const TONE_ICON: Record<"good" | "amber" | "bad", IconName> = { good: "check", amber: "alert", bad: "cross" };

function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  return (
    <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 13, color: "var(--ws-ink-60)" }}>
      {label}
      <select className={s.input} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function useDismiss(ref: React.RefObject<HTMLElement | null>, open: boolean, close: () => void) {
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && close();
    const key = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", down);
      document.removeEventListener("keydown", key);
    };
  }, [ref, open, close]);
}

// The creative at its own shape, never stretched or cropped, on a neutral
// ground so a 16:9 video and a 9:16 one sit side by side.
function Thumb({ asset, frame }: { asset: Asset; frame: React.CSSProperties }) {
  const [failed, setFailed] = useState(false);
  const icon: IconName = asset.format === "video" ? "video" : "image";
  return (
    <div style={{ background: "#0f0f0e", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden", color: "var(--ws-ink-45)", position: "relative", ...frame }}>
      {asset.assetUrl && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element -- a signed Supabase Storage URL, not a static asset next/image can optimize
        <img src={asset.assetUrl} alt="" onError={() => setFailed(true)} style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }} />
      ) : (
        <Icon name={icon} size={28} />
      )}
    </div>
  );
}

function CardMenu({ asset, title, onDark }: { asset: Asset; title: string; onDark?: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { remove, pending } = useDeleteAsset(asset.id, title);
  useDismiss(ref, open, () => setOpen(false));
  return (
    <div ref={ref} style={{ position: "relative" }}>
      <button type="button" className={s.iconBtn} aria-label={`Actions for ${title}`} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)} style={onDark ? { background: "rgba(11,11,10,0.72)", border: "none" } : undefined}>
        <Icon name="more" />
      </button>
      {open && (
        <div className={s.menu} role="menu" style={{ minWidth: 180, right: 0 }}>
          <Link role="menuitem" className={s.menuItem} href={`/signal/report/${asset.id}`}>
            Open report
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

function Readiness({ score, compact }: { score: number; compact?: boolean }) {
  const tone = readinessTone(score);
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, color: TONE_COLOUR[tone], fontSize: compact ? 12 : 13, fontWeight: 600 }}>
      <Icon name={TONE_ICON[tone]} size={13} />
      {readinessTier(score)}
    </span>
  );
}

// The other analyses of the same file (another placement or objective, a re-run):
// each is its own report and score, shown together under the creative.
function OtherAnalyses({ others }: { others: LibraryRow[] }) {
  const [open, setOpen] = useState(false);
  if (others.length === 0) return null;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} style={{ all: "unset", cursor: "pointer", fontSize: 12, fontWeight: 600, color: "var(--ws-ink-60)", display: "inline-flex", gap: 6, alignItems: "center" }}>
        <Icon name="chevronDown" size={12} style={{ transform: open ? "rotate(180deg)" : "none" }} />
        {others.length} other analys{others.length === 1 ? "is" : "es"} of this file
      </button>
      {open && (
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 6 }}>
          {others.map(({ asset: o }) => (
            <li key={o.id} style={{ fontSize: 12, lineHeight: 1.4 }}>
              <Link href={`/signal/report/${o.id}`} style={{ color: "inherit", display: "flex", justifyContent: "space-between", gap: 10 }}>
                <span style={{ color: "var(--ws-ink-60)" }}>
                  {PLATFORM_LABEL[o.platforms[0]]}
                  {o.platforms.length > 1 ? ` +${o.platforms.length - 1}` : ""} · {objectiveLabel(o.objective)} · {o.postedAt}
                </span>
                <b>{Math.round(o.score)}</b>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function GridCard({ row, others, workspace }: { row: LibraryRow; others: LibraryRow[]; workspace: string | null }) {
  const { asset } = row;
  const title = readableTitle(asset.filename);
  const score = Math.round(asset.score);
  const extra = asset.platforms.length - 1;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10, minWidth: 0 }}>
      <div style={{ position: "relative" }}>
        <Link href={`/signal/report/${asset.id}`} aria-label={`Open report for ${title}`} style={{ display: "block" }}>
          <Thumb asset={asset} frame={{ aspectRatio: "16 / 10", borderRadius: "var(--ws-radius)", border: "1px solid var(--ws-hairline)" }} />
        </Link>
        <span style={{ position: "absolute", left: 10, bottom: 10, display: "inline-flex", alignItems: "baseline", gap: 4, padding: "3px 10px", borderRadius: 999, background: "rgba(11,11,10,0.82)", pointerEvents: "none" }} aria-label={`Readiness ${score} out of 100`}>
          <span style={{ fontSize: 18, fontWeight: 800, letterSpacing: "-0.02em", color: TONE_COLOUR[readinessTone(score)] }}>{score}</span>
          <span style={{ fontSize: 11, color: "var(--ws-ink-60)" }}>/100</span>
        </span>
        {asset.format === "video" && asset.duration && (
          <span style={{ position: "absolute", right: 10, bottom: 10, padding: "2px 8px", borderRadius: 999, background: "rgba(11,11,10,0.82)", fontSize: 12, fontWeight: 600, pointerEvents: "none" }}>{asset.duration}</span>
        )}
        <div style={{ position: "absolute", right: 8, top: 8 }}>
          <CardMenu asset={asset} title={title} onDark />
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 3, minWidth: 0 }}>
        <Link href={`/signal/report/${asset.id}`} title={asset.filename} style={{ color: "inherit", fontSize: 15, fontWeight: 600, lineHeight: 1.3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {title}
        </Link>
        <span style={{ fontSize: 13, color: "var(--ws-ink-60)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {[workspace, assetShapeLabel(asset), asset.postedAt].filter(Boolean).join(" · ")}
        </span>
        <span style={{ fontSize: 13, color: "var(--ws-ink-45)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {PLATFORM_LABEL[asset.platforms[0]]}
          {extra > 0 ? ` +${extra}` : ""}
        </span>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginTop: 2 }}>
          <Readiness score={score} compact />
          {row.revisionOf && (
            <Tag title={`A revision of ${row.revisionOf.title}`}>
              {row.revisionOf.scoreDelta >= 0 ? "+" : ""}
              {row.revisionOf.scoreDelta} vs original
            </Tag>
          )}
          {row.revisionCount > 0 && (
            <Tag>
              {row.revisionCount} revision{row.revisionCount === 1 ? "" : "s"}
            </Tag>
          )}
        </div>
        <OtherAnalyses others={others} />
      </div>
    </div>
  );
}

// The list view: one row per creative, scannable down the page.
function ListTable({ groups, workspaceOf }: { groups: { row: LibraryRow; others: LibraryRow[] }[]; workspaceOf: (a: Asset) => string | null }) {
  const th: React.CSSProperties = { textAlign: "left", padding: "10px 12px", fontSize: 12, fontWeight: 600, color: "var(--ws-ink-45)", whiteSpace: "nowrap" };
  const td: React.CSSProperties = { padding: "10px 12px", fontSize: 14, verticalAlign: "middle", borderTop: "1px solid var(--ws-hairline)" };
  return (
    <div style={{ overflowX: "auto", minWidth: 0, maxWidth: "100%", border: "1px solid var(--ws-hairline)", borderRadius: "var(--ws-radius)", background: "var(--ws-surface)" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 760 }}>
        <thead>
          <tr>
            <th scope="col" style={th}>
              Creative
            </th>
            <th scope="col" style={th}>
              Workspace
            </th>
            <th scope="col" style={th}>
              Placements
            </th>
            <th scope="col" style={th}>
              Readiness
            </th>
            <th scope="col" style={th}>
              Analysed
            </th>
            <th scope="col" style={{ ...th, width: 48, position: "relative" }}>
              <span style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {groups.map(({ row, others }) => {
            const { asset } = row;
            const title = readableTitle(asset.filename);
            const score = Math.round(asset.score);
            const extra = asset.platforms.length - 1;
            return (
              <tr key={asset.id}>
                <td style={td}>
                  <Link href={`/signal/report/${asset.id}`} style={{ display: "flex", alignItems: "center", gap: 12, color: "inherit", minWidth: 0 }}>
                    <Thumb asset={asset} frame={{ width: 76, height: 48, flex: "none", borderRadius: "var(--ws-radius-sm)" }} />
                    <span style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
                      <span title={asset.filename} style={{ fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 340 }}>
                        {title}
                      </span>
                      <span style={{ fontSize: 12, color: "var(--ws-ink-60)" }}>
                        {assetShapeLabel(asset)}
                        {asset.format === "video" && asset.duration ? ` · ${asset.duration}` : ""}
                        {row.revisionOf ? ` · ${row.revisionOf.scoreDelta >= 0 ? "+" : ""}${row.revisionOf.scoreDelta} vs original` : ""}
                      </span>
                    </span>
                  </Link>
                  {others.length > 0 && (
                    <div style={{ paddingLeft: 88, paddingTop: 6 }}>
                      <OtherAnalyses others={others} />
                    </div>
                  )}
                </td>
                <td style={{ ...td, color: "var(--ws-ink-60)" }}>{workspaceOf(asset) ?? "—"}</td>
                <td style={{ ...td, color: "var(--ws-ink-60)", whiteSpace: "nowrap" }}>
                  {PLATFORM_LABEL[asset.platforms[0]]}
                  {extra > 0 ? ` +${extra}` : ""}
                </td>
                <td style={td}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
                    <span style={{ fontSize: 18, fontWeight: 800, minWidth: 28 }}>{score}</span>
                    <Readiness score={score} compact />
                  </span>
                </td>
                <td style={{ ...td, color: "var(--ws-ink-60)", whiteSpace: "nowrap" }}>{asset.postedAt}</td>
                <td style={td}>
                  <CardMenu asset={asset} title={title} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function ExportMenu({ assetIds }: { assetIds: string[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(ref, open, () => setOpen(false));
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
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersRef = useRef<HTMLDivElement>(null);
  useDismiss(filtersRef, filtersOpen, () => setFiltersOpen(false));

  // The last view chosen is remembered in this browser. Applied after load so
  // the server-rendered page and the browser agree.
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(VIEW_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- read after hydration so the server and browser agree
      if (saved === "grid" || saved === "list") setView(saved);
    } catch {
      // Remembering the view is a convenience.
    }
  }, []);
  const chooseView = (v: View) => {
    setView(v);
    try {
      window.localStorage.setItem(VIEW_KEY, v);
    } catch {
      // As above.
    }
  };

  const videoCount = rows.filter((r) => r.asset.format === "video").length;
  const staticCount = rows.length - videoCount;
  const platformsPresent = PLATFORMS.filter((p) => rows.some((r) => r.asset.platforms.includes(p)));
  const secondary = (platform !== "all" ? 1 : 0) + (campaign !== "all" ? 1 : 0) + (readiness !== "all" ? 1 : 0) + (dates !== "all" ? 1 : 0);
  const filtering = query !== "" || format !== "all" || secondary > 0;
  const workspaceOf = (a: Asset) => (a.clientId ? (clientNames[a.clientId] ?? null) : null);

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

  // Analyses of the same file shown together, by content hash.
  const grouped = useMemo(() => groupByCreative(visible), [visible]);

  const clear = () => {
    setQuery("");
    setFormat("all");
    setPlatform("all");
    setCampaign("all");
    setReadiness("all");
    setDates("all");
  };
  // Workspace names only help when the library spans several.
  const showWorkspace = new Set(rows.map((r) => r.asset.clientId)).size > 1;

  return (
    <section style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0, maxWidth: "100%" }} aria-label="Creative library">
      {/* One row: find, narrow down, order, view, export. */}
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <input className={s.input} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search creative" aria-label="Search creative" style={{ flex: "1 1 220px", minWidth: 0, maxWidth: 360 }} />
        {videoCount > 0 && staticCount > 0 && (
          <Segmented
            label="Format"
            value={format}
            onChange={setFormat}
            options={[
              { value: "all", label: "All" },
              { value: "video", label: `Video · ${videoCount}` },
              { value: "static", label: `Static · ${staticCount}` },
            ]}
          />
        )}
        <div ref={filtersRef} style={{ position: "relative" }}>
          <button type="button" className={cx(s.btn, s.btnSm, s.btnGhost)} aria-haspopup="dialog" aria-expanded={filtersOpen} onClick={() => setFiltersOpen((v) => !v)}>
            <Icon name="filter" />
            <span>Filters{secondary > 0 ? ` · ${secondary}` : ""}</span>
          </button>
          {filtersOpen && (
            <div className={cx(s.menu, s.menuLeft)} role="dialog" aria-label="Filters" style={{ minWidth: 280, display: "flex", flexDirection: "column", gap: 12, padding: 16 }}>
              {platformsPresent.length > 1 && <Select label="Placement" value={platform} onChange={(v) => setPlatform(v as Platform | "all")} options={[{ value: "all", label: "All placements" }, ...platformsPresent.map((p) => ({ value: p, label: PLATFORM_LABEL[p] }))]} />}
              {campaigns.length > 0 && <Select label="Campaign" value={campaign} onChange={setCampaign} options={[{ value: "all", label: "All campaigns" }, ...campaigns.map((c) => ({ value: c, label: c }))]} />}
              <Select
                label="Readiness"
                value={readiness}
                onChange={(v) => setReadiness(v as ReadinessFilter)}
                options={[
                  { value: "all", label: "Any readiness" },
                  { value: "ready", label: "Ready for review (85+)" },
                  { value: "minor", label: "Minor improvements (70–84)" },
                  { value: "revise", label: "Needs revision (under 70)" },
                ]}
              />
              <Select
                label="Analysed"
                value={dates}
                onChange={(v) => setDates(v as DateFilter)}
                options={[
                  { value: "all", label: "Any time" },
                  { value: "7", label: "Last 7 days" },
                  { value: "30", label: "Last 30 days" },
                  { value: "90", label: "Last 90 days" },
                ]}
              />
              {secondary > 0 && (
                <Button variant="ghost" size="sm" onClick={() => { setPlatform("all"); setCampaign("all"); setReadiness("all"); setDates("all"); }}>
                  Clear filters
                </Button>
              )}
            </div>
          )}
        </div>
        <span style={{ marginLeft: "auto", display: "flex", gap: 8, alignItems: "center" }}>
          <select className={s.input} value={sort} onChange={(e) => setSort(e.target.value as SortValue)} aria-label="Sort" style={{ width: "auto" }}>
            <option value="recent">Most recent</option>
            <option value="score-desc">Highest readiness</option>
            <option value="score-asc">Lowest readiness</option>
            <option value="attention">Needs attention first</option>
          </select>
          <div role="group" aria-label="View" style={{ display: "flex", gap: 2 }}>
            {(["grid", "list"] as const).map((v) => (
              <button key={v} type="button" className={s.iconBtn} aria-label={`${v === "grid" ? "Grid" : "List"} view`} aria-pressed={view === v} onClick={() => chooseView(v)} style={view === v ? { color: "var(--ws-accent)" } : undefined}>
                <Icon name={v === "grid" ? "grid" : "list"} />
              </button>
            ))}
          </div>
          {canExport && visible.length > 0 && <ExportMenu assetIds={visible.map((r) => r.asset.id)} />}
        </span>
      </div>

      {filtering && (
        <div style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 13, color: "var(--ws-ink-60)" }} aria-live="polite">
          <span>
            Showing {visible.length} of {rows.length} creative{rows.length === 1 ? "" : "s"}
          </span>
          <button type="button" onClick={clear} style={{ all: "unset", cursor: "pointer", color: "var(--ws-accent)", fontWeight: 600 }}>
            Clear filters
          </button>
        </div>
      )}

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
        <div style={{ display: "grid", gap: "26px 20px", gridTemplateColumns: "repeat(auto-fill, minmax(270px, 1fr))" }}>
          {grouped.map(({ row, others }) => (
            <GridCard key={row.asset.id} row={row} others={others} workspace={showWorkspace ? workspaceOf(row.asset) : null} />
          ))}
        </div>
      ) : (
        <ListTable groups={grouped} workspaceOf={workspaceOf} />
      )}
    </section>
  );
}
