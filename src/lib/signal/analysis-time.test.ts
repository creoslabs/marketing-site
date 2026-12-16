import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ANALYSIS_MAX_SECONDS, analysisDeadline, roomForAnotherAttempt, SAVE_RESERVE_MS } from "./request-guards";

// A long video's analysis must finish, or end as incomplete, inside the request that runs it (2026-12-16: a 78-second video passed
// the earlier 300-second limit and was cut off with nothing saved).

describe("the time limit is the same everywhere an analysis runs", () => {
  const root = path.resolve(__dirname, "../../..");
  for (const route of ["src/app/api/signal/analyze/route.ts", "src/app/api/signal/assets/[id]/retry/route.ts", "src/app/api/cron/analysis-retry/route.ts", "src/app/api/cron/analysis-recover/route.ts"]) {
    it(route, () => {
      const m = readFileSync(path.join(root, route), "utf8").match(/export const maxDuration = (\d+);/);
      expect(Number(m?.[1])).toBe(ANALYSIS_MAX_SECONDS);
    });
  }
  it("and the browser waits longer than the server may take", () => {
    const waits = [...readFileSync(path.join(root, "src/app/signal/analyze/analyze-dropzone.tsx"), "utf8").matchAll(/(\d{3})_000\s*\)/g)].map((m) => Number(m[1]));
    expect(waits.length).toBeGreaterThan(0);
    for (const w of waits) expect(w).toBeGreaterThan(ANALYSIS_MAX_SECONDS);
  });
});

describe("a second model attempt runs only when it fits before the deadline", () => {
  it("fits when the last attempt's time and a half, plus what follows, is left", () => {
    const now = 1_000_000;
    expect(roomForAnotherAttempt({ deadline: now + 300_000, now, lastAttemptMs: 100_000, reserveMs: 150_000 })).toBe(true);
    expect(roomForAnotherAttempt({ deadline: now + 299_999, now, lastAttemptMs: 100_000, reserveMs: 150_000 })).toBe(false);
    expect(roomForAnotherAttempt({ deadline: undefined, now, lastAttemptMs: 100_000, reserveMs: 150_000 })).toBe(true);
  });
  it("leaves time to save the result after the model calls", () => {
    expect(analysisDeadline(0)).toBe(ANALYSIS_MAX_SECONDS * 1000 - SAVE_RESERVE_MS);
  });
});

// The evidence reading with a model whose answer never describes the frames (so a second attempt would normally follow). Each call
// takes 100 seconds on the clock. No network: the client is replaced.
const create = vi.fn();
vi.mock("@/lib/posthog-server", () => ({ createAnthropicClient: () => ({ messages: { create } }), aiParams: () => ({}) }));
vi.mock("@/lib/server-keys", async (orig) => ({ ...(await orig<object>()), requireServerKey: () => "test-key" }));

describe("the evidence reading skips a second attempt that would not fit", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-16T00:00:00Z"));
    create.mockReset();
    create.mockImplementation(async () => {
      vi.setSystemTime(Date.now() + 100_000);
      return { content: [{ type: "tool_use", id: "t", name: "submit_evidence", input: { frames: [], understanding: null } }], stop_reason: "tool_use", usage: { input_tokens: 1, output_tokens: 1 } };
    });
  });
  afterEach(() => vi.useRealTimers());
  const args = (deadline?: number) => ({ format: "static" as const, images: [{ t: 0, buffer: Buffer.from("x"), label: "The image [F@0]:" }], facts: "A still.", speech: { status: "not_measured" as const, reason: "still" }, durationSeconds: null, deadline });

  it("makes one attempt when a second would pass the deadline, and reports the reading as unusable", async () => {
    const { extractEvidence } = await import("./v3/evidence-prompt");
    const out = await extractEvidence(args(Date.now() + 200_000));
    expect(create).toHaveBeenCalledTimes(1);
    expect(out.problem).toBeTruthy();
  });
  it("makes the second attempt when there is time", async () => {
    const { extractEvidence } = await import("./v3/evidence-prompt");
    await extractEvidence(args(Date.now() + 10_000_000));
    expect(create).toHaveBeenCalledTimes(2);
  });
});
