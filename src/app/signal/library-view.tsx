"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { PLATFORM_LABEL, type Asset, type Platform } from "./data";
import { assetTitle } from "./presentation";
import { Thumb } from "./library-grid";
import { Cell, Panel, Pill, Table, TableHead, TableRow, type PillTone } from "@/components/signal/signal-ui";
import { bandOf, ratioLabel } from "./dashboard/overview-helpers";
import l from "./library-view.module.css";

// The Creative library as drawn in the Signal Design File: a search box, a row of platform chips, a view switch and a three-column grid
// of cards. Each card opens the creative's report.

export type LibraryRowLite = { asset: Asset };

const PLATFORM_GROUP: Record<string, string> = { Meta: "Meta", "Meta Stories": "Meta", "Meta Feed": "Meta", TikTok: "TikTok", "YouTube Shorts": "YouTube", "YouTube Demand Gen": "YouTube", "YouTube In-Stream": "YouTube", Snapchat: "Snapchat", Pinterest: "Pinterest" };
const PLACEMENT: Partial<Record<Platform, string>> = { Meta: "Reels", "Meta Stories": "Stories", "Meta Feed": "Feed", "YouTube Shorts": "Shorts", "YouTube Demand Gen": "Demand Gen", "YouTube In-Stream": "In-Stream" };
const GROUP_ORDER = ["Meta", "TikTok", "YouTube", "Snapchat", "Pinterest"];
const PAGE = 60;
const VIEW_KEY = "signal:library-view";
const BAND_PILL: Record<string, PillTone> = { toneReady: "good", toneMinor: "accent", toneRevise: "amber", toneBad: "bad" };

// The score takes the readiness band's colour: green when ready, yellow for minor fixes, amber to revise, red below that.
const SCORE_COLOUR = { toneReady: "#62ce9b", toneMinor: "#f2dd55", toneRevise: "#e9b857", toneBad: "var(--ws-warn)" } as const;

function metaLine(a: Asset) {
  const first = a.platforms[0];
  const group = first ? (PLATFORM_GROUP[first] ?? PLATFORM_LABEL[first]) : "";
  const placement = first ? PLACEMENT[first] : undefined;
  return [group, placement, ratioLabel(a)].filter(Boolean).join(" · ");
}

function Card({ asset }: { asset: Asset }) {
  const title = assetTitle(asset);
  const score = Math.round(asset.score);
  const band = bandOf(score);
  return (
    <Link href={`/signal/report/${asset.id}`} className={l.card} aria-label={`${title}, readiness ${score}, ${band.label}. Open report`}>
      <div className={l.preview}>
        <Thumb asset={asset} fit="cover" frame={{ width: "100%", height: 190 }} />
        <span className={l.ratio}>{ratioLabel(asset)}</span>
      </div>
      <div className={l.titleRow}>
        <div className={l.titleText}>
          <div className={l.name} title={asset.filename}>
            {title}
          </div>
          <div className={l.meta}>{metaLine(asset)}</div>
        </div>
        <span className={l.score} style={{ color: SCORE_COLOUR[band.tone] }}>
          {score}
        </span>
      </div>
      <div className={l.barWrap}>
        <div className={l.bar} aria-hidden="true">
          <i style={{ width: `${Math.max(0, Math.min(100, score))}%` }} />
        </div>
      </div>
      <div className={l.foot}>
        <span>{asset.postedAt}</span>
        <span title={band.label}>{band.short}</span>
      </div>
    </Link>
  );
}

// The same creatives as one row each: a small preview, the name, where it runs, its score and readiness, and when it was analysed.
function ListRows({ assets, clientNames }: { assets: Asset[]; clientNames: Record<string, string> }) {
  const hasClients = assets.some((a) => a.clientId && clientNames[a.clientId]);
  const columns = hasClients ? "minmax(0, 2.4fr) minmax(0, 1fr) minmax(0, 1.2fr) 64px minmax(0, 1.1fr) minmax(0, 0.9fr)" : "minmax(0, 2.6fr) minmax(0, 1.2fr) 64px minmax(0, 1.1fr) minmax(0, 0.9fr)";
  return (
    <Panel flush className={l.listPanel}>
      <Table columns={columns} rowHeight={64} label="Creatives">
        <TableHead>
          <Cell header>Creative</Cell>
          {hasClients && <Cell header>Client</Cell>}
          <Cell header>Platform</Cell>
          <Cell header>Score</Cell>
          <Cell header>Readiness</Cell>
          <Cell header>Analyzed</Cell>
        </TableHead>
        {assets.map((a) => {
          const score = Math.round(a.score);
          const band = bandOf(score);
          return (
            <TableRow key={a.id} href={`/signal/report/${a.id}`}>
              <Cell main>
                <span className={l.rowThumb}>
                  <Thumb asset={a} fit="cover" frame={{ width: "100%", height: "100%" }} />
                </span>
                <span className={l.rowText}>
                  <span className={l.rowName} title={a.filename}>
                    {assetTitle(a)}
                  </span>
                  <span className={l.rowMeta}>{a.format === "video" ? "Video" : "Static"} · {ratioLabel(a)}</span>
                </span>
              </Cell>
              {hasClients && <Cell>{a.clientId ? (clientNames[a.clientId] ?? "") : ""}</Cell>}
              <Cell>{metaLine(a).split(" · ").slice(0, 2).join(" · ")}</Cell>
              <Cell>
                <span className={l.rowScore} style={{ color: SCORE_COLOUR[band.tone] }}>
                  {score}
                </span>
              </Cell>
              <Cell>
                <Pill tone={BAND_PILL[band.tone]}>{band.short}</Pill>
              </Cell>
              <Cell>{a.postedAt}</Cell>
            </TableRow>
          );
        })}
      </Table>
    </Panel>
  );
}

export function LibraryView({ rows, clientNames }: { rows: LibraryRowLite[]; clientNames: Record<string, string> }) {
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
  const groups = GROUP_ORDER.filter((g) => live.some((a) => a.platforms[0] && PLATFORM_GROUP[a.platforms[0]] === g));

  const q = query.trim().toLowerCase();
  const visible = live
    .filter((a) => group === "all" || (a.platforms[0] && PLATFORM_GROUP[a.platforms[0]] === group))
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
        <ListRows assets={visible.slice(0, shown)} clientNames={clientNames} />
      ) : (
        <div className={l.grid}>
          {visible.slice(0, shown).map((a) => (
            <Card key={a.id} asset={a} />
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
        <h1 className={l.title}>Creative library</h1>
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

