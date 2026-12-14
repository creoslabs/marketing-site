import { describe, expect, it } from "vitest";
import { INCOMPLETE_ANALYSIS, readToolInput } from "./tool-input";

const answer = (input: unknown, stop_reason: "tool_use" | "max_tokens" = "tool_use") =>
  ({ content: [{ type: "tool_use", id: "t", name: "submit", input }], stop_reason }) as unknown as Parameters<typeof readToolInput>[0];

describe("readToolInput", () => {
  it("passes a well-formed answer through", () => {
    const input = readToolInput(answer({ criteria: [{ name: "Hook" }], findings: [], assessment: "Fine." }), { lists: ["criteria", "findings"] });
    expect(input.criteria).toEqual([{ name: "Hook" }]);
    expect(input.assessment).toBe("Fine.");
  });

  it("parses a list or object the model wrote as a JSON string", () => {
    const input = readToolInput(answer({ criteria: '[{"name":"Hook","verdict":"pass"}]', findings: [], topFix: '{"title":"Cut"}' }), { lists: ["criteria", "findings"], structured: ["topFix"] });
    expect(input.criteria).toEqual([{ name: "Hook", verdict: "pass" }]);
    expect(input.topFix).toEqual({ title: "Cut" });
  });

  it("leaves text fields alone even when they look like JSON", () => {
    const input = readToolInput(answer({ criteria: [], findings: [], assessment: "[1]" }), { lists: ["criteria", "findings"] });
    expect(input.assessment).toBe("[1]");
  });

  it("stops with a plain message when a required list is missing or unreadable", () => {
    expect(() => readToolInput(answer({ criteria: "not json", findings: [] }), { lists: ["criteria", "findings"] })).toThrow(INCOMPLETE_ANALYSIS);
    expect(() => readToolInput(answer({ findings: [] }), { lists: ["criteria", "findings"] })).toThrow(INCOMPLETE_ANALYSIS);
  });

  it("stops when the answer was cut off or has no tool call", () => {
    expect(() => readToolInput(answer({ criteria: [], findings: [] }, "max_tokens"), { lists: ["criteria"] })).toThrow(INCOMPLETE_ANALYSIS);
    expect(() => readToolInput({ content: [], stop_reason: "end_turn" } as unknown as Parameters<typeof readToolInput>[0], { lists: [] })).toThrow(INCOMPLETE_ANALYSIS);
  });
});
