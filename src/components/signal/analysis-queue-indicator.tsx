"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { analysisQueue, useAnalysisQueue } from "@/app/signal/analyze/queue-store";
import q from "./analysis-queue-indicator.module.css";

// How long a finished queue's summary stays in the header.
const SUMMARY_MS = 12_000;

// The header's note of analyses running in this tab ("Analysing 2 of 5"; at the foot of the screen on a phone), on every page, so a queue
// that keeps going after the person
// leaves New analysis is never invisible. When it finishes it says how it went for a few seconds and links to the result: the report
// for a single creative, the library for several. Nothing is shown when nothing is running.
export function AnalysisQueueIndicator() {
  // In the top bar on a wide screen; on a phone a second copy floats at the foot of the screen. That copy is drawn at the theme root:
  // inside the top bar (which blurs what is behind it) a fixed position would be measured from the bar, not the screen.
  const [root, setRoot] = useState<Element | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the theme root exists only in the browser, after hydration
    setRoot(document.querySelector(".ws.ws-signal") ?? document.body);
  }, []);
  const note = useNote();
  if (!note) return null;
  return (
    <>
      <span className={q.inline}>{note}</span>
      {root && createPortal(<div className={q.floating}>{note}</div>, root)}
    </>
  );
}

function useNote(): ReactNode {
  const s = useAnalysisQueue();
  const running = s.active > 0;
  useEffect(() => {
    if (running || !s.finishedAt) return;
    const t = setTimeout(() => analysisQueue.dismiss(), SUMMARY_MS);
    return () => clearTimeout(t);
  }, [running, s.finishedAt]);
  if (!running && !s.finishedAt) return null;

  if (running) {
    const n = Math.min(s.done + s.failed + 1, s.total);
    return (
      <span className={q.pill} role="status" aria-live="polite" aria-label={`Analysing ${n} of ${s.total}`}>
        <svg className={`ws-spin ${q.spin}`} width={13} height={13} viewBox="0 0 24 24" fill="none" aria-hidden>
          <circle cx="12" cy="12" r="9" stroke="var(--ws-hairline-strong)" strokeWidth="3" />
          <path d="M21 12a9 9 0 0 0-9-9" stroke="var(--ws-accent)" strokeWidth="3" strokeLinecap="round" />
        </svg>
        <span>
          <span className={q.long}>Analysing </span>
          {n} of {s.total}
        </span>
      </span>
    );
  }
  const single = s.total === 1 && s.done === 1 && s.lastAssetId;
  const text = s.failed > 0 ? `${s.done} analysed, ${s.failed} failed` : `${s.done} analysed`;
  return (
    <Link href={single ? `/signal/report/${s.lastAssetId}` : "/signal"} className={`${q.pill} ${s.failed > 0 ? q.warn : q.good}`} role="status" aria-live="polite" onClick={() => analysisQueue.dismiss()}>
      <span className={q.dot} aria-hidden />
      <span>
        {text}
        <span className={q.long}> · {single ? "Open report" : "View library"}</span>
      </span>
    </Link>
  );
}
