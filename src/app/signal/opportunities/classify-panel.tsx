"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, Card, Mono, appStyles as s } from "@/components/app/ui";

type Item = { id: string; title: string };
type Result = { id: string; title: string; status: string; reason?: string; retryable?: boolean; labels?: number };

// Classify earlier creative from the frames Signal already kept. One creative per request, so the progress is real and a failure only
// affects its own creative; failures can be retried. The original analyses are not changed.
export function ClassifyPanel({ items, limit, canEdit }: { items: Item[]; limit: number; canEdit: boolean }) {
  const router = useRouter();
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<Result[]>([]);
  const stop = useRef(false);
  const batch = items.slice(0, limit);
  const done = results.length;

  async function run(list: Item[]) {
    stop.current = false;
    setRunning(true);
    for (const it of list) {
      if (stop.current) break;
      let r: Result;
      try {
        const res = await fetch("/api/signal/classify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ assetId: it.id }) });
        const j = (await res.json().catch(() => null)) as { status?: string; reason?: string; retryable?: boolean; labels?: number; limit?: number } | null;
        r = { id: it.id, title: it.title, status: j?.status ?? "failed", reason: j?.reason ?? (j?.status === "limit" ? `The daily limit of ${j.limit} was reached.` : undefined), retryable: j?.retryable ?? res.status >= 500, labels: j?.labels };
      } catch {
        r = { id: it.id, title: it.title, status: "failed", reason: "The connection dropped.", retryable: true };
      }
      setResults((cur) => [...cur.filter((x) => x.id !== it.id), r]);
      // A limit or a switched-off service applies to everything that follows: stop rather than fail each one.
      if (r.status === "limit" || r.status === "unavailable") break;
    }
    setRunning(false);
    router.refresh();
  }

  const failed = results.filter((r) => r.status === "failed" && r.retryable);
  const stuck = results.filter((r) => r.status === "needs_reanalysis");
  const blocked = results.find((r) => r.status === "limit" || r.status === "unavailable");
  const classified = results.filter((r) => r.status === "classified" || r.status === "already").length;

  return (
    <Card style={{ padding: 18, gap: 12 }}>
      <Mono className={s.cardLabel}>Classify earlier creative</Mono>
      <span style={{ fontSize: 14, lineHeight: 1.55 }}>
        {items.length} creative{items.length === 1 ? " isn’t" : "s aren’t"} classified yet, because {items.length === 1 ? "it was" : "they were"} analysed before Signal described creative this way. Signal can classify {items.length === 1 ? "it" : "them"} from the frames it already kept. Where no frames were kept, the creative has to be analysed again.
      </span>
      <span style={{ fontSize: 12, color: "var(--ws-ink-60)", lineHeight: 1.55 }}>
        Each creative uses one AI request, a small cost to us that isn’t counted against your monthly analyses. Up to {limit} a day per organisation. Labels are Signal’s inference, shown in italics, and you can correct any of them on the creative’s Review tab. The analyses themselves are not changed.
      </span>
      {canEdit && (
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <Button variant="primary" disabled={running} onClick={() => run(batch)}>
            {running ? `Classifying… ${done} of ${batch.length}` : done > 0 ? "Classify the rest" : `Classify ${batch.length} creative${batch.length === 1 ? "" : "s"}`}
          </Button>
          {running && (
            <Button variant="ghost" onClick={() => (stop.current = true)}>
              Stop
            </Button>
          )}
          <Link href="/signal?classified=no" style={{ fontSize: 13, fontWeight: 600, color: "var(--ws-accent)" }}>
            View the unclassified creative
          </Link>
        </div>
      )}
      {(running || done > 0) && (
        <div role="progressbar" aria-valuemin={0} aria-valuemax={batch.length} aria-valuenow={done} aria-label="Classification progress" style={{ height: 6, borderRadius: 3, background: "var(--ws-surface-header)", overflow: "hidden" }}>
          <div style={{ width: `${batch.length ? (done / batch.length) * 100 : 0}%`, height: "100%", background: "var(--ws-accent)" }} />
        </div>
      )}
      {done > 0 && !running && (
        <span style={{ fontSize: 13, color: "var(--ws-ink-60)" }}>
          {classified} classified{results.filter((r) => r.status === "nothing_found").length ? `, ${results.filter((r) => r.status === "nothing_found").length} where the frames supported no label` : ""}
          {stuck.length ? `, ${stuck.length} need re-analysis` : ""}
          {failed.length ? `, ${failed.length} failed` : ""}.
        </span>
      )}
      {blocked && (
        <div role="alert" style={{ fontSize: 13, color: "var(--ws-amber)", lineHeight: 1.5 }}>
          {blocked.reason}
        </div>
      )}
      {failed.length > 0 && !running && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13 }}>
          {failed.map((r) => (
            <span key={r.id}>
              {r.title}: {r.reason}
            </span>
          ))}
          <div>
            <Button variant="ghost" size="sm" onClick={() => run(failed.map((r) => ({ id: r.id, title: r.title })))}>
              Retry the {failed.length} that failed
            </Button>
          </div>
        </div>
      )}
      {stuck.length > 0 && (
        <details style={{ fontSize: 13, color: "var(--ws-ink-60)" }}>
          <summary style={{ cursor: "pointer" }}>{stuck.length} need to be analysed again</summary>
          <ul style={{ margin: "8px 0 0", paddingLeft: 18, lineHeight: 1.6 }}>
            {stuck.map((r) => (
              <li key={r.id}>
                <Link href={`/signal/report/${r.id}`} style={{ color: "var(--ws-accent)" }}>
                  {r.title}
                </Link>
                : {r.reason}
              </li>
            ))}
          </ul>
        </details>
      )}
    </Card>
  );
}
