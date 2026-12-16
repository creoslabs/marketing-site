import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Platform } from "@/app/signal/data";
import { fixtureEvidence, fixtureJudgements } from "./fixtures";
import { retainedFromStored } from "../recover-run";
import { internalBaseUrl, MAX_AUTO_RECOVERIES, requestAutoRecovery, shouldAutoRecover } from "../auto-recover";
import { recoveryAction } from "../completeness";

// SIG-029: an analysis whose frames could not be read is recovered from what its run kept (frames, transcript, measurements), in a
// request of its own, without the original file, without measuring or transcribing again, and is charged only if it can be scored.

const transcribe = vi.fn();
const extract = vi.fn();
const assess = vi.fn();
const probe = vi.fn();
const frames = vi.fn();

vi.mock("./probe", async (orig) => ({ ...(await orig<object>()), probeVideoFile: (...a: unknown[]) => probe(...a) }));
vi.mock("../shots", async (orig) => ({ ...(await orig<object>()), analyseShots: async () => { throw new Error("must not measure a retained video"); } }));
vi.mock("../criteria", async (orig) => ({ ...(await orig<object>()), detectAudioEvidence: async () => { throw new Error("must not measure a retained video"); } }));
vi.mock("../media", async (orig) => ({ ...(await orig<object>()), extractFrames: (...a: unknown[]) => frames(...a) }));
vi.mock("../pipeline", async (orig) => ({ ...(await orig<object>()), hashFile: async () => { throw new Error("must not hash a retained video"); } }));
vi.mock("./transcribe", async (orig) => ({ ...(await orig<object>()), transcribeSpeech: (...a: unknown[]) => transcribe(...a) }));
vi.mock("./evidence-prompt", async (orig) => ({ ...(await orig<object>()), extractEvidence: (...a: unknown[]) => extract(...a) }));
vi.mock("./assess-prompt", async (orig) => ({ ...(await orig<object>()), assessWithModel: (...a: unknown[]) => assess(...a) }));

const REELS: Platform = "Facebook & Instagram Reels";
const SPEECH = { status: "transcribed" as const, model: "whisper", language: "en", segments: [{ start: 0.4, end: 1.7, text: "Ever dropped your phone face down?" }] };

beforeEach(() => {
  for (const f of [transcribe, extract, assess, probe, frames]) f.mockReset();
  extract.mockImplementation(async () => {
    const e = fixtureEvidence();
    return { frames: e.frames, understanding: e.understanding, moments: e.moments, beats: e.beats, momentum: e.momentum, context: e.context, classification: null, tokens: { input: 1000, output: 200 }, attempts: [{ problem: null, ms: 900, outputTokens: 200, stop: "tool_use" }] };
  });
  assess.mockImplementation(async () => ({ ...fixtureJudgements([REELS]), tokens: { input: 500, output: 100 } }));
});

describe("reading a video again from what its run kept", () => {
  it("runs only the model stages, on the saved frames and transcript, and records the attempt", async () => {
    const { runV3Pipeline } = await import("./pipeline");
    const e = fixtureEvidence();
    const saved = e.frames.map((f) => ({ t: f.t, buffer: Buffer.from(`saved frame ${f.t}`) }));
    const out = await runV3Pipeline({ format: "video", retained: { contentHash: "hash-1", file: e.file, audio: { status: "detected", onsetSeconds: 0.1 }, cuts: { times: [2.9], minimum: true }, motionOnsetSeconds: 0.2, speech: SPEECH, frames: saved } }, [REELS], { objective: "sales" });
    expect(transcribe).not.toHaveBeenCalled();
    expect(frames).not.toHaveBeenCalled();
    expect(probe).not.toHaveBeenCalled();
    const sent = extract.mock.calls[0][0] as { images: { t: number; buffer: Buffer }[]; speech: unknown; facts: string };
    expect(sent.images.map((i) => i.buffer.toString())).toEqual(saved.map((f) => f.buffer.toString()));
    expect(sent.speech).toEqual(SPEECH);
    expect(sent.facts).toContain("sound from 0.1s");
    expect(out.contentHash).toBe("hash-1");
    expect(out.stats.evidence.source).toBe("retained");
    expect(out.stats.evidence.attempts).toEqual([{ problem: null, ms: 900, outputTokens: 200, stop: "tool_use" }]);
  });

  it("never reuses a failed reading from the cache: the recovery reads the frames afresh", async () => {
    const { runV3Pipeline } = await import("./pipeline");
    const store = new Map<string, unknown>();
    const cache = { getEvidence: async (k: string) => (store.get(k) as never) ?? null, setEvidence: async (k: string, v: unknown) => void store.set(k, v), getAssessment: async () => null, setAssessment: async () => {} };
    const e = fixtureEvidence();
    const input = { format: "video" as const, retained: { contentHash: "hash-2", file: e.file, audio: null, cuts: null, motionOnsetSeconds: null, speech: SPEECH, frames: e.frames.map((f) => ({ t: f.t, buffer: Buffer.from("x") })) } };
    extract.mockResolvedValueOnce({ frames: [], understanding: null, moments: e.moments, beats: [], momentum: [], context: null, classification: null, tokens: { input: 1, output: 1 }, problem: "unreadable", attempts: [{ problem: "unreadable", ms: 60000, outputTokens: 6400, stop: "tool_use" }] });
    const first = await runV3Pipeline(input, [REELS], { objective: "sales", cache });
    expect(first.evidence.problem).toBe("unreadable");
    expect(store.size).toBe(0);
    const second = await runV3Pipeline(input, [REELS], { objective: "sales", cache });
    expect(extract).toHaveBeenCalledTimes(2);
    expect(second.evidence.problem).toBeUndefined();
    expect(store.size).toBe(1);
  });
});

describe("what a recovery needs, from the stored analysis", () => {
  const meta = { v3Evidence: { file: fixtureEvidence().file, speech: SPEECH, cuts: { times: [1], minimum: true }, motionOnsetSeconds: 0.3 }, audio: { status: "detected", onsetSeconds: 0.2, peakDb: -4 } };
  const rows = [{ t: 0, storage_path: "u/a/frames/0.jpg" }, { t: 3, storage_path: "u/a/frames/3.jpg" }];
  it("builds the retained input from a methodology-3 analysis", () => {
    const r = retainedFromStored({ methodologyVersion: "3.0.2", contentHash: "h", meta, frames: rows });
    expect(r).toMatchObject({ contentHash: "h", audio: { status: "detected", onsetSeconds: 0.2, peakDb: -4 }, motionOnsetSeconds: 0.3, frames: [{ t: 0, storagePath: "u/a/frames/0.jpg" }, { t: 3, storagePath: "u/a/frames/3.jpg" }] });
  });
  it("claims nothing when what is needed was not kept", () => {
    expect(retainedFromStored({ methodologyVersion: "2.3.0", contentHash: "h", meta, frames: rows })).toBeNull();
    expect(retainedFromStored({ methodologyVersion: "3.0.2", contentHash: null, meta, frames: rows })).toBeNull();
    expect(retainedFromStored({ methodologyVersion: "3.0.2", contentHash: "h", meta, frames: [] })).toBeNull();
    expect(retainedFromStored({ methodologyVersion: "3.0.2", contentHash: "h", meta: { audio: meta.audio }, frames: rows })).toBeNull();
  });
});

describe("automatic recovery is offered once, only for a reading another attempt can fix", () => {
  const meta = (problem: string | null, extra: Record<string, unknown> = {}) => ({ completeness: { scored: false }, v3Evidence: problem ? { problem } : {}, ...extra });
  it("asks for one recovery of an unreadable reading", () => expect(shouldAutoRecover({ meta: meta("unreadable"), format: "video" })).toBe(true));
  it("never for a scored run, a refusal, a creative that shows too little, a recovery run, or a second time", () => {
    expect(shouldAutoRecover({ meta: { completeness: { scored: true }, v3Evidence: { problem: "unreadable" } }, format: "video" })).toBe(false);
    expect(shouldAutoRecover({ meta: meta("refused"), format: "video" })).toBe(false);
    expect(shouldAutoRecover({ meta: meta(null), format: "video" })).toBe(false);
    expect(shouldAutoRecover({ meta: meta("unreadable"), format: "video", automatic: true })).toBe(false);
    expect(shouldAutoRecover({ meta: meta("unreadable", { autoRecoveries: MAX_AUTO_RECOVERIES }), format: "video" })).toBe(false);
  });
  it("calls the internal route with the server secret, and reports why when it cannot", async () => {
    const env = { ...process.env };
    process.env.SIGNAL_INTERNAL_BASE_URL = "https://signal.example.test/";
    process.env.CRON_SECRET = "s3cret";
    const fetcher = vi.fn(async () => new Response(null, { status: 202 }));
    expect(await requestAutoRecovery("a66ba448-f097-4d7c-bcd8-272b67b194ce", fetcher as unknown as typeof fetch)).toEqual({ ok: true });
    expect(fetcher).toHaveBeenCalledWith("https://signal.example.test/api/cron/analysis-recover", expect.objectContaining({ method: "POST", headers: expect.objectContaining({ authorization: "Bearer s3cret" }) }));
    delete process.env.CRON_SECRET;
    expect(await requestAutoRecovery("x", fetcher as unknown as typeof fetch)).toEqual({ ok: false, reason: "no_secret" });
    process.env = env;
  });
  it("finds this deployment's address", () => {
    expect(internalBaseUrl({ VERCEL_PROJECT_PRODUCTION_URL: "signal.creos-labs.com" })).toBe("https://signal.creos-labs.com");
    expect(internalBaseUrl({})).toBeNull();
  });
});

describe("the library and the report offer the action Signal can take", () => {
  const base = { scored: false, format: "video", methodologyVersion: "3.0.2", completeness: { recoverable: true }, evidenceProblem: "unreadable", recoveries: 0 };
  it("retry for a methodology-3 video whose reading failed", () => expect(recoveryAction(base)).toBe("retry"));
  it("reupload once retries are used up, for an older video, or when another attempt cannot help", () => {
    expect(recoveryAction({ ...base, recoveries: 2 })).toBe("reupload");
    expect(recoveryAction({ ...base, methodologyVersion: "2.3.0" })).toBe("reupload");
    expect(recoveryAction({ ...base, completeness: { recoverable: false }, evidenceProblem: null })).toBe("reupload");
  });
  it("nothing for a scored analysis", () => expect(recoveryAction({ ...base, scored: true })).toBeNull());
});
