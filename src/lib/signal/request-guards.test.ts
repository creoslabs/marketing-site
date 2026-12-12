import { describe, expect, it } from "vitest";
import { duplicateOf, duplicateMessage, errorClassOf, MAX_ATTEMPTS, MAX_RETRIES, MAX_STARTS_PER_MINUTE, retryDecision, staleBefore, startedTooFast, STALE_MINUTES, STALE_RUN_ERROR, supersededBy } from "./request-guards";

const now = new Date("2026-12-12T10:00:00Z");
const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString();

describe("duplicateOf", () => {
  it("treats a run that is still in progress as the same request", () => {
    const r = duplicateOf([{ id: "a", status: "processing", createdAt: ago(1) }], now);
    expect(r?.id).toBe("a");
    expect(duplicateMessage(r!)).toMatch(/already being analysed/);
  });

  it("treats a finished analysis of the same upload as the same request", () => {
    const r = duplicateOf([{ id: "a", status: "done", createdAt: ago(60) }], now);
    expect(r?.id).toBe("a");
    expect(duplicateMessage(r!)).toMatch(/already been analysed/);
  });

  it("lets a failed run be started again", () => {
    expect(duplicateOf([{ id: "a", status: "failed", createdAt: ago(1) }], now)).toBeNull();
  });

  it("lets a crashed run (processing for longer than the stale window) be started again", () => {
    expect(duplicateOf([{ id: "a", status: "processing", createdAt: ago(STALE_MINUTES + 1) }], now)).toBeNull();
  });

  it("prefers the newest live run", () => {
    const r = duplicateOf([{ id: "old", status: "done", createdAt: ago(90) }, { id: "new", status: "processing", createdAt: ago(2) }], now);
    expect(r?.id).toBe("new");
  });

  it("is null when there is nothing", () => {
    expect(duplicateOf([], now)).toBeNull();
  });
});

describe("startedTooFast", () => {
  it("allows up to the limit and stops at it", () => {
    expect(startedTooFast(MAX_STARTS_PER_MINUTE - 1)).toBe(false);
    expect(startedTooFast(MAX_STARTS_PER_MINUTE)).toBe(true);
  });
});

describe("staleBefore", () => {
  it("is the stale window ago", () => {
    expect(now.getTime() - staleBefore(now).getTime()).toBe(STALE_MINUTES * 60_000);
  });
});

describe("errorClassOf", () => {
  it("sorts failures into the coarse classes that decide a re-run", () => {
    expect(errorClassOf(STALE_RUN_ERROR)).toBe("stale");
    expect(errorClassOf("529 {\"type\":\"overloaded_error\"}")).toBe("provider");
    expect(errorClassOf("Request was rate limited")).toBe("provider");
    expect(errorClassOf("fetch failed")).toBe("provider");
    expect(errorClassOf("Request timed out.")).toBe("timeout");
    expect(errorClassOf("Could not download uploaded file.")).toBe("download");
    expect(errorClassOf("Could not persist any keyframes for this video.")).toBe("persist");
    expect(errorClassOf("The file could not be decoded")).toBe("analysis");
  });
});

describe("retryDecision", () => {
  it("re-runs a transient failure after a wait that grows", () => {
    const first = retryDecision({ attempts: 1, errorClass: "provider", now });
    expect(first).toEqual({ retry: true, at: new Date(now.getTime() + 5 * 60_000) });
    const second = retryDecision({ attempts: 2, errorClass: "timeout", now });
    expect(second).toEqual({ retry: true, at: new Date(now.getTime() + 15 * 60_000) });
    const third = retryDecision({ attempts: 3, errorClass: "download", now });
    expect(third).toEqual({ retry: true, at: new Date(now.getTime() + 60 * 60_000) });
  });
  it("re-runs automatically three times and no more", () => {
    expect(MAX_RETRIES).toBe(3);
    // Attempt 1 is the original run, so attempts 1, 2 and 3 each schedule one more; the fourth failure is the last.
    for (const attempts of [1, 2, 3]) expect(retryDecision({ attempts, errorClass: "provider", now }).retry).toBe(true);
    expect(retryDecision({ attempts: 4, errorClass: "provider", now })).toEqual({ retry: false, reason: "exhausted" });
  });
  it("stops after the last attempt", () => {
    expect(retryDecision({ attempts: MAX_ATTEMPTS, errorClass: "provider", now })).toEqual({ retry: false, reason: "exhausted" });
  });
  it("never re-runs a failure inside the analysis itself", () => {
    expect(retryDecision({ attempts: 1, errorClass: "analysis", now })).toEqual({ retry: false, reason: "permanent" });
  });
  it("does not re-run a run that crashed after running for minutes", () => {
    expect(retryDecision({ attempts: 1, errorClass: "stale", now })).toEqual({ retry: false, reason: "permanent" });
  });
});

describe("supersededBy", () => {
  it("drops a re-run when a newer run of the same upload is live or done", () => {
    const runs = [
      { id: "old", status: "failed", createdAt: ago(30) },
      { id: "new", status: "processing", createdAt: ago(1) },
    ];
    expect(supersededBy("old", runs, now)?.id).toBe("new");
  });
  it("does not count the run itself or other failures", () => {
    const runs = [
      { id: "old", status: "failed", createdAt: ago(30) },
      { id: "other", status: "failed", createdAt: ago(20) },
    ];
    expect(supersededBy("old", runs, now)).toBeNull();
  });
});
