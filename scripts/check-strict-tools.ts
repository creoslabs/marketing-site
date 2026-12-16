/*
 * Checks that the API accepts Signal's strict-mode tools (src/lib/signal/strict-schema.ts): the frame-reading tool for a video, a
 * static and a carousel, and the assessment tool for four placements.
 *
 *   node --env-file=.env.local node_modules/vite-node/vite-node.mjs --config vitest.config.ts scripts/check-strict-tools.ts
 *
 * (--env-file names the file that holds ANTHROPIC_API_KEY; vitest.config.ts supplies the "@/" import paths the app's modules use.)
 *
 * Each tool is sent once with a one-line message and a 16-token answer limit, so the API compiles the schema (a refused or too
 * complex schema comes back as a 400 before any answer) and the model writes almost nothing. Cost: the schema's input tokens, about
 * 15,000 in all, a few US cents at Claude Sonnet 5's price. No creative, frame or customer data is sent.
 *
 * Exit 0: every tool accepted. Exit 1: at least one refused (the API's message is printed). Exit 2: blocked, ANTHROPIC_API_KEY is
 * not set. Blocked is never passed.
 */
import Anthropic from "@anthropic-ai/sdk";
import type { Platform } from "../src/app/signal/data";
import { MODEL } from "../src/lib/signal/model";
import { evidenceTool } from "../src/lib/signal/v3/evidence-prompt";
import { assessmentTool } from "../src/lib/signal/v3/assess-prompt";

const PLACEMENTS: Platform[] = ["Facebook & Instagram Stories", "Facebook & Instagram Reels", "TikTok", "YouTube Shorts"];

async function main() {
  if (!process.env.ANTHROPIC_API_KEY) {
    console.error("Blocked: ANTHROPIC_API_KEY is not set. Run with --env-file pointing at the file that holds it.");
    process.exit(2);
  }
  const client = new Anthropic();
  const tools: [string, Anthropic.Messages.Tool][] = [
    ["frame reading, video (16 frames)", evidenceTool({ format: "video", count: 16 })],
    ["frame reading, static", evidenceTool({ format: "static", count: 1 })],
    ["frame reading, carousel (5 cards)", evidenceTool({ format: "carousel", count: 5 })],
    ["assessment, four placements", assessmentTool(PLACEMENTS)],
  ];
  let refused = 0;
  for (const [name, tool] of tools) {
    const started = Date.now();
    try {
      const message = await client.messages.create({
        model: MODEL,
        max_tokens: 16,
        tools: [tool],
        tool_choice: { type: "tool", name: tool.name },
        messages: [{ role: "user", content: "Schema check only: begin the tool call." }],
      });
      console.log(`accepted  ${name}  (${message.usage.input_tokens} input tokens, ${Math.round((Date.now() - started) / 1000)} s, stopped: ${message.stop_reason})`);
    } catch (err) {
      refused++;
      if (err instanceof Anthropic.BadRequestError) console.log(`REFUSED   ${name}: ${err.message}`);
      else if (err instanceof Anthropic.APIError) console.log(`ERROR     ${name}: API ${err.status}: ${err.message}`);
      else console.log(`ERROR     ${name}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  console.log(refused === 0 ? `\nAll ${tools.length} strict tools accepted by ${MODEL}.` : `\n${refused} of ${tools.length} not accepted.`);
  process.exit(refused === 0 ? 0 : 1);
}

void main();
