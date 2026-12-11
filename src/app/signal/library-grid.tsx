"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PLATFORMS, PLATFORM_LABEL, type Asset, type Format, type Platform } from "./data";
import { readinessTier } from "./methodology";
import { assetShapeLabel, assetTitle, readinessTone } from "./presentation";
import { groupByCreative } from "./grouping";
import { objectiveLabel } from "./methodology";
import { useDeleteAsset } from "./delete-asset-button";
import { Button, Tag, appStyles as s, cx } from "@/components/app/ui";
import { Icon, type IconName } from "@/components/app/icons";
import { Segmented } from "@/components/app/controls";
import { EmptyState } from "@/components/ws-empty-state";
import { useToast } from "@/components/ws-toast";
import { RenameDialog } from "./rename-asset";
import { LibraryTable, ColumnChooser, COLUMNS, DEFAULT_COLUMNS, ReviewTag } from "./library-table";
import { MANUAL_STATUSES, REVIEW_LABEL, REVIEW_STATUSES, type ReviewStatus } from "@/lib/signal/review";
import { labelFor } from "@/lib/signal/taxonomy";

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
export function Thumb({ asset, frame, fit = "contain" }: { asset: Asset; frame: React.CSSProperties; fit?: "contain" | "cover" }) {
  const [failed, setFailed] = useState(false);
  const icon: IconName = asset.format === "video" ? "video" : "image";
  return (
    <div style={{ background: "var(--ws-ground)", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden", color: "var(--ws-ink-45)", position: "relative", ...frame }}>
      {asset.assetUrl && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element -- a signed Supabase Storage URL, not a static asset next/image can optimize
        <img src={asset.assetUrl} alt="" onError={() => setFailed(true)} style={{ width: "100%", height: "100%", objectFit: fit, display: "block" }} />
      ) : (
        <Icon name={icon} size={28} />
      )}
    </div>
  );
}

function CardMenu({ asset, title, onDark, canRename }: { asset: Asset; title: string; onDark?: boolean; canRename?: boolean }) {
  const [open, setOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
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
          {canRename && (
            <button type="button" role="menuitem" className={s.menuItem} onClick={() => { setOpen(false); setRenaming(true); }}>
              Rename
            </button>
          )}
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
      {renaming && <RenameDialog assetId={asset.id} current={asset.displayName ?? null} filename={asset.filename} onClose={() => setRenaming(false)} />}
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

function GridCard({ row, others, workspace, selected, onToggle, canRename }: { row: LibraryRow; others: LibraryRow[]; workspace: string | null; selected: boolean; onToggle?: () => void; canRename?: boolean }) {
  const { asset } = row;
  const title = assetTitle(asset);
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
          <CardMenu asset={asset} title={title} onDark canRename={canRename} />
        </div>
        {onToggle && (
          <label style={{ position: "absolute", left: 8, top: 8, padding: 6, borderRadius: 999, background: "rgba(11,11,10,0.72)", display: "flex", cursor: "pointer" }}>
            <input type="checkbox" aria-label={`Select ${title}`} checked={selected} onChange={onToggle} />
          </label>
        )}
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
          <ReviewTag status={asset.reviewStatus} />
          {asset.campaign && <Tag>{asset.campaign}</Tag>}
          {asset.versionLabel && <Tag>{asset.versionLabel}</Tag>}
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

function ExportMenu({ assetIds, label = "Export" }: { assetIds: string[]; label?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(ref, open, () => setOpen(false));
  const ids = encodeURIComponent(assetIds.slice(0, 200).join(","));
  return (
    <div ref={ref} style={{ position: "relative" }}>
      <button type="button" className={cx(s.btn, s.btnSm, s.btnGhost)} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <Icon name="download" />
        <span>{label}</span>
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

// What can be done to the selected creatives. Each is one request to the bulk route, which checks the person's role and that
// every creative is in their organisation and workspace again on the server; this only decides what to offer.
function BulkBar({ ids, canEdit, canApprove, canExport, viewingArchived, onDone, onClear }: { ids: string[]; canEdit: boolean; canApprove: boolean; canExport: boolean; viewingArchived: boolean; onDone: () => void; onClear: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [menu, setMenu] = useState<null | "status" | "campaign" | "tag">(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(ref, menu !== null, () => setMenu(null));

  async function run(action: Record<string, unknown>, done: string) {
    setBusy(true);
    const res = await fetch("/api/signal/assets/bulk", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids, action }) });
    const data = (await res.json().catch(() => null)) as { updated?: number; skipped?: { reason: string }[]; error?: string } | null;
    setBusy(false);
    setMenu(null);
    setText("");
    if (!res.ok && !data?.updated) return toast(data?.skipped?.[0]?.reason ?? data?.error ?? "That didn’t work.", "error");
    const skipped = data?.skipped?.length ?? 0;
    toast(skipped ? `${done} (${data?.updated} of ${ids.length}; ${skipped} skipped: ${data?.skipped?.[0]?.reason})` : done, skipped ? "info" : "success");
    onDone();
    router.refresh();
  }

  const n = ids.length;
  return (
    <div ref={ref} role="region" aria-label="Selected creatives" style={{ position: "sticky", top: 64, zIndex: 20, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", padding: "10px 14px", borderRadius: "var(--ws-radius)", background: "var(--ws-surface-header)", border: "1px solid var(--ws-hairline-strong)" }}>
      <span style={{ fontSize: 14, fontWeight: 700 }}>{n} selected</span>
      {canEdit && (
        <>
          <div style={{ position: "relative" }}>
            <button type="button" className={cx(s.btn, s.btnSm, s.btnGhost)} disabled={busy} aria-haspopup="menu" aria-expanded={menu === "status"} onClick={() => setMenu(menu === "status" ? null : "status")}>
              Review status
            </button>
            {menu === "status" && (
              <div className={cx(s.menu, s.menuLeft)} role="menu" style={{ minWidth: 240 }}>
                {MANUAL_STATUSES.filter((st) => canApprove || st !== "approved_for_testing").map((st) => (
                  <button key={st} type="button" role="menuitem" className={s.menuItem} onClick={() => run({ type: "status", status: st }, `Marked ${REVIEW_LABEL[st].toLowerCase()}.`)}>
                    {REVIEW_LABEL[st]}
                  </button>
                ))}
              </div>
            )}
          </div>
          {(["campaign", "tag"] as const).map((kind) => (
            <div key={kind} style={{ position: "relative" }}>
              <button type="button" className={cx(s.btn, s.btnSm, s.btnGhost)} disabled={busy} aria-haspopup="dialog" aria-expanded={menu === kind} onClick={() => { setMenu(menu === kind ? null : kind); setText(""); }}>
                {kind === "campaign" ? "Assign campaign" : "Add tag"}
              </button>
              {menu === kind && (
                <form
                  className={cx(s.menu, s.menuLeft)}
                  role="dialog"
                  aria-label={kind === "campaign" ? "Assign campaign" : "Add tag"}
                  style={{ minWidth: 260, display: "flex", gap: 8, padding: 12 }}
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (kind === "campaign") run({ type: "campaign", campaign: text }, text.trim() ? `Assigned to ${text.trim()}.` : "Campaign cleared.");
                    else if (text.trim()) run({ type: "tag_add", tag: text }, `Tagged ${text.trim().toLowerCase()}.`);
                  }}
                >
                  <input className={s.input} autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder={kind === "campaign" ? "Campaign name (blank to clear)" : "Tag"} aria-label={kind === "campaign" ? "Campaign name" : "Tag"} maxLength={kind === "campaign" ? 80 : 40} style={{ flex: 1, minWidth: 0 }} />
                  <button type="submit" className={cx(s.btn, s.btnSm, s.btnPrimary)} disabled={busy}>
                    Apply
                  </button>
                </form>
              )}
            </div>
          ))}
          <button type="button" className={cx(s.btn, s.btnSm, s.btnGhost)} disabled={busy} onClick={() => run({ type: viewingArchived ? "restore" : "archive" }, viewingArchived ? "Restored." : "Archived. They can be restored from Show archived.")}>
            {viewingArchived ? "Restore" : "Archive"}
          </button>
        </>
      )}
      {n === 2 && (
        <Link className={cx(s.btn, s.btnSm, s.btnGhost)} href={`/signal/compare?ids=${ids.join(",")}`}>
          Compare
        </Link>
      )}
      {canExport && <ExportMenu assetIds={ids} label="Export or summarise" />}
      <button type="button" onClick={onClear} style={{ all: "unset", cursor: "pointer", marginLeft: "auto", fontSize: 13, fontWeight: 600, color: "var(--ws-ink-60)" }}>
        Clear selection
      </button>
    </div>
  );
}

const PAGE = 60;
// The statuses that mean a review is still open.
const OPEN_REVIEW: ReviewStatus[] = ["revision_required", "awaiting_revised", "ready_for_review"];
const COLUMNS_KEY = "signal:library-columns";

export function LibraryGrid({
  rows,
  clientNames,
  campaigns,
  canExport,
  canUpload,
  canEdit = false,
  canApprove = false,
  initial,
}: {
  rows: LibraryRow[];
  clientNames: Record<string, string>;
  campaigns: string[];
  canExport: boolean;
  canUpload: boolean;
  // Member or above: may change review status, campaign, tags and archive. Approval needs an admin.
  canEdit?: boolean;
  canApprove?: boolean;
  // Filters set by a link (a dashboard tile opens the library already filtered).
  initial?: { readiness?: ReadinessFilter; review?: ReviewStatus | "open"; unclassified?: boolean };
}) {
  const [query, setQuery] = useState("");
  const [format, setFormat] = useState<Format | "all">("all");
  const [platform, setPlatform] = useState<Platform | "all">("all");
  const [campaign, setCampaign] = useState("all");
  const [readiness, setReadiness] = useState<ReadinessFilter>(initial?.readiness ?? "all");
  const [dates, setDates] = useState<DateFilter>("all");
  const [review, setReview] = useState<ReviewStatus | "all" | "open">(initial?.review ?? "all");
  const [angle, setAngle] = useState("all");
  const [hook, setHook] = useState("all");
  const [stage, setStage] = useState("all");
  const [tag, setTag] = useState("all");
  const [scoreMin, setScoreMin] = useState("");
  const [scoreMax, setScoreMax] = useState("");
  const [archived, setArchived] = useState(false);
  const [unclassified, setUnclassified] = useState(initial?.unclassified ?? false);
  const [sort, setSort] = useState<SortValue>("recent");
  const [tableSort, setTableSort] = useState<{ key: string; dir: "asc" | "desc" } | null>(null);
  const [view, setView] = useState<View>("grid");
  const [columns, setColumns] = useState<string[]>(DEFAULT_COLUMNS);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [shown, setShown] = useState(PAGE);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersRef = useRef<HTMLDivElement>(null);
  useDismiss(filtersRef, filtersOpen, () => setFiltersOpen(false));

  // The last view and the columns chosen are remembered in this browser. Applied after load so the server-rendered page and the
  // browser agree.
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(VIEW_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- read after hydration so the server and browser agree
      if (saved === "grid" || saved === "list") setView(saved);
      const cols = JSON.parse(window.localStorage.getItem(COLUMNS_KEY) ?? "null");
      if (Array.isArray(cols) && cols.every((c) => typeof c === "string")) setColumns(cols.filter((c) => COLUMNS.some((x) => x.key === c)));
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
  const chooseColumns = (keys: string[]) => {
    setColumns(keys);
    try {
      window.localStorage.setItem(COLUMNS_KEY, JSON.stringify(keys));
    } catch {
      // As above.
    }
  };

  const live = useMemo(() => rows.filter((r) => !r.asset.archivedAt), [rows]);
  const archivedCount = rows.length - live.length;
  const pool = archived ? rows.filter((r) => r.asset.archivedAt) : live;
  const videoCount = pool.filter((r) => r.asset.format === "video").length;
  const staticCount = pool.length - videoCount;
  const platformsPresent = PLATFORMS.filter((p) => pool.some((r) => r.asset.platforms.includes(p)));
  const present = (dimension: string) => [...new Set(pool.map((r) => r.asset.classification?.[dimension]?.value).filter((x): x is string => Boolean(x)))].sort();
  const tagsPresent = [...new Set(pool.flatMap((r) => r.asset.tags ?? []))].sort();
  const statusesPresent = REVIEW_STATUSES.filter((st) => pool.some((r) => (r.asset.reviewStatus ?? "assessment_complete") === st));
  const secondary = [platform, campaign, readiness, dates, review, angle, hook, stage, tag].filter((v) => v !== "all").length + (scoreMin || scoreMax ? 1 : 0) + (unclassified ? 1 : 0);
  const filtering = query !== "" || format !== "all" || secondary > 0;
  const workspaceOf = (a: Asset) => (a.clientId ? (clientNames[a.clientId] ?? null) : null);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const cutoff = dates === "all" ? 0 : nowMs() - Number(dates) * DAY;
    const lo = scoreMin === "" ? -Infinity : Number(scoreMin);
    const hi = scoreMax === "" ? Infinity : Number(scoreMax);
    const out = pool.filter(({ asset: a }) => {
      if (format !== "all" && a.format !== format) return false;
      if (platform !== "all" && !a.platforms.includes(platform)) return false;
      if (campaign !== "all" && a.campaign !== campaign) return false;
      if (review === "open" ? !OPEN_REVIEW.includes(a.reviewStatus ?? "assessment_complete") : review !== "all" && (a.reviewStatus ?? "assessment_complete") !== review) return false;
      if (angle !== "all" && a.classification?.messagingAngle?.value !== angle) return false;
      if (hook !== "all" && a.classification?.hookTactic?.value !== hook) return false;
      if (stage !== "all" && a.classification?.funnelStage?.value !== stage) return false;
      if (tag !== "all" && !(a.tags ?? []).includes(tag)) return false;
      if (unclassified && a.classification && Object.keys(a.classification).length > 0) return false;
      if (cutoff && new Date(a.createdAtIso).getTime() < cutoff) return false;
      const score = Math.round(a.score);
      if (score < lo || score > hi) return false;
      if (readiness === "ready" && score < 85) return false;
      if (readiness === "minor" && (score < 70 || score >= 85)) return false;
      if (readiness === "revise" && score >= 70) return false;
      if (q && !`${a.filename} ${assetTitle(a)} ${a.campaign ?? ""} ${(a.tags ?? []).join(" ")}`.toLowerCase().includes(q)) return false;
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
  }, [pool, query, format, platform, campaign, readiness, dates, review, angle, hook, stage, tag, unclassified, scoreMin, scoreMax, sort]);

  // Analyses of the same file shown together, by content hash.
  const grouped = useMemo(() => groupByCreative(visible), [visible]);
  const page = grouped.slice(0, shown);

  const clear = () => {
    setQuery("");
    setFormat("all");
    clearSecondary();
  };
  const clearSecondary = () => {
    setPlatform("all");
    setCampaign("all");
    setReadiness("all");
    setDates("all");
    setReview("all");
    setAngle("all");
    setHook("all");
    setStage("all");
    setTag("all");
    setScoreMin("");
    setScoreMax("");
    setUnclassified(false);
  };
  // Workspace names only help when the library spans several.
  const showWorkspace = new Set(rows.map((r) => r.asset.clientId)).size > 1;
  const toggle = (id: string) => setSelected((cur) => { const n = new Set(cur); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const toggleAll = (ids: string[], on: boolean) => setSelected((cur) => { const n = new Set(cur); for (const id of ids) { if (on) n.add(id); else n.delete(id); } return n; });
  // Only creatives that are still listed can stay selected (a filter can hide a selected one).
  const selectedIds = [...selected].filter((id) => visible.some((r) => r.asset.id === id));
  const optionsOf = (dimension: string) => present(dimension).map((value) => ({ value, label: labelFor(dimension, value) }));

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
            <div className={cx(s.menu, s.menuLeft)} role="dialog" aria-label="Filters" style={{ minWidth: 300, maxHeight: "70vh", overflowY: "auto", display: "flex", flexDirection: "column", gap: 12, padding: 16 }}>
              {platformsPresent.length > 1 && <Select label="Placement" value={platform} onChange={(v) => setPlatform(v as Platform | "all")} options={[{ value: "all", label: "All placements" }, ...platformsPresent.map((p) => ({ value: p, label: PLATFORM_LABEL[p] }))]} />}
              {campaigns.length > 0 && <Select label="Campaign" value={campaign} onChange={setCampaign} options={[{ value: "all", label: "All campaigns" }, ...campaigns.map((c) => ({ value: c, label: c }))]} />}
              {(statusesPresent.length > 1 || review === "open") && <Select label="Review status" value={review} onChange={(v) => setReview(v as ReviewStatus | "all" | "open")} options={[{ value: "all", label: "Any status" }, { value: "open", label: "Open reviews" }, ...statusesPresent.map((st) => ({ value: st, label: REVIEW_LABEL[st] }))]} />}
              {present("messagingAngle").length > 0 && <Select label="Messaging angle" value={angle} onChange={setAngle} options={[{ value: "all", label: "Any angle" }, ...optionsOf("messagingAngle")]} />}
              {present("hookTactic").length > 0 && <Select label="Hook tactic" value={hook} onChange={setHook} options={[{ value: "all", label: "Any hook" }, ...optionsOf("hookTactic")]} />}
              {present("funnelStage").length > 0 && <Select label="Funnel stage" value={stage} onChange={setStage} options={[{ value: "all", label: "Any stage" }, ...optionsOf("funnelStage")]} />}
              {tagsPresent.length > 0 && <Select label="Tag" value={tag} onChange={setTag} options={[{ value: "all", label: "Any tag" }, ...tagsPresent.map((t) => ({ value: t, label: t }))]} />}
              <div style={{ display: "flex", gap: 8 }}>
                <label style={{ flex: 1, display: "flex", flexDirection: "column", gap: 4, fontSize: 13, color: "var(--ws-ink-60)" }}>
                  Score from
                  <input className={s.input} type="number" min={0} max={100} inputMode="numeric" value={scoreMin} onChange={(e) => setScoreMin(e.target.value)} placeholder="0" />
                </label>
                <label style={{ flex: 1, display: "flex", flexDirection: "column", gap: 4, fontSize: 13, color: "var(--ws-ink-60)" }}>
                  to
                  <input className={s.input} type="number" min={0} max={100} inputMode="numeric" value={scoreMax} onChange={(e) => setScoreMax(e.target.value)} placeholder="100" />
                </label>
              </div>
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
              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14 }}>
                <input type="checkbox" checked={unclassified} onChange={(e) => setUnclassified(e.target.checked)} />
                Not classified yet
              </label>
              {archivedCount > 0 && (
                <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14 }}>
                  <input type="checkbox" checked={archived} onChange={(e) => { setArchived(e.target.checked); setSelected(new Set()); }} />
                  Show archived ({archivedCount})
                </label>
              )}
              {secondary > 0 && (
                <Button variant="ghost" size="sm" onClick={clearSecondary}>
                  Clear filters
                </Button>
              )}
            </div>
          )}
        </div>
        <span style={{ marginLeft: "auto", display: "flex", gap: 8, alignItems: "center" }}>
          {view === "grid" && (
            <select className={s.input} value={sort} onChange={(e) => setSort(e.target.value as SortValue)} aria-label="Sort" style={{ width: "auto" }}>
              <option value="recent">Most recent</option>
              <option value="score-desc">Highest readiness</option>
              <option value="score-asc">Lowest readiness</option>
              <option value="attention">Needs attention first</option>
            </select>
          )}
          {view === "list" && <ColumnChooser visible={columns} onChange={chooseColumns} />}
          <div role="group" aria-label="View" style={{ display: "flex", gap: 2 }}>
            {(["grid", "list"] as const).map((v) => (
              <button key={v} type="button" className={s.iconBtn} aria-label={`${v === "grid" ? "Grid" : "Table"} view`} aria-pressed={view === v} onClick={() => chooseView(v)} style={view === v ? { color: "var(--ws-accent-text)" } : undefined}>
                <Icon name={v === "grid" ? "grid" : "list"} />
              </button>
            ))}
          </div>
          {canExport && visible.length > 0 && selectedIds.length === 0 && <ExportMenu assetIds={visible.map((r) => r.asset.id)} />}
        </span>
      </div>

      {archived && (
        <div style={{ fontSize: 13, color: "var(--ws-amber)" }}>Showing archived creative. Nothing here is deleted; select creative and choose Restore to bring it back.</div>
      )}

      {filtering && (
        <div style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 13, color: "var(--ws-ink-60)" }} aria-live="polite">
          <span>
            Showing {visible.length} of {pool.length} creative{pool.length === 1 ? "" : "s"}
          </span>
          <button type="button" onClick={clear} style={{ all: "unset", cursor: "pointer", color: "var(--ws-accent-text)", fontWeight: 600 }}>
            Clear filters
          </button>
        </div>
      )}

      {selectedIds.length > 0 && (canEdit || canExport) && (
        <BulkBar ids={selectedIds} canEdit={canEdit} canApprove={canApprove} canExport={canExport} viewingArchived={archived} onDone={() => setSelected(new Set())} onClear={() => setSelected(new Set())} />
      )}

      {visible.length === 0 ? (
        <EmptyState
          emoji="🔍"
          title={pool.length === 0 ? "No creative here yet" : "Nothing matches these filters"}
          description={pool.length === 0 ? "Analyse a video or static to see it here." : "Try widening the filters, or clear them to see everything in this view."}
          action={
            pool.length === 0 ? (
              canUpload && !archived ? (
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
          {page.map(({ row, others }) => (
            <GridCard key={row.asset.id} row={row} others={others} workspace={showWorkspace ? workspaceOf(row.asset) : null} selected={selected.has(row.asset.id)} onToggle={canEdit || canExport ? () => toggle(row.asset.id) : undefined} canRename={canEdit} />
          ))}
        </div>
      ) : (
        <LibraryTable
          groups={page}
          workspaceOf={workspaceOf}
          visible={columns}
          selected={selected}
          onToggle={toggle}
          onToggleAll={toggleAll}
          sort={tableSort}
          onSort={(key) => setTableSort((cur) => (cur?.key === key ? (cur.dir === "asc" ? { key, dir: "desc" } : null) : { key, dir: key === "date" || key === "score" ? "desc" : "asc" }))}
          menu={(asset, title) => <CardMenu asset={asset} title={title} canRename={canEdit} />}
        />
      )}

      {grouped.length > shown && (
        <div style={{ display: "flex", justifyContent: "center" }}>
          <Button variant="ghost" onClick={() => setShown((n) => n + PAGE)}>
            Show more ({grouped.length - shown} more)
          </Button>
        </div>
      )}
    </section>
  );
}
