"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { FORMAT_LABEL, type Asset } from "./data";
import { platformFacts, platformGroup } from "./platform-info";
import { PlatformTile } from "./dashboard/platform-tile";
import { assetTitle } from "./presentation";
import { Thumb, useDismiss } from "./library-grid";
import { useDeleteAsset } from "./delete-asset-button";
import { Icon } from "@/components/app/icons";
import { appStyles as s } from "@/components/app/ui";
import { Cell, Panel, Pill, Table, TableHead, TableRow, type PillTone } from "@/components/signal/signal-ui";
import { aspectOf, bandOf, ratioLabel } from "./dashboard/overview-helpers";
import { AccentTitle } from "@/components/signal/accent-title";
import { BAND_COLOUR } from "./band-colour";
import l from "./library-view.module.css";

// The Creative library as drawn in the Signal Design File: a search box, a row of platform chips, a view switch and a three-column grid
// of cards. Each card opens the creative's report.

export type LibraryRowLite = { asset: Asset };

// Who may delete which creative (decided on the server from the person's role, checked again by the delete route): an admin any, a member
// the ones they uploaded. Null: no one here can delete (a viewer, or no database).
export type Deleter = { viewerId: string; any: boolean } | null;
const mayDelete = (d: Deleter, a: Asset) => !!d && (d.any || (!!a.uploadedBy && a.uploadedBy === d.viewerId));

// The actions on one creative, behind a small "more" button: today only Delete, which asks first. A sibling of the card's link, never
// inside it, so the card still opens the report.
function AssetActions({ asset, title }: { asset: Asset; title: string }) {
  const [open, setOpen] = useState(false);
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
        </div>
      )}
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

function Card({ asset, canDelete }: { asset: Asset; canDelete: boolean }) {
  const title = assetTitle(asset);
  const score = Math.round(asset.score);
  const band = bandOf(score);
  return (
    <div className={l.cardWrap}>
    <Link href={`/signal/report/${asset.id}`} className={l.card} aria-label={`${title}, readiness ${score}, ${band.label}. Open report`}>
      <div className={`${l.cardHead} ${canDelete ? l.cardHeadActions : ""}`}>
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
        <span className={l.score}>{score}</span>
      </div>
      <div className={l.barWrap}>
        <div className={l.bar} aria-hidden="true">
          <i style={{ width: `${Math.max(0, Math.min(100, score))}%`, background: SCORE_COLOUR[band.tone] }} />
        </div>
      </div>
      <div className={l.foot}>
        <span>{asset.postedAt}</span>
        <span title={band.label}>{band.short}</span>
      </div>
    </Link>
    {canDelete && <AssetActions asset={asset} title={title} />}
    </div>
  );
}

// The same creatives as one row each: a small preview, the name, where it runs, its score and readiness, and when it was analysed.
// No client column: the library is one client workspace, so every row is that client's.
function ListRows({ assets, deleter }: { assets: Asset[]; deleter: Deleter }) {
  // A last, narrow column for the actions when anyone here can delete.
  const columns = `minmax(0, 2.4fr) minmax(0, 1.1fr) minmax(0, 1fr) 64px minmax(0, 1.1fr) minmax(0, 0.9fr)${deleter ? " 36px" : ""}`;
  return (
    <Panel flush className={l.listPanel}>
      <Table columns={columns} rowHeight={64} label="Creatives">
        <TableHead>
          <Cell header>Creative</Cell>
          <Cell header>Platform</Cell>
          <Cell header>Placement</Cell>
          <Cell header>Score</Cell>
          <Cell header>Readiness</Cell>
          <Cell header>Analyzed</Cell>
          {deleter && (
            <Cell header>
              <span className={l.srOnly}>Actions</span>
            </Cell>
          )}
        </TableHead>
        {assets.map((a) => {
          const score = Math.round(a.score);
          const band = bandOf(score);
          return (
            // With actions the row is not one link (a button cannot sit inside a link): the name is the link, stretched over the row.
            <TableRow key={a.id} href={deleter ? undefined : `/signal/report/${a.id}`}>
              <Cell main>
                <span className={l.rowThumb}>
                  <Shaped asset={a} maxW="100%" maxH={44} />
                </span>
                <span className={l.rowText}>
                  {deleter ? (
                    <Link href={`/signal/report/${a.id}`} className={`${l.rowName} ${l.rowLink}`} title={a.filename}>
                      {assetTitle(a)}
                    </Link>
                  ) : (
                    <span className={l.rowName} title={a.filename}>
                      {assetTitle(a)}
                    </span>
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
                <span className={l.rowScore}>
                  {score}
                </span>
              </Cell>
              <Cell>
                <Pill tone={BAND_PILL[band.tone]}>{band.short}</Pill>
              </Cell>
              <Cell>{a.postedAt}</Cell>
              {deleter && <Cell>{mayDelete(deleter, a) && <AssetActions asset={a} title={assetTitle(a)} />}</Cell>}
            </TableRow>
          );
        })}
      </Table>
    </Panel>
  );
}

export function LibraryView({ rows, clientNames, deleter = null }: { rows: LibraryRowLite[]; clientNames: Record<string, string>; deleter?: Deleter }) {
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<string>("all");
  const [shown, setShown] = useState(PAGE);
  const [view, setView] = useState<"grid" | "list">("grid");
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

  const live = rows.map((r) => r.asset).filter((a) => !a.archivedAt);
  // A creative assessed for several platforms is listed under each of them.
  const onPlatform = (a: (typeof live)[number], g: string) => a.platforms.some((p) => platformGroup(p) === g);
  const groups = GROUP_ORDER.filter((g) => live.some((a) => onPlatform(a, g)));

  const q = query.trim().toLowerCase();
  const visible = live
    .filter((a) => group === "all" || onPlatform(a, group))
    .filter((a) => !q || `${a.filename} ${assetTitle(a)} ${a.clientId ? (clientNames[a.clientId] ?? "") : ""}`.toLowerCase().includes(q))
    .sort((x, y) => new Date(y.createdAtIso).getTime() - new Date(x.createdAtIso).getTime());

  return (
    <>
      <div className={l.toolbar}>
        <label className={l.search}>
          <Image src="/brand/signal/icons/search.svg" alt="" width={13.5} height={15} unoptimized />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name or client..." aria-label="Search by name or client" />
        </label>
        <div className={l.chips} role="group" aria-label="Platform">
          {["all", ...groups].map((g) => (
            <button key={g} type="button" aria-pressed={group === g} className={`${l.chip} ${group === g ? l.chipOn : ""}`} onClick={() => { setGroup(g); setShown(PAGE); }}>
              {g === "all" ? "All" : g}
            </button>
          ))}
        </div>
        <div className={l.views} role="group" aria-label="View">
          <button type="button" className={`${l.view} ${view === "grid" ? l.viewOn : ""}`} aria-pressed={view === "grid"} aria-label="Grid view" onClick={() => chooseView("grid")}>
            <Image src="/brand/signal/icons/grid.svg" alt="" width={14} height={14} unoptimized />
          </button>
          <button type="button" className={`${l.view} ${view === "list" ? l.viewOn : ""}`} aria-pressed={view === "list"} aria-label="List view" onClick={() => chooseView("list")}>
            <Image src="/brand/signal/icons/list.svg" alt="" width={14} height={14} unoptimized />
          </button>
          <button type="button" className={l.view} aria-disabled="true" aria-label="Folders (not available yet)" title="Folders are not available yet">
            <Image src="/brand/signal/icons/folder.svg" alt="" width={14} height={14} unoptimized />
          </button>
        </div>
      </div>

      {visible.length === 0 ? (
        <p className={l.empty}>No creatives match.</p>
      ) : view === "list" ? (
        <ListRows assets={visible.slice(0, shown)} deleter={deleter} />
      ) : (
        <div className={l.grid}>
          {visible.slice(0, shown).map((a) => (
            <Card key={a.id} asset={a} canDelete={mayDelete(deleter, a)} />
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
        <p className={l.sub}>Review, compare, and organize every analyzed creative.</p>
      </div>
      {canUpload && (
        <Link href={analyseHref} className={l.cta}>
          <Image src="/brand/signal/icons/plus.svg" alt="" width={15} height={15} unoptimized />
          Analyze creative
        </Link>
      )}
    </div>
  );
}

