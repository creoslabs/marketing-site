"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { FORMAT_LABEL, type Asset } from "./data";
import { platformFacts, platformGroup } from "./platform-info";
import { PlatformTile } from "./dashboard/platform-tile";
import { assetTitle } from "./presentation";
import { Thumb, useDismiss } from "./library-grid";
import { useDeleteAsset } from "./delete-asset-button";
import { useConfirm } from "@/components/ws-confirm";
import { useToast } from "@/components/ws-toast";
import { Icon } from "@/components/app/icons";
import { appStyles as s } from "@/components/app/ui";
import { ActionButton, Cell, Panel, Pill, Table, TableHead, TableRow, type PillTone } from "@/components/signal/signal-ui";
import { aspectOf, bandOf, ratioLabel } from "./dashboard/overview-helpers";
import { AccentTitle } from "@/components/signal/accent-title";
import { BAND_COLOUR } from "./band-colour";
import { RenameDialog } from "./rename-asset";
import { FiltersButton, SortSelect, type FilterOptions } from "./library-filters";
import { activeFilters, applyLibraryFilter, filterToQuery, isScored, placementOptions, type LibraryFilter } from "@/lib/signal/library-filter";
import { objectiveLabel } from "./methodology";
import { PLATFORM_LABEL } from "./data";
import l from "./library-view.module.css";

// The Creative library as drawn in the Signal Design File: a search box, a row of platform chips, a view switch and a three-column grid
// of cards. Each card opens the creative's report.

export type LibraryRowLite = { asset: Asset };

// Who may delete which creative (decided on the server from the person's role, checked again by the delete route): an admin any, a member
// the ones they uploaded. Null: no one here can delete (a viewer, or no database).
export type Deleter = { viewerId: string; any: boolean } | null;
const mayDelete = (d: Deleter, a: Asset) => !!d && (d.any || (!!a.uploadedBy && a.uploadedBy === d.viewerId));

// The actions on one creative, behind a small "more" button: open the report, compare it with another, rename it (members), delete it
// (who may delete decides). A sibling of the card's link, never inside it, so the card still opens the report.
// An analysis that could not be scored says what gets it a score: the creative uploaded again (a video's file is not kept after analysis).
// The action is the one Signal can actually take (completeness.ts recoveryAction), the same one the report offers.
const REUPLOAD = "Reupload to score";
const REUPLOAD_WHY = "Not enough could be assessed for a readiness score. Upload the creative again to score it.";
const RETRY = "Retry to score";
const RETRY_WHY = "Signal could not read enough of this creative to score it. Open the report to retry; it won’t count towards your analyses unless it can be scored.";
const unscoredLabel = (a: Pick<Asset, "recovery">) => (a.recovery === "retry" ? RETRY : REUPLOAD);
const unscoredWhy = (a: Pick<Asset, "recovery">) => (a.recovery === "retry" ? RETRY_WHY : REUPLOAD_WHY);

function AssetActions({ asset, title, canDelete, canRename, onCompare }: { asset: Asset; title: string; canDelete: boolean; canRename: boolean; onCompare: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { remove, pending } = useDeleteAsset(asset.id, title);
  useDismiss(ref, open, () => setOpen(false));
  return (
    <div ref={ref} className={l.actions}>
      <button type="button" className={l.actionsBtn} aria-label={`Actions for ${title}`} aria-haspopup="menu" aria-expanded={open} disabled={pending} onClick={() => setOpen((v) => !v)}>
        <Icon name="more" size={18} />
      </button>
      {open && (
        <div className={`${s.menu} ${l.actionsMenu}`} role="menu">
          <Link role="menuitem" className={s.menuItem} href={`/signal/report/${asset.id}`}>
            Open report
          </Link>
          <button type="button" role="menuitem" className={s.menuItem} onClick={() => { setOpen(false); onCompare(asset.id); }}>
            Compare with…
          </button>
          {canRename && (
            <button type="button" role="menuitem" className={s.menuItem} onClick={() => { setOpen(false); setRenaming(true); }}>
              Rename
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              role="menuitem"
              className={s.menuItem}
              style={{ color: "var(--ws-error)" }}
              onClick={async () => {
                setOpen(false);
                await remove();
              }}
            >
              Delete
            </button>
          )}
        </div>
      )}
      {renaming && <RenameDialog assetId={asset.id} current={asset.displayName ?? null} filename={asset.filename} onClose={() => setRenaming(false)} />}
    </div>
  );
}

const GROUP_ORDER = ["Meta", "TikTok", "YouTube", "Snapchat", "Pinterest"];
const PAGE = 60;
const VIEW_KEY = "signal:library-view";
const BAND_PILL: Record<string, PillTone> = { toneReady: "good", toneMinor: "accent", toneRevise: "amber", toneBad: "bad" };

// The score takes the readiness band's colour: green when ready, yellow for minor fixes, amber to revise, red below that.
const SCORE_COLOUR = BAND_COLOUR;

// "Meta · Reels · 9:16": platform, placement, ratio. The platform's logo tile leads it on a card and a row.
function metaLine(a: Asset) {
  const f = platformFacts(a);
  return [f.group, f.placement, ratioLabel(a)].filter(Boolean).join(" · ");
}

// The creative's preview in a box of its own shape (aspectOf: its measured width over height, the ratio its label names), so a 9:16 video
// is a tall box and a 1:1 still a square, whatever size the stored preview image is. The box is as large as fits `maxW` by `maxH`.
function Shaped({ asset, maxW, maxH }: { asset: Asset; maxW: string; maxH: number }) {
  const r = aspectOf(asset);
  return (
    <span className={l.shaped} style={{ aspectRatio: `${r}`, width: `min(${maxW}, ${Math.round(maxH * r * 100) / 100}px)` }}>
      <Thumb asset={asset} fit="cover" frame={{ width: "100%", height: "100%" }} />
    </span>
  );
}

function WhereIt({ asset, size = 14 }: { asset: Asset; size?: number }) {
  const f = platformFacts(asset);
  return f.platform ? <PlatformTile platform={f.platform} size={size} /> : null;
}

// selection: while choosing several creatives (Select), the card is a checkbox for its creative instead of a link to its report.
type Selection = { on: boolean; selected: boolean; toggle: () => void };

function Card({ asset, canDelete, canRename, picking, onCompare, selection }: { asset: Asset; canDelete: boolean; canRename: boolean; picking: string | null; onCompare: (id: string) => void; selection?: Selection }) {
  const title = assetTitle(asset);
  // An analysis that could not be scored shows its state, never a number (lib/signal/completeness.ts).
  const scored = isScored(asset);
  const score = Math.round(asset.score ?? 0);
  const band = bandOf(score);
  const inner = (
    <>
      <div className={`${l.cardHead} ${l.cardHeadActions}`}>
        <span className={l.ratio}>{ratioLabel(asset)}</span>
        <span>{asset.format === "carousel" ? `Carousel${asset.slideCount ? ` · ${asset.slideCount} slides` : ""}` : asset.format === "video" ? "Video" : "Static image"}</span>
      </div>
      {/* The full width of the card at the creative's own shape (as Outlier's post cards), so the card is as tall as its creative. */}
      <div className={l.preview} style={{ aspectRatio: `${aspectOf(asset)}` }}>
        <Thumb asset={asset} fit="cover" frame={{ width: "100%", height: "100%", background: "transparent" }} />
      </div>
      <div className={l.titleRow}>
        <div className={l.titleText}>
          <div className={l.name} title={asset.filename}>
            {title}
          </div>
          <div className={l.meta}>
            <WhereIt asset={asset} />
            <span title={platformFacts(asset).names.length > 1 ? platformFacts(asset).names.join(", ") : undefined}>{metaLine(asset)}</span>
          </div>
        </div>
        {scored ? <span className={l.score}>{score}</span> : <span className={l.scoreNone}>No score</span>}
      </div>
      <div className={l.barWrap}>
        <div className={l.bar} aria-hidden="true">
          {scored && <i style={{ width: `${Math.max(0, Math.min(100, score))}%`, background: SCORE_COLOUR[band.tone] }} />}
        </div>
      </div>
      <div className={l.foot}>
        <span>{asset.postedAt}</span>
        <span title={scored ? band.label : unscoredWhy(asset)}>{scored ? band.short : unscoredLabel(asset)}</span>
      </div>
    </>
  );
  if (selection?.on) {
    return (
      <div className={l.cardWrap}>
        <label className={`${l.card} ${l.cardSelectable} ${selection.selected ? l.cardPicked : ""}`}>
          <input type="checkbox" className={l.cardCheck} checked={selection.selected} onChange={selection.toggle} aria-label={`Select ${title}`} />
          {inner}
        </label>
      </div>
    );
  }
  return (
    <div className={l.cardWrap}>
    <Link
      href={picking && picking !== asset.id ? `/signal/compare?ids=${picking},${asset.id}` : `/signal/report/${asset.id}`}
      className={`${l.card} ${picking === asset.id ? l.cardPicked : ""}`}
      aria-label={picking && picking !== asset.id ? `Compare with ${title}` : `${title}, ${scored ? `readiness ${score}, ${band.label}` : `analysis incomplete, ${unscoredLabel(asset).toLowerCase()}`}. Open report`}
    >
      {inner}
    </Link>
    <AssetActions asset={asset} title={title} canDelete={canDelete} canRename={canRename} onCompare={onCompare} />
    </div>
  );
}

// The same creatives as one row each: a small preview, the name, where it runs, its score and readiness, and when it was analysed.
// No client column: the library is one client workspace, so every row is that client's.
function ListRows({ assets, deleter, canRename, picking, onCompare, selection }: { assets: Asset[]; deleter: Deleter; canRename: boolean; picking: string | null; onCompare: (id: string) => void; selection?: { on: boolean; has: (id: string) => boolean; toggle: (id: string) => void } }) {
  // A last, narrow column for each creative's actions. Readiness is never narrower than its widest pill ("Major revision", 101px): each
  // row is its own grid, so the column cannot size itself to its content.
  const columns = "minmax(0, 2.4fr) minmax(0, 1.1fr) minmax(0, 1fr) 64px minmax(104px, 1.1fr) minmax(0, 0.9fr) 36px";
  return (
    <Panel flush className={l.listPanel}>
      <Table columns={columns} rowHeight={64} label="Creatives">
        <TableHead>
          <Cell header>Creative</Cell>
          <Cell header>Platform</Cell>
          <Cell header>Placement</Cell>
          <Cell header>Score</Cell>
          <Cell header>Readiness</Cell>
          <Cell header>Analysed</Cell>
          <Cell header>
            <span className={l.srOnly}>Actions</span>
          </Cell>
        </TableHead>
        {assets.map((a) => {
          const scored = isScored(a);
          const score = Math.round(a.score ?? 0);
          const band = bandOf(score);
          return (
            // With actions the row is not one link (a button cannot sit inside a link): the name is the link, stretched over the row.
            <TableRow key={a.id}>
              <Cell main>
                <span className={l.rowThumb}>
                  <Shaped asset={a} maxW="100%" maxH={44} />
                </span>
                <span className={l.rowText}>
                  {selection?.on ? (
                    // While selecting, the whole row toggles the creative's checkbox (far right, where its menu sits): the name is its label,
                    // stretched over the row as the link is.
                    <label htmlFor={`select-${a.id}`} className={`${l.rowName} ${l.rowLink} ${l.rowSelect}`} title={a.filename}>
                      {assetTitle(a)}
                    </label>
                  ) : (
                    <Link href={picking && picking !== a.id ? `/signal/compare?ids=${picking},${a.id}` : `/signal/report/${a.id}`} className={`${l.rowName} ${l.rowLink}`} title={a.filename}>
                      {assetTitle(a)}
                    </Link>
                  )}
                  <span className={l.rowMeta}>{FORMAT_LABEL[a.format]}{a.slideCount ? ` · ${a.slideCount} slides` : ""} · {ratioLabel(a)}</span>
                </span>
              </Cell>
              <Cell>
                <span className={l.where}>
                  <WhereIt asset={a} size={19} />
                  <span>{platformFacts(a).group || "—"}</span>
                </span>
              </Cell>
              <Cell>
                <span title={platformFacts(a).names.length > 1 ? platformFacts(a).names.join(", ") : undefined}>{platformFacts(a).placement ?? "—"}</span>
              </Cell>
              <Cell>
                <span className={l.rowScore}>{scored ? score : "—"}</span>
              </Cell>
              <Cell>{scored ? <Pill tone={BAND_PILL[band.tone]}>{band.short}</Pill> : <span className={l.rowReupload} title={unscoredWhy(a)}>{unscoredLabel(a)}</span>}</Cell>
              <Cell>{a.postedAt}</Cell>
              <Cell>
                {selection?.on ? (
                  <span className={l.actions}>
                    <input id={`select-${a.id}`} type="checkbox" className={l.rowCheck} checked={selection.has(a.id)} onChange={() => selection.toggle(a.id)} aria-label={`Select ${assetTitle(a)}`} />
                  </span>
                ) : (
                  <AssetActions asset={a} title={assetTitle(a)} canDelete={mayDelete(deleter, a)} canRename={canRename} onCompare={onCompare} />
                )}
              </Cell>
            </TableRow>
          );
        })}
      </Table>
    </Panel>
  );
}

// A library page older than this is treated as possibly out of date (see below).
const STALE_MS = 10_000;

export function LibraryView({ rows, clientNames, deleter = null, initial, weaknesses = [], canRename = false, clientParam = null, renderedAt }: { rows: LibraryRowLite[]; clientNames: Record<string, string>; deleter?: Deleter; initial: LibraryFilter; weaknesses?: { label: string; ids: string[] }[]; canRename?: boolean; clientParam?: string | null; renderedAt?: number }) {
  const router = useRouter();
  // The library and a report always show the same status for an analysis. A library restored from history (Back from a report) is the
  // page as it was first loaded, so an analysis retried or finished since would keep its old status until a reload (audit 2026-12-16:
  // "Analysis incomplete" in the library beside a scored report). Such a page is refreshed from the server once on arrival, and again
  // when the window comes back after a while. A fresh page is not refreshed: no extra query on an ordinary visit.
  useEffect(() => {
    if (!renderedAt) return;
    if (Date.now() - renderedAt > STALE_MS) router.refresh();
    let hiddenAt = 0;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > STALE_MS) router.refresh();
    };
    // A page the browser restores whole from its back-forward cache (Back after opening a report) runs no effect again: it is refreshed
    // here, however briefly it was away (live re-check 2026-12-16: Back after 3 seconds kept the old page).
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) router.refresh();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [renderedAt, router]);
  const pathname = usePathname();
  const [filter, setFilter] = useState<LibraryFilter>(initial);
  const [shown, setShown] = useState(PAGE);
  const [view, setView] = useState<"grid" | "list">("grid");
  // "Compare with…": the first creative chosen; the next card opened is compared with it.
  const [picking, setPicking] = useState<string | null>(null);
  // Select: several creatives chosen at once, to delete them together or compare two. Escape or Done leaves it.
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const confirm = useConfirm();
  const toast = useToast();
  function startSelecting(on: boolean) {
    setSelecting(on);
    setSelected(new Set());
    if (on) setPicking(null);
  }
  function toggleSelected(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  useEffect(() => {
    if (!selecting) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector('[role="dialog"]')) startSelecting(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [selecting]);
  // The last view is remembered in this browser, applied after load so the server-rendered page matches the first paint.
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(VIEW_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- read after hydration so the server and browser agree
      if (saved === "grid" || saved === "list") setView(saved);
    } catch {
      // Remembering the view is a convenience.
    }
  }, []);
  function chooseView(v: "grid" | "list") {
    setView(v);
    try {
      window.localStorage.setItem(VIEW_KEY, v);
    } catch {
      // Not remembered.
    }
  }
  // Every change is written to the URL (replace, so Back leaves the library), keeping the client workspace parameter.
  function update(patch: Partial<LibraryFilter>) {
    const next = { ...filter, ...patch };
    setFilter(next);
    setShown(PAGE);
    router.replace(`${pathname}${filterToQuery(next, { client: clientParam })}`, { scroll: false });
  }

  const live = rows.map((r) => r.asset).filter((a) => !a.archivedAt);
  // A creative assessed for several platforms is listed under each of them.
  const onPlatform = (a: (typeof live)[number], g: string) => a.platforms.some((p) => platformGroup(p) === g);
  const groups = GROUP_ORDER.filter((g) => live.some((a) => onPlatform(a, g)));
  const issueIds = useMemo(() => (filter.issue ? new Set(weaknesses.find((w) => w.label === filter.issue)?.ids ?? []) : null), [filter.issue, weaknesses]);
  const visible = applyLibraryFilter(live, filter, { issueIds, groupOf: (p) => platformGroup(p) ?? "", nameOf: assetTitle, clientName: (a) => (a.clientId ? (clientNames[a.clientId] ?? "") : "") });

  const options: FilterOptions = {
    placements: placementOptions(live.flatMap((a) => a.platforms)),
    formats: [...new Set(live.map((a) => a.format))],
    types: [...new Map(live.map((a) => a.classification?.visualFormat).filter((x): x is NonNullable<typeof x> => !!x).map((x) => [x.value, { value: x.value, label: x.value.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase()) }])).values()],
    weaknesses: weaknesses.map((w) => ({ label: w.label, count: w.ids.filter((id) => live.some((a) => a.id === id)).length })).filter((w) => w.count > 0),
  };
  const chips = activeFilters(filter, { placement: (p) => PLATFORM_LABEL[p], objective: (o) => objectiveLabel(o), type: (t) => options.types.find((x) => x.value === t)?.label ?? t, review: (r) => r.replace(/_/g, " ") });
  const pickedTitle = picking ? assetTitle(live.find((a) => a.id === picking) ?? live[0]) : null;
  // What is chosen among the creatives on screen (a filter change never leaves a hidden creative chosen), and of those, the ones this
  // person may delete (an admin any, a member what they uploaded, as the delete route decides).
  const chosen = selecting ? visible.filter((a) => selected.has(a.id)) : [];
  const deletable = chosen.filter((a) => mayDelete(deleter, a));
  const allChosen = selecting && visible.length > 0 && chosen.length === visible.length;

  async function deleteChosen() {
    const n = deletable.length;
    if (n === 0) return;
    const others = chosen.length - n;
    const ok = await confirm({
      title: n === 1 ? `Delete "${assetTitle(deletable[0])}"?` : `Delete ${n} creatives?`,
      description: `This removes ${n === 1 ? "the analysis, its stored preview and any share links to it" : "their analyses, stored previews and any share links to them"}, everywhere in Signal: the library, Creative opportunities, Insights and Compare. This can't be undone.${others > 0 ? ` ${others} of the selected ${others === 1 ? "was" : "were"} uploaded by someone else and ${others === 1 ? "is" : "are"} not deleted.` : ""}`,
      confirmLabel: n === 1 ? "Delete" : `Delete ${n}`,
      danger: true,
    });
    if (!ok) return;
    setBulkBusy(true);
    // One at a time through the same route as a single delete, which checks each one's permission again.
    let done = 0;
    let firstError: string | null = null;
    for (const a of deletable) {
      const res = await fetch(`/api/signal/assets/${a.id}`, { method: "DELETE" }).catch(() => null);
      if (res?.ok) done++;
      else if (!firstError) firstError = ((await res?.json().catch(() => null)) as { error?: string } | null)?.error ?? "Something went wrong.";
    }
    setBulkBusy(false);
    if (done === n) toast(n === 1 ? `Deleted "${assetTitle(deletable[0])}".` : `Deleted ${n} creatives.`, "success");
    else toast(`Deleted ${done} of ${n}. ${firstError ?? ""}`.trim(), "error");
    startSelecting(false);
    router.refresh();
  }

  return (
    <>
      <div className={l.toolbar}>
        <label className={l.search}>
          <Image src="/brand/signal/icons/search.svg" alt="" width={13.5} height={15} unoptimized />
          <input type="search" value={filter.q} onChange={(e) => update({ q: e.target.value })} placeholder="Search by name or client..." aria-label="Search by name or client" />
        </label>
        <div className={l.chips} role="group" aria-label="Platform">
          {["all", ...groups].map((g) => (
            <button key={g} type="button" aria-pressed={filter.group === g} className={`${l.chip} ${filter.group === g ? l.chipOn : ""}`} onClick={() => update({ group: g })}>
              {g === "all" ? "All" : g}
            </button>
          ))}
        </div>
        <div className={l.toolEnd}>
          <FiltersButton filter={filter} options={options} count={chips.length} onChange={update} />
          <SortSelect value={filter.sort} onChange={(sort) => update({ sort })} />
          <div className={l.views} role="group" aria-label="View">
            <button type="button" className={`${l.view} ${view === "grid" ? l.viewOn : ""}`} aria-pressed={view === "grid"} aria-label="Grid view" onClick={() => chooseView("grid")}>
              <Image src="/brand/signal/icons/grid.svg" alt="" width={14} height={14} unoptimized />
            </button>
            <button type="button" className={`${l.view} ${view === "list" ? l.viewOn : ""}`} aria-pressed={view === "list"} aria-label="List view" onClick={() => chooseView("list")}>
              <Image src="/brand/signal/icons/list.svg" alt="" width={14} height={14} unoptimized />
            </button>
          </div>
          <button type="button" className={`${l.chip} ${l.selectToggle} ${selecting ? l.chipOn : ""}`} aria-pressed={selecting} onClick={() => startSelecting(!selecting)} disabled={live.length === 0}>
            Select
          </button>
        </div>
      </div>

      {(chips.length > 0 || picking) && (
        <div className={l.activeRow} aria-live="polite">
          {picking ? (
            <>
              <span>Choose a second creative to compare with {pickedTitle}.</span>
              <button type="button" className={l.chip} onClick={() => setPicking(null)}>
                Cancel
              </button>
            </>
          ) : (
            <>
              <span className={l.resultCount}>
                {visible.length} of {live.length} creative{live.length === 1 ? "" : "s"}
              </span>
              {chips.map((c) => (
                <button key={c.key} type="button" className={`${l.chip} ${l.chipOn}`} aria-label={`Remove filter ${c.label}`} onClick={() => update({ [c.key]: null } as Partial<LibraryFilter>)}>
                  {c.label} ×
                </button>
              ))}
              <button type="button" className={l.chip} onClick={() => update({ band: null, objective: null, placement: null, format: null, type: null, issue: null, classified: null, review: null, q: "", group: "all" })}>
                Clear all
              </button>
            </>
          )}
        </div>
      )}

      {visible.length === 0 ? (
        <p className={l.empty}>{chips.length > 0 || filter.q ? "No creatives match these filters." : "No creatives match."}</p>
      ) : view === "list" ? (
        <ListRows assets={visible.slice(0, shown)} deleter={deleter} canRename={canRename} picking={picking} onCompare={setPicking} selection={{ on: selecting, has: (id) => selected.has(id), toggle: toggleSelected }} />
      ) : (
        <div className={l.grid}>
          {visible.slice(0, shown).map((a) => (
            <Card key={a.id} asset={a} canDelete={mayDelete(deleter, a)} canRename={canRename} picking={picking} onCompare={setPicking} selection={{ on: selecting, selected: selected.has(a.id), toggle: () => toggleSelected(a.id) }} />
          ))}
        </div>
      )}
      {visible.length > shown && (
        <div className={l.more}>
          <button type="button" className={l.chip} onClick={() => setShown((n) => n + PAGE)}>
            Show more ({visible.length - shown} more)
          </button>
        </div>
      )}
      {selecting && (
        // The actions for what is chosen, kept in view at the foot of the window while the list scrolls.
        <div className={l.selectBar} role="region" aria-label="Selected creatives">
          <span className={l.selectCount} aria-live="polite">
            {chosen.length === 0 ? "Choose creatives to act on them together." : `${chosen.length} selected`}
          </span>
          <button type="button" className={l.chip} onClick={() => setSelected(allChosen ? new Set() : new Set(visible.map((a) => a.id)))}>
            {allChosen ? "Clear selection" : `Select all ${visible.length}`}
          </button>
          <div className={l.selectActions}>
            <ActionButton variant="secondary" disabled={chosen.length !== 2 || bulkBusy} title={chosen.length === 2 ? undefined : "Choose exactly two creatives to compare"} onClick={() => router.push(`/signal/compare?ids=${chosen.map((a) => a.id).join(",")}`)}>
              Compare
            </ActionButton>
            {deleter && (
              <ActionButton variant="danger" disabled={deletable.length === 0 || bulkBusy} title={chosen.length > 0 && deletable.length === 0 ? "You can delete only the creatives you uploaded" : undefined} onClick={deleteChosen}>
                {bulkBusy ? "Deleting…" : deletable.length > 0 ? `Delete ${deletable.length}` : "Delete"}
              </ActionButton>
            )}
            <ActionButton variant="secondary" onClick={() => startSelecting(false)} disabled={bulkBusy}>
              Done
            </ActionButton>
          </div>
        </div>
      )}
    </>
  );
}

export function LibraryHead({ canUpload, analyseHref }: { canUpload: boolean; analyseHref: string }) {
  return (
    <div className={l.head}>
      <div>
        <p className={l.kicker}>CREATIVE WORKSPACE</p>
        <h1 className={l.title}>
          <AccentTitle>Creative library</AccentTitle>
        </h1>
        <p className={l.sub}>Review, compare and organise every analysed creative.</p>
      </div>
      {canUpload && (
        <Link href={analyseHref} className={l.cta}>
          <Image src="/brand/signal/icons/plus.svg" alt="" width={15} height={15} unoptimized />
          Analyse creative
        </Link>
      )}
    </div>
  );
}

