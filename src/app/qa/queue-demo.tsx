"use client";

import { useEffect } from "react";
import { analysisQueue } from "@/app/signal/analyze/queue-store";

// Development fixtures only: puts the shared upload queue in a state so the header's indicator can be seen without uploading anything.
// running: 5 files, 1 finished (and stays running: no file is real). done: 3 analysed. failed: 2 analysed, 1 failed.
export function QueueDemo({ state }: { state: "running" | "done" | "failed" }) {
  useEffect(() => {
    if (state === "running") {
      analysisQueue.begin(5);
      analysisQueue.settle(true, "fx-1");
      return () => {
        analysisQueue.end();
        analysisQueue.dismiss();
      };
    }
    analysisQueue.begin(3);
    analysisQueue.settle(true, "fx-1");
    analysisQueue.settle(true, "fx-2");
    analysisQueue.settle(state === "done", "fx-3");
    analysisQueue.end();
  }, [state]);
  return null;
}
