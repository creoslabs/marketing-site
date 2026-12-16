import { describe, expect, it } from "vitest";
import type { Platform } from "@/app/signal/data";
import { STRICT_LIMITS, strictSchema, strictSchemaLimits } from "./strict-schema";
import { evidenceTool, parseEvidence } from "./v3/evidence-prompt";
import { assessmentTool } from "./v3/assess-prompt";
import { sanitiseMoments, type SpeechEvidenceV3 } from "./v3/evidence";
import { fixtureEvidence } from "./v3/fixtures";
import { validateJudgements } from "./v3/judgements";

const PLACEMENTS: Platform[] = ["Facebook & Instagram Stories", "Facebook & Instagram Reels", "TikTok", "YouTube Shorts"];
const SPEECH: SpeechEvidenceV3 = { status: "transcribed", model: "m", language: "en", segments: [{ start: 1.2, end: 3, text: "Whiter teeth in minutes." }] };

describe("strictSchema", () => {
  const source = {
    type: "object",
    properties: {
      frames: { type: "array", minItems: 16, maxItems: 16, description: "One per frame.", items: { type: "object", properties: { t: { type: "integer", minimum: 0 } }, required: ["t"] } },
      tags: { type: "array", maxItems: 2, items: { type: "string", enum: ["a", "b"], maxLength: 4 } },
      who: { type: ["object", "null"], properties: { name: { type: "string" } }, required: ["name"] },
    },
    required: ["frames", "tags", "who"],
  };
  const strict = strictSchema(source) as any; // eslint-disable-line @typescript-eslint/no-explicit-any

  it("closes every object to extra fields, nested and nullable ones included", () => {
    expect(strict.additionalProperties).toBe(false);
    expect(strict.properties.frames.items.additionalProperties).toBe(false);
    expect(strict.properties.who.additionalProperties).toBe(false);
  });

  it("drops the rules strict mode refuses and keeps each list size in the description, for the model to read", () => {
    expect(strictSchemaLimits(strict).refused).toEqual([]);
    expect(strict.properties.frames.description).toBe("One per frame. Exactly 16 items.");
    expect(strict.properties.tags.description).toBe("At most 2 items.");
    expect(strict.properties.frames.items.properties.t).toEqual({ type: "integer" });
  });

  it("keeps enums, required lists and types as they were, and leaves the source untouched", () => {
    expect(strict.properties.tags.items.enum).toEqual(["a", "b"]);
    expect(strict.required).toEqual(["frames", "tags", "who"]);
    expect(strict.properties.who.type).toEqual(["object", "null"]);
    expect(source.properties.frames.maxItems).toBe(16);
  });

  it("keeps a list minimum of 0 or 1, which strict mode accepts", () => {
    expect((strictSchema({ type: "array", minItems: 1, maxItems: 6, items: { type: "string" } }) as { minItems?: number }).minItems).toBe(1);
  });

  it("counts what the API caps, and reports anything it would refuse", () => {
    expect(strictSchemaLimits(strict)).toEqual({ unionTyped: 1, optional: 0, refused: [] });
    expect(strictSchemaLimits(source).refused.length).toBeGreaterThan(0);
  });
});

describe("the frame-reading and assessment tools are strict and within strict mode's limits", () => {
  const tools = [
    ["frame reading, video", evidenceTool({ format: "video", count: 16 })],
    ["frame reading, static", evidenceTool({ format: "static", count: 1 })],
    ["frame reading, carousel", evidenceTool({ format: "carousel", count: 5 })],
    ["assessment, four placements", assessmentTool(PLACEMENTS)],
  ] as const;
  for (const [name, tool] of tools) {
    it(name, () => {
      expect(tool.strict).toBe(true);
      const limits = strictSchemaLimits(tool.input_schema);
      expect(limits.refused).toEqual([]);
      expect(limits.unionTyped).toBeLessThanOrEqual(STRICT_LIMITS.unionTyped);
      expect(limits.optional).toBeLessThanOrEqual(STRICT_LIMITS.optional);
    });
  }

  it("still tells the model how many frames to describe", () => {
    const frames = (evidenceTool({ format: "video", count: 16 }).input_schema.properties as Record<string, { description: string }>).frames;
    expect(frames.description).toMatch(/Exactly 16 items\./);
  });
});

describe("what strict mode moved from the schema into code", () => {
  it("reads -1, the new 'never', as no moment", () => {
    const m = sanitiseMoments({ firstProduct: { frameT: -1, speechSegment: -1, what: "" }, firstBrand: { frameT: 0, speechSegment: 1, what: "Logo" } }, [0, 3], SPEECH);
    expect(m.firstProduct).toMatchObject({ frameT: null, speechAt: null });
    expect(m.firstBrand).toMatchObject({ frameT: 0, speechAt: 1.2 });
  });

  it("keeps at most six beats", () => {
    const beats = Array.from({ length: 8 }, (_, i) => ({ name: "hook", startSeconds: i * 5, endSeconds: i * 5 + 5, score: 50, summary: "x" }));
    const e = parseEvidence({ frames: [], understanding: null, moments: {}, beats, momentum: [] }, [0], SPEECH, 40, { input: 0, output: 0 });
    expect(e.beats.length).toBeLessThanOrEqual(6);
  });

  it("keeps at most three issues per judgement", () => {
    const issue = (n: number) => ({ problem: `Problem ${n} at 0:00.`, edit: `Move the caption at 0:00 up ${n}0px so it clears the buttons.`, evidenceIds: ["F@0"], severity: "minor" });
    const v = validateJudgements({ judgements: [{ key: "hook", status: "assessed", level: 2, evidenceIds: ["F@0"], observation: "", rationale: "", issues: [1, 2, 3, 4, 5].map(issue) }] }, { evidence: fixtureEvidence(), placements: [PLACEMENTS[1]], objective: "sales" });
    expect(v.items.find((j) => j.key === "hook")?.issues.length).toBe(3);
  });
});
