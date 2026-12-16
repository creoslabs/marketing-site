import { describe, expect, it, vi } from "vitest";
import { isSchemaRejection } from "../strict-schema";
import { fixtureEvidence } from "./fixtures";

// If the API refuses a strict schema, analyses must not stop: the same request is sent once without strict mode.

const calls: { strict?: boolean }[] = [];
const create = vi.fn(async (req: { tools: { strict?: boolean }[] }) => {
  calls.push({ strict: req.tools[0].strict });
  if (req.tools[0].strict) throw Object.assign(new Error("400 tools.0.input_schema: Schema is too complex for compilation"), { status: 400 });
  const e = fixtureEvidence();
  return { stop_reason: "tool_use", usage: { input_tokens: 10, output_tokens: 20 }, content: [{ type: "tool_use", id: "t", name: "submit_evidence", input: { frames: e.frames, understanding: e.understanding, moments: {}, creativeContext: null, classification: null, beats: [], momentum: [] } }] };
});
vi.mock("@/lib/server-keys", () => ({ requireServerKey: () => "test-key" }));
vi.mock("@/lib/posthog-server", async (orig) => ({ ...(await orig<object>()), createAnthropicClient: () => ({ messages: { create } }), aiParams: () => ({}) }));

describe("strict mode never stops an analysis", () => {
  it("recognises only a schema refusal", () => {
    expect(isSchemaRejection({ status: 400, message: "tools.0.input_schema: Schema is too complex for compilation" })).toBe(true);
    expect(isSchemaRejection({ status: 400, message: "messages.0: image too large" })).toBe(false);
    expect(isSchemaRejection({ status: 529, message: "Overloaded" })).toBe(false);
  });
  it("reads the frames without strict mode when the API refuses the strict schema", async () => {
    const { extractEvidence } = await import("./evidence-prompt");
    const e = fixtureEvidence();
    const out = await extractEvidence({ format: "video", images: e.frames.map((f) => ({ t: f.t, buffer: Buffer.from("x"), label: `Frame ${f.t}` })), facts: "A video ad.", speech: e.speech, durationSeconds: 20 });
    expect(calls.map((c) => c.strict)).toEqual([true, undefined]);
    expect(out.problem).toBeUndefined();
    expect(out.frames.length).toBe(e.frames.length);
  });
});
