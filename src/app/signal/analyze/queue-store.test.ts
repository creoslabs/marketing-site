import { describe, expect, it } from "vitest";
import { analysisQueue } from "./queue-store";

describe("the shared upload queue the header shows", () => {
  it("counts one queue's files as they finish, and says when it is done", () => {
    analysisQueue.begin(3);
    expect(analysisQueue.get()).toMatchObject({ active: 1, total: 3, done: 0, failed: 0, finishedAt: null });
    analysisQueue.settle(true, "a1");
    analysisQueue.settle(false);
    analysisQueue.settle(true, "a3");
    analysisQueue.end();
    const s = analysisQueue.get();
    expect(s).toMatchObject({ active: 0, total: 3, done: 2, failed: 1, lastAssetId: "a3" });
    expect(s.finishedAt).not.toBeNull();
    analysisQueue.dismiss();
    expect(analysisQueue.get()).toMatchObject({ active: 0, total: 0, finishedAt: null });
  });
  it("adds a second queue started while the first runs to the same count, and finishes only when both have", () => {
    analysisQueue.begin(2);
    analysisQueue.settle(true, "b1");
    analysisQueue.begin(3);
    expect(analysisQueue.get()).toMatchObject({ active: 2, total: 5, done: 1 });
    analysisQueue.end();
    expect(analysisQueue.get().finishedAt).toBeNull();
    // Dismissing does nothing while work is still running.
    analysisQueue.dismiss();
    expect(analysisQueue.get().active).toBe(1);
    analysisQueue.end();
    expect(analysisQueue.get().finishedAt).not.toBeNull();
    analysisQueue.dismiss();
  });
});
