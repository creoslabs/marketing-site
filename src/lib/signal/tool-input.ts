import type Anthropic from "@anthropic-ai/sdk";

// Shown when the model's answer can't be used. Nothing in it is the person's fault, and running it again usually works.
export const INCOMPLETE_ANALYSIS = "The analysis came back incomplete, so it couldn't be scored. Try again.";

// The model's answer to the one tool it was made to call, made safe to read before anything maps over it.
// - A large answer sometimes arrives with a list or object written as a JSON string ("criteria": "[{...}]") even though the schema
//   asks for the list itself. Each field named in `structured` that arrives as a string is parsed back.
// - An answer cut off by the token limit, or one without a list it must have, stops here with a plain message rather than failing
//   later with "x.map is not a function".
export function readToolInput(message: Pick<Anthropic.Messages.Message, "content" | "stop_reason">, fields: { lists: string[]; structured?: string[] }): Record<string, unknown> {
  const toolUse = message.content.find((block): block is Anthropic.Messages.ToolUseBlock => block.type === "tool_use");
  if (!toolUse || message.stop_reason === "max_tokens") {
    console.warn(`[signal] unusable model answer: ${toolUse ? "cut off at the token limit" : "no tool call"}`);
    throw new Error(INCOMPLETE_ANALYSIS);
  }
  const input: Record<string, unknown> = { ...(toolUse.input as Record<string, unknown>) };
  for (const key of [...fields.lists, ...(fields.structured ?? [])]) {
    const value = input[key];
    if (typeof value !== "string") continue;
    try {
      const parsed: unknown = JSON.parse(value);
      if (parsed !== null && typeof parsed === "object") input[key] = parsed;
    } catch {
      // Left as it was: the checks below, or the field's own sanitiser, decide what happens to it.
    }
  }
  const missing = fields.lists.filter((key) => !Array.isArray(input[key]));
  if (missing.length) {
    console.warn(`[signal] model answer is missing lists: ${missing.map((k) => `${k} (${typeof input[k]})`).join(", ")}`);
    throw new Error(INCOMPLETE_ANALYSIS);
  }
  return input;
}
