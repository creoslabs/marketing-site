import { describe, expect, it } from "vitest";
import { duplicateOf, duplicateMessage, MAX_STARTS_PER_MINUTE, staleBefore, startedTooFast, STALE_MINUTES } from "./request-guards";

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
