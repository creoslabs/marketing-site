"use client";

import { useSyncExternalStore } from "react";

// The analyses this browser tab is uploading and running, shared across the app. A queue started on New analysis keeps running when the
// person moves to another page (the loop is not tied to that screen), so its progress lives here, where the header can show it, rather
// than only in the New analysis screen's own state. While anything is in flight, closing or reloading the tab asks first: that is the
// one way the work is lost (a file still uploading, or waiting its turn, never reaches the server).
export type QueueSnapshot = {
  // Queues still running (two if a second batch was started while the first ran).
  active: number;
  // Files in the running queues, and how many of them have finished either way.
  total: number;
  done: number;
  failed: number;
  // When the last queue finished; cleared when its summary is dismissed.
  finishedAt: number | null;
  // The last analysis that finished, so a one-file queue's summary can link to its report.
  lastAssetId: string | null;
};

const EMPTY: QueueSnapshot = { active: 0, total: 0, done: 0, failed: 0, finishedAt: null, lastAssetId: null };
let snapshot: QueueSnapshot = EMPTY;
const listeners = new Set<() => void>();

function emit(next: QueueSnapshot) {
  snapshot = next;
  guardUnload(next.active > 0);
  for (const listener of listeners) listener();
}

export const analysisQueue = {
  // A queue of `files` starts. A queue started while another runs adds to the same count.
  begin(files: number) {
    const fresh = snapshot.active === 0;
    emit({ active: snapshot.active + 1, total: (fresh ? 0 : snapshot.total) + files, done: fresh ? 0 : snapshot.done, failed: fresh ? 0 : snapshot.failed, finishedAt: null, lastAssetId: fresh ? null : snapshot.lastAssetId });
  },
  // One file finished: analysed, or failed.
  settle(ok: boolean, assetId?: string | null) {
    emit({ ...snapshot, done: snapshot.done + (ok ? 1 : 0), failed: snapshot.failed + (ok ? 0 : 1), lastAssetId: ok && assetId ? assetId : snapshot.lastAssetId });
  },
  // A queue ended (all its files settled).
  end() {
    const active = Math.max(0, snapshot.active - 1);
    emit({ ...snapshot, active, finishedAt: active === 0 ? Date.now() : null });
  },
  dismiss() {
    if (snapshot.active === 0) emit(EMPTY);
  },
  get: () => snapshot,
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};

export function useAnalysisQueue(): QueueSnapshot {
  return useSyncExternalStore(analysisQueue.subscribe, analysisQueue.get, () => EMPTY);
}

// The browser's own "Leave site?" prompt while anything is in flight. Its wording is the browser's; a page cannot set it.
let guarded = false;
function onBeforeUnload(e: BeforeUnloadEvent) {
  e.preventDefault();
  e.returnValue = "";
}
function guardUnload(on: boolean) {
  if (typeof window === "undefined" || on === guarded) return;
  if (on) window.addEventListener("beforeunload", onBeforeUnload);
  else window.removeEventListener("beforeunload", onBeforeUnload);
  guarded = on;
}
