// Signal's permanent regression suite for recommendation integrity (17 Dec remediation). Run: npm run test:regression (also runs before
// every build). The reported failures are here in generic wording (no customer text), with unseen variations from other industries and
// generated cases. The checks on generated cases are independent of the heading code: plain rules about how a heading may end and
// what it may leave out, not the validator's own verdict.
import { describe, expect, it } from "vitest";
import type { Recommendation } from "@/app/signal/presentation";
import { headingValidation, refineRecommendations } from "./rec-refine";

const rec = (text: string, over: Partial<Recommendation> = {}): Recommendation => ({
  id: over.id ?? "v3-j-test-1", type: "scored", kind: "edit", title: over.title ?? "Improve message clarity", priority: "medium", timestamps: [], frameT: null, primaryTimestamps: [], supportingTimestamps: [],
  summary: "", issue: "", actions: [{ id: "a", text, timestamps: [], criteria: [], source: "model" }], edit: text, benefit: "", criteria: ["Message clarity"], criteriaRaw: ["Message clarity"],
  evidence: ["ai"], evidenceRefs: [], placements: [], objective: null, review: [], ...over,
});
const heading = (r: Recommendation) => refineRecommendations([r], { assessment: { platform: "x", objective: "general", technical: [], strategic: [], evidence: {} } as never, corpus: "" }).recs[0]?.title ?? "";

// Independent rules: a heading never ends on a word that needs what follows it, never ends "to <verb>", never quotes text the
// instruction does not quote, and never names an action of another kind than the instruction's (checked by the verb's first letters).
const CLOSED_END = /\b(?:a|an|the|to|of|for|with|so|that|which|and|or|but|is|are|be|from|into|showing|stating|clarifying|directing|linking|reading|repeating|partway|very|more)$/i;
function independentProblems(title: string, instruction: string): string[] {
  const out: string[] = [];
  const t = title.trim();
  if (!t) return ["empty"];
  if (CLOSED_END.test(t)) out.push("ends_on_a_word_that_needs_more");
  if (/\bto [a-z]+$/.test(t) && !/\bto (?:camera|screen|frame|shorts|tiktok|reels|stories)$/i.test(t)) out.push("bare_infinitive_end");
  for (const q of t.match(/'[^']+'|“[^”]+”/g) ?? []) if (!instruction.includes(q.slice(1, -1))) out.push("quote_not_in_instruction");
  // Adjacent words of the heading that are never adjacent in the instruction, with a quotation between them there, where the word
  // before the quotation needs it (a participle, a preposition, an article): the quotation was taken out ("…showing [quote] so…"). A
  // quotation that only names a complete noun ("the closing line ['…'] with") may be left out.
  const words = t.toLowerCase().split(/\s+/);
  for (let i = 0; i + 1 < words.length; i++) {
    const re = new RegExp(`\\b${words[i].replace(/[^a-z-]/g, "")}\\s+'[^']+'\\s+${words[i + 1].replace(/[^a-z-]/g, "")}\\b`, "i");
    if (/(?:ing|^of|^the|^an?|^with|^from|^to|^says?|^reads?)$/.test(words[i]) && re.test(instruction) && !new RegExp(`\\b${words[i]}\\s+${words[i + 1]}\\b`, "i").test(instruction)) out.push("quote_removed_from_middle");
  }
  return out;
}

describe("the reported failures, in generic wording", () => {
  const cases: [string, string, Partial<Recommendation>?][] = [
    ["a quotation taken out of the middle", "Add a caption during 0:21-0:22 showing 'You can order it today from the link below' so muted viewers know how to act."],
    ["a clause cut before its object", "Consider adding a brief on-screen note at 0:34 clarifying that rinsing is to remove leftover residue from the first step, since the footage shows residue before the rinse and a clean result after it."],
    ["a result clause cut on its verb", "Tighten the 0:10-0:19 exchange so the move from 'that's the bit I hate' (at 0:11) to the fresh-feel benefit (at 0:15) happens with less repeated reaction dialogue in between."],
    ["a phrase cut on a descriptive adjective", "Add a clear brand marking visible from the early application scenes, so the brand is known before the end."],
  ];
  for (const [name, text, over] of cases) {
    it(name, () => {
      const r = rec(text, over);
      const t = heading(r);
      expect(independentProblems(t, text), t).toEqual([]);
      expect(headingValidation({ ...r, title: t }), t).toEqual([]);
    });
  }
  it("a template heading that names another action is never put on an instruction", () => {
    const r = rec("Trim or fill the gap between 0:20 and 0:23 with either continued narration or a visual cue so the audio experience stays continuous into the reveal.", {
      criteria: ["Sound-on and sound-off experience"], criteriaRaw: ["Sound-on and sound-off experience"],
      issue: "There is a pause in speech between two lines, leaving roughly 3 seconds without dialogue.", modelHeading: "Close the silent gap between the tease and reveal",
    });
    const t = heading(r);
    expect(t).not.toBe("Caption the key spoken lines");
    expect(headingValidation({ ...r, title: t })).toEqual([]);
  });
});

describe("unseen variations: other industries and sentence shapes", () => {
  const cases = [
    "Add a caption at 0:05 reading 'Open an account in three minutes' so viewers without sound know the offer.",
    "Consider adding a short on-screen note at 0:12 explaining that the card must be activated in the app before first use.",
    "Shorten the 0:20-0:30 unboxing so the reveal of the sole (at 0:24) lands before the price card appears.",
    "Add a brand mark visible on the shoebox during the try-on at 0:08, so the label is readable.",
    "Replace the closing line 'whatever, just try it' with a clear spoken sign-off naming the app.",
    "Move the 'Book a demo' button above the bottom interface at 0:41 so it is not covered by the caption bar.",
    "Hold the before/after split-screen of the kitchen bench (0:14-0:17) for a beat longer so the change is visible.",
    "Add a short on-screen line stating the plan's monthly price, without adding new claims.",
    "Re-record or trim the stumble so the product name 'Northwind Trail Runner 2' is spoken cleanly once.",
    "Include a brief side-by-side or split-screen of the two mattress layers so the comparison is visible directly.",
    "Add on-screen text alongside the spoken call to action directing viewers to the booking page.",
    "Bring forward a brief visual cue (e.g. part of the caption 'Watch what happens next') to appear by 0:01-0:02 instead of 0:04.",
  ];
  for (const text of cases) {
    it(text.slice(0, 70), () => {
      const r = rec(text);
      const t = heading(r);
      expect(independentProblems(t, text), t).toEqual([]);
      expect(headingValidation({ ...r, title: t }), t).toEqual([]);
    });
  }
});

describe("generated instructions: verbs, objects, quotations and clauses combined", () => {
  const verbs = ["Add", "Consider adding", "Insert", "Show"];
  const objects = ["a caption", "a short on-screen line", "a brief text card", "a lower-third"];
  const contents = ["", " reading 'Free returns for 30 days'", " stating the delivery time", " that names the brand"];
  const tails = ["", " at 0:06", " during 0:10-0:14", " near the end card"];
  const purposes = ["", " so muted viewers get the point", " so the offer is clear before the end", ", since the voiceover carries it alone"];
  let n = 0;
  for (const v of verbs)
    for (const o of objects)
      for (const c of contents)
        for (const tl of tails)
          for (const p of purposes) {
            if (n++ % 7 !== 0) continue; // a spread of 37 of the 1,024 combinations, the same ones every run
            const text = `${v} ${o}${tl}${c}${p}.`;
            it(text, () => {
              const r = rec(text);
              const t = heading(r);
              expect(independentProblems(t, text), t).toEqual([]);
              expect(headingValidation({ ...r, title: t }), t).toEqual([]);
            });
          }
});

describe("a measured safe-zone edit is never folded into another kind of edit (production, 17 Dec)", () => {
  const sz = rec("Move the disclaimer “Results may vary” (at 0:30), the caption “so good” (at 0:10) and the product box (at 0:00) above the bottom interface.", { id: "v3-m-framing_safe_zones-safe_zone", title: "Move the disclaimer and the product box above the bottom interface", criteria: ["Placement framing and safe zones"], criteriaRaw: ["Placement framing and safe zones"], timestamps: [0, 10, 30], primaryTimestamps: [30] });
  const captions = rec("Add burned-in captions during 0:05-0:20 that repeat the spoken line so muted viewers follow it.", { id: "v3-j-sound-1", title: "Add burned-in captions that repeat the spoken line", criteria: ["Sound-on and sound-off experience"], criteriaRaw: ["Sound-on and sound-off experience"], timestamps: [5, 20] });
  const pace = rec("Trim the waiting segment between 0:10 and 0:20 so the pacing moves quicker.", { id: "v3-j-pace-1", title: "Trim the waiting segment", criteria: ["Pacing and duration suitability"], criteriaRaw: ["Pacing and duration suitability"], timestamps: [10, 20] });
  it("never treats a hook edit that mentions a caption as a duplicate of it", () => {
    const hook = rec("Bring forward a brief visual cue (e.g. part of the caption 'Watch this') to appear by 0:01 instead of 0:04, so viewers get context sooner.", { id: "v3-j-hook-6", title: "Bring forward a brief visual cue", criteria: ["Hook effectiveness"], criteriaRaw: ["Hook effectiveness"], timestamps: [1, 4] });
    const zone = { ...sz, timestamps: [1], primaryTimestamps: [1] };
    const out = refineRecommendations([zone, hook], { assessment: { platform: "x", objective: "general", technical: [], strategic: [], evidence: {} } as never, corpus: "" }).recs;
    expect(out.map((r) => r.id).sort()).toEqual(["v3-j-hook-6", "v3-m-framing_safe_zones-safe_zone"]);
    expect(out.find((r) => r.id === "v3-j-hook-6")!.actions[0].text).toMatch(/visual cue/);
  });
  it("keeps all three, each with its own instruction", () => {
    const out = refineRecommendations([sz, captions, pace], { assessment: { platform: "x", objective: "general", technical: [], strategic: [], evidence: {} } as never, corpus: "" }).recs;
    expect(out.map((r) => r.id).sort()).toEqual(["v3-j-pace-1", "v3-j-sound-1", "v3-m-framing_safe_zones-safe_zone"]);
  });
});

describe("found on the live reports after d5eef58 (generic wording)", () => {
  it("never ends a heading on an adjective that needs its preposition", () => {
    const text = "Increase the size of 'SMART-FIT SOLE' relative to the other label lines so the product name connects to the headline at a glance.";
    const t = heading(rec(text));
    expect(t).not.toMatch(/relative$/);
    expect(independentProblems(t, text)).toEqual([]);
  });
  it("never ends inside a slash compound, however the slash is spaced", () => {
    const text = "At 0:45-0:49, add a short on-screen text card stating the 3% retinol / maximum strength claim in full, not just a single caption word.";
    const t = heading(rec(text));
    expect(t).not.toMatch(/\/maximum$|maximum$/);
  });
  it("never shows a text block's internal number", () => {
    const r = rec("Increase the size of the product name so it connects to the headline.", { issue: "The solution name ('SMART-FIT SOLE', the on-screen text-9) is much smaller than the headline (the on-screen text-3).", summary: "The solution name ('SMART-FIT SOLE', the on-screen text-9) is small." });
    const out = refineRecommendations([r], { assessment: { platform: "x", objective: "general", technical: [], strategic: [], evidence: {} } as never, corpus: "" }).recs[0];
    expect(`${out.issue} ${out.summary}`).not.toMatch(/text-\d/);
  });
});

describe("a still's text never shows a block number (production, 17 Dec: 'the on-screen text-11')", async () => {
  const { humaniseRefs } = await import("./rec-refine");
  const { stillWording } = await import("@/app/signal/live-data");
  const read = (t: string) => stillWording(humaniseRefs(humaniseRefs(t, []), [], { still: true }), true);
  for (const t of ["The claim (T@0#9-11) is stated on the label.", "The claim (T@0#9-#11) is stated.", "The name ('X', T@0#9) is small.", "The claim (the on-screen text T@0#11) is stated.", "The headline (the on-screen text at 0:00#3) is large.", "The claim (the on-screen text-11) is stated."]) {
    it(t, () => {
      const out = read(t);
      expect(out).not.toMatch(/text-\d|#\d|T@\d|on-screen text,? (?:the )?on-screen text/);
    });
  }
});

describe("found in the exported PDFs (17 Dec)", async () => {
  const { stillWording } = await import("@/app/signal/live-data");
  it("names which part to change rather than a general noun, when the instruction says", () => {
    const text = "Reshoot or re-edit the 0:02-0:05 sequence so the viewer sees the bottle being used (e.g. pouring, wiping) immediately before the result appears, making the cause visible.";
    const t = heading(rec(text, { title: "Reshoot or re-edit the sequence" }));
    expect(t).toMatch(/^Reshoot or re-edit the sequence so the viewer sees the bottle being used/);
  });
  it("never ends on an adjective whose noun follows ('a direct, actionable [next step]')", () => {
    const text = "Add an on-screen prompt alongside the spoken close to give the viewer a direct, actionable next step, such as visiting the store page.";
    expect(heading(rec(text, { title: "Add an on-screen prompt alongside the spoken close" }))).not.toMatch(/actionable$/);
  });
  it("shows no time on a still, wherever it was written", () => {
    for (const t of ["The disclaimer at the bottom (at 0:00, 'Results may vary') is small.", "The claim 'Best in class' (at 0:00) is stated as fact.", "The headline at 0:00 is large."]) expect(stillWording(t, true)).not.toMatch(/0:00/);
  });
});

describe("a still's summary lines and Fix First card read like its recommendations (17 Dec)", async () => {
  const { forDisplay } = await import("@/app/signal/live-data");
  it("removes times and block numbers from every summary line", () => {
    const d = {
      recommendations: [], assessments: [],
      exec: { assessment: "The claim (the on-screen text at 0:00) is stated.", highestImpact: "Add a source line", strengths: [], priorities: [{ name: "Make the disclosure text easier to read", detail: "The disclaimer at the bottom (at 0:00, 'Results may vary') is small." }] },
      topFix: { title: "Add a source line", body: "The claim 'Best in class' (at 0:00) is stated as fact." },
    } as never;
    const out = forDisplay(d, { still: true, recorded: [] }) as unknown as { exec: { assessment: string; priorities: { detail: string }[] }; topFix: { body: string } };
    expect(`${out.exec.assessment} ${out.exec.priorities[0].detail} ${out.topFix.body}`).not.toMatch(/0:00|text-\d/);
  });
});
