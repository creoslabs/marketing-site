"use client";

import { useMemo } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Mark } from "./mark";
import type { ClientRow } from "@/lib/signal/portfolio";
import s from "./overview.module.css";

const PAGE_SIZE = 25;
const DAY = 86400000;

const STATUS = [
  { key: "all", label: "All workspaces" },
  { key: "attention", label: "Needs attention" },
  { key: "review", label: "Awaiting review" },
  { key: "active", label: "Active" },
  { key: "inactive", label: "Inactive" },
  { key: "not_started", label: "Not started" },
] as const;
type StatusKey = (typeof STATUS)[number]["key"];

const ACTIVITY = [
  { key: "any", label: "Any activity" },
  { key: "7", label: "Active in the last 7 days" },
  { key: "30", label: "Active in the last 30 days" },
  { key: "quiet", label: "No activity for 30+ days" },
] as const;
type ActivityKey = (typeof ACTIVITY)[number]["key"];

type SortKey = "name" | "analysed" | "attention" | "tasks" | "review" | "revisions" | "activity";
const SORTABLE: { key: SortKey; label: string; sub: string; numeric: boolean }[] = [
  { key: "analysed", label: "Creatives analysed", sub: "", numeric: true },
  { key: "attention", label: "Needs attention", sub: "Now", numeric: true },
  { key: "tasks", label: "Tasks in progress", sub: "Now", numeric: true },
  { key: "review", label: "Awaiting review", sub: "Now", numeric: true },
  { key: "revisions", label: "Revisions", sub: "", numeric: true },
  { key: "activity", label: "Last activity", sub: "", numeric: false },
];

const valueOf = (c: ClientRow, k: SortKey): number | string =>
  k === "name" ? c.name.toLowerCase() : k === "analysed" ? c.analysed : k === "attention" ? c.needsAttention : k === "tasks" ? c.tasksInProgress : k === "review" ? c.awaitingReview : k === "revisions" ? c.revisions : c.lastActivityAt ? new Date(c.lastActivityAt).getTime() : -1;

const asStatus = (v: string | null): StatusKey => (STATUS.some((x) => x.key === v) ? (v as StatusKey) : "all");
const asActivity = (v: string | null): ActivityKey => (ACTIVITY.some((x) => x.key === v) ? (v as ActivityKey) : "any");
const asSort = (v: string | null): SortKey => (v === "name" || SORTABLE.some((x) => x.key === v) ? (v as SortKey) : "attention");

function lastActivity(iso: string | null, now: number) {
  if (!iso) return "No activity yet";
  const days = Math.floor((now - new Date(iso).getTime()) / DAY);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 14) return `${days} days ago`;
  return new Date(iso).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

// The workspace table. Search, status and activity filters, sorting and paging are all in the address (q, filter, act, sort, dir,
// page), so a refresh, a shared link and back/forward restore exactly the view. Every control changes what is shown; nothing here
// is decorative. Opening a workspace goes through ?client=, which makes it the active workspace everywhere.
export function ClientTable({ rows, nowIso, rangeLabel, canAnalyse }: { rows: ClientRow[]; nowIso: string; rangeLabel: string; canAnalyse: boolean }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const now = new Date(nowIso).getTime();

  const q = params.get("q") ?? "";
  const status = asStatus(params.get("filter"));
  const activity = asActivity(params.get("act"));
  const sort = asSort(params.get("sort"));
  const dir = params.get("dir") === "asc" ? "asc" : params.get("dir") === "desc" ? "desc" : sort === "name" ? "asc" : "desc";
  const requested = Math.max(1, Number.parseInt(params.get("page") ?? "1", 10) || 1);

  // The view lives in the address, but changing it never asks the server for anything: the rows are already here. replaceState keeps
  // the address (and so refresh and shared links) in step without a navigation, which is what keeps typing in search instant.
  function go(next: Record<string, string | null>, resetPage = true) {
    const p = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(next)) {
      if (v === null || v === "") p.delete(k);
      else p.set(k, v);
    }
    if (resetPage) p.delete("page");
    const qs = p.toString();
    window.history.replaceState(null, "", qs ? `${pathname}?${qs}#clients` : `${pathname}#clients`);
  }

  const counts = useMemo(() => {
    const c: Record<StatusKey, number> = { all: rows.length, attention: 0, review: 0, active: 0, inactive: 0, not_started: 0 };
    for (const r of rows) {
      if (r.needsAttention > 0) c.attention++;
      if (r.awaitingReview > 0) c.review++;
      c[r.state]++;
    }
    return c;
  }, [rows]);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = rows.filter((r) => {
      if (needle && !r.name.toLowerCase().includes(needle)) return false;
      if (status === "attention" && r.needsAttention === 0) return false;
      if (status === "review" && r.awaitingReview === 0) return false;
      if ((status === "active" || status === "inactive" || status === "not_started") && r.state !== status) return false;
      if (activity !== "any") {
        const age = r.lastActivityAt ? (now - new Date(r.lastActivityAt).getTime()) / DAY : Infinity;
        if (activity === "7" && !(age <= 7)) return false;
        if (activity === "30" && !(age <= 30)) return false;
        if (activity === "quiet" && !(age > 30)) return false;
      }
      return true;
    });
    const sign = dir === "asc" ? 1 : -1;
    return list.sort((a, b) => {
      const x = valueOf(a, sort);
      const y = valueOf(b, sort);
      const c = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y));
      return c * sign || a.name.localeCompare(b.name);
    });
  }, [rows, q, status, activity, sort, dir, now]);

  const pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const page = Math.min(requested, pages);
  const visible = shown.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const filtering = q !== "" || status !== "all" || activity !== "any";

  const header = (key: SortKey, label: string, sub: string, numeric: boolean) => {
    const on = sort === key;
    return (
      <th key={key} className={numeric ? s.num : undefined} aria-sort={on ? (dir === "asc" ? "ascending" : "descending") : "none"} scope="col">
        <button type="button" onClick={() => go({ sort: key, dir: on ? (dir === "asc" ? "desc" : "asc") : key === "name" ? "asc" : "desc" })} aria-label={`Sort by ${label}${on ? (dir === "asc" ? ", currently ascending" : ", currently descending") : ""}`}>
          <span>
            {label}
            {on ? (dir === "asc" ? " ↑" : " ↓") : ""}
          </span>
          <span className={s.thSub}>{sub || rangeLabel}</span>
        </button>
      </th>
    );
  };

  return (
    <div className={s.panel} id="clients">
      <div className={s.toolbar}>
        <input className={`${s.input} ${s.search}`} type="search" placeholder="Search workspaces" aria-label="Search workspaces" value={q} onChange={(e) => go({ q: e.target.value })} />
        <select className={s.input} aria-label="Filter by status" value={status} onChange={(e) => go({ filter: e.target.value === "all" ? null : e.target.value })}>
          {STATUS.filter((o) => o.key === "all" || counts[o.key] > 0 || o.key === status).map((o) => (
            <option key={o.key} value={o.key}>
              {o.label} ({counts[o.key]})
            </option>
          ))}
        </select>
        <select className={s.input} aria-label="Filter by activity" value={activity} onChange={(e) => go({ act: e.target.value === "any" ? null : e.target.value })}>
          {ACTIVITY.map((o) => (
            <option key={o.key} value={o.key}>
              {o.label}
            </option>
          ))}
        </select>
        {filtering && (
          <button type="button" className={s.link} style={{ background: "none", border: 0, cursor: "pointer", font: "inherit", fontSize: 13, fontWeight: 600 }} onClick={() => go({ q: null, filter: null, act: null })}>
            Clear filters
          </button>
        )}
        <span className={s.sectionNote} role="status" aria-live="polite" style={{ marginLeft: "auto" }}>
          {shown.length} of {rows.length} workspace{rows.length === 1 ? "" : "s"}
        </span>
      </div>

      {shown.length === 0 ? (
        <div className={s.empty}>
          {rows.length === 0 ? (
            <span>No client workspaces yet.</span>
          ) : (
            <>
              <span>No workspace matches these filters.</span>
              <button type="button" className={s.link} style={{ background: "none", border: 0, cursor: "pointer", font: "inherit", fontWeight: 600 }} onClick={() => go({ q: null, filter: null, act: null })}>
                Clear filters
              </button>
            </>
          )}
        </div>
      ) : (
        <div className={s.tableWrap}>
          <table className={s.table}>
            <caption className={s.sr}>Client workspaces</caption>
            <thead>
              <tr>
                <th scope="col" className={s.sticky1} aria-sort={sort === "name" ? (dir === "asc" ? "ascending" : "descending") : "none"}>
                  <button type="button" onClick={() => go({ sort: "name", dir: sort === "name" ? (dir === "asc" ? "desc" : "asc") : "asc" })} aria-label="Sort by client workspace">
                    <span>Client workspace{sort === "name" ? (dir === "asc" ? " ↑" : " ↓") : ""}</span>
                  </button>
                </th>
                {SORTABLE.map((c) => header(c.key, c.label, c.sub, c.numeric))}
                <th scope="col" className={s.num}>
                  <span style={{ display: "block", textAlign: "right" }}>Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map((c) => {
                const open = `/signal?client=${encodeURIComponent(c.id)}`;
                return (
                  <tr key={c.id}>
                    <td className={s.sticky1}>
                      <div className={s.ws}>
                        <Mark name={c.name} logoUrl={c.logoUrl} />
                        <div style={{ display: "flex", flexDirection: "column", gap: 1, minWidth: 0 }}>
                          <Link className={`${s.wsName} ${s.rowLink}`} href={open}>
                            {c.name}
                          </Link>
                          {c.state !== "active" && <span className={s.state}>{c.state === "inactive" ? "Inactive" : "Not started"}</span>}
                        </div>
                      </div>
                    </td>
                    <td className={s.num}>{c.analysed}</td>
                    <td className={s.num}>{c.needsAttention > 0 ? <Link className={`${s.warnNum} ${s.rowLink}`} href={`/signal?client=${encodeURIComponent(c.id)}&readiness=revise`} aria-label={`${c.needsAttention} need attention in ${c.name}. View them`}>{c.needsAttention}</Link> : <span className={s.muted}>0</span>}</td>
                    <td className={s.num}>{c.tasksInProgress > 0 ? c.tasksInProgress : <span className={s.muted}>0</span>}</td>
                    <td className={s.num}>{c.awaitingReview > 0 ? <Link className={s.rowLink} href={`/signal?client=${encodeURIComponent(c.id)}&review=ready_for_review`} aria-label={`${c.awaitingReview} awaiting review in ${c.name}. View them`}>{c.awaitingReview}</Link> : <span className={s.muted}>0</span>}</td>
                    <td className={s.num}>{c.revisions}</td>
                    <td style={{ whiteSpace: "nowrap" }} title={c.lastActivityAt ? new Date(c.lastActivityAt).toLocaleString("en-AU", { timeZone: "UTC", dateStyle: "medium", timeStyle: "short" }) + " UTC" : undefined}>
                      <span className={c.lastActivityAt ? undefined : s.muted}>{lastActivity(c.lastActivityAt, now)}</span>
                    </td>
                    <td>
                      <div className={s.actions}>
                        <Link className={s.link} href={open}>
                          Open<span className={s.sr}> {c.name}</span>
                        </Link>
                        {canAnalyse && (
                          <Link className={s.link} href={`/signal/analyze?client=${encodeURIComponent(c.id)}`}>
                            Analyse<span className={s.sr}> for {c.name}</span>
                          </Link>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {pages > 1 && (
        <div className={s.pager}>
          <span>
            Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, shown.length)} of {shown.length}
          </span>
          <span style={{ display: "inline-flex", gap: 14, alignItems: "center" }}>
            <button type="button" className={s.link} style={{ background: "none", border: 0, cursor: page > 1 ? "pointer" : "default", font: "inherit", fontWeight: 600, opacity: page > 1 ? 1 : 0.4 }} disabled={page <= 1} onClick={() => go({ page: String(page - 1) }, false)}>
              Previous
            </button>
            <span>
              Page {page} of {pages}
            </span>
            <button type="button" className={s.link} style={{ background: "none", border: 0, cursor: page < pages ? "pointer" : "default", font: "inherit", fontWeight: 600, opacity: page < pages ? 1 : 0.4 }} disabled={page >= pages} onClick={() => go({ page: String(page + 1) }, false)}>
              Next
            </button>
          </span>
        </div>
      )}
    </div>
  );
}
