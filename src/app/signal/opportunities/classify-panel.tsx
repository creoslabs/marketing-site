"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ActionButton, Callout, Panel, PanelHead } from "@/components/signal/signal-ui";
import o from "./opportunities.module.css";
import { classificationGapText, type ClassificationGap } from "@/lib/signal/library-filter";

type Item = { id: string; title: string; gap: ClassificationGap };
type Result = { id: string; title: string; status: string; reason?: string; retryable?: boolean; labels?: number };

// Classify earlier creative from the frames Signal already kept. One creative per request, so the progress is real and a failure only
// affects its own creative; failures can be retried. The original analyses are not changed.
export function ClassifyPanel({ items: listed, limit, canEdit }: { items: Item[]; limit: number; canEdit: boolean }) {
  // Every creative Signal has not yet looked at can be classified from its frames once; a partly labelled one keeps its labels and only
  // the missing ones are filled. One Signal has already looked at again is set by hand on its report (SIG-010).
  const items = listed.filter((x) => x.gap !== "partial_checked");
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
        overline={listed.every((x) => x.gap === "earlier") ? "Classify earlier creative" : "Creative labels"}
        title={`${listed.length} creative${listed.length === 1 ? " isn’t" : "s aren’t"} fully classified`}
        sub={classificationGapText(listed.map((x) => x.gap), limit)}
      />
      {canEdit && (
        <div className={o.actions}>
          {batch.length > 0 && <ActionButton disabled={running} onClick={() => run(batch)}>
            {running ? `Classifying… ${done} of ${batch.length}` : done > 0 ? "Classify the rest" : `Classify ${batch.length} creative${batch.length === 1 ? "" : "s"}`}
          </ActionButton>}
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
            <ActionButton variant="secondary" onClick={() => run(failed.map((r) => ({ id: r.id, title: r.title, gap: "earlier" as const })))}>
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
