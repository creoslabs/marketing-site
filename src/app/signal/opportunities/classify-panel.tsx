"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ActionButton, Callout, Panel, PanelHead } from "@/components/signal/signal-ui";
import o from "./opportunities.module.css";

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
  const noLabel = results.filter((r) => r.status === "nothing_found").length;

  return (
    <Panel>
      <PanelHead
        overline="Classify earlier creative"
        title={`${items.length} creative${items.length === 1 ? " isn’t" : "s aren’t"} classified yet`}
        sub={`${items.length === 1 ? "It was" : "They were"} analysed before Signal described creative this way. Signal can classify ${items.length === 1 ? "it" : "them"} from the frames it already kept; where none were kept, the creative has to be analysed again. Each uses one AI request, not counted against your monthly analyses, up to ${limit} a day per organisation. Labels are Signal’s inference; you can change any on the creative’s report, under Creative labels. The analyses themselves are not changed.`}
      />
      {canEdit && (
        <div className={o.actions}>
          <ActionButton disabled={running} onClick={() => run(batch)}>
            {running ? `Classifying… ${done} of ${batch.length}` : done > 0 ? "Classify the rest" : `Classify ${batch.length} creative${batch.length === 1 ? "" : "s"}`}
          </ActionButton>
          {running && (
            <ActionButton variant="secondary" onClick={() => (stop.current = true)}>
              Stop
            </ActionButton>
          )}
          <ActionButton variant="link" href="/signal?classified=incomplete">
            View the creatives missing an angle or format
          </ActionButton>
        </div>
      )}
      {(running || done > 0) && (
        <div className={o.progress} role="progressbar" aria-valuemin={0} aria-valuemax={batch.length} aria-valuenow={done} aria-label="Classification progress">
          <span style={{ width: `${batch.length ? (done / batch.length) * 100 : 0}%` }} />
        </div>
      )}
      {done > 0 && !running && (
        <p className={o.sample} style={{ marginTop: 12, marginBottom: 0 }}>
          {classified} classified{noLabel ? `, ${noLabel} where the frames supported no label` : ""}
          {stuck.length ? `, ${stuck.length} need re-analysis` : ""}
          {failed.length ? `, ${failed.length} failed` : ""}.
        </p>
      )}
      {blocked && (
        <div className={o.results}>
          <Callout tone="amber">{blocked.reason}</Callout>
        </div>
      )}
      {failed.length > 0 && !running && (
        <div className={o.results}>
          {failed.map((r) => (
            <span key={r.id}>
              {r.title}: {r.reason}
            </span>
          ))}
          <div>
            <ActionButton variant="secondary" onClick={() => run(failed.map((r) => ({ id: r.id, title: r.title })))}>
              Retry the {failed.length} that failed
            </ActionButton>
          </div>
        </div>
      )}
      {stuck.length > 0 && (
        <details className={o.results}>
          <summary>{stuck.length} need to be analysed again</summary>
          <ul>
            {stuck.map((r) => (
              <li key={r.id}>
                <Link href={`/signal/report/${r.id}`}>{r.title}</Link>: {r.reason}
              </li>
            ))}
          </ul>
        </details>
      )}
    </Panel>
  );
}
