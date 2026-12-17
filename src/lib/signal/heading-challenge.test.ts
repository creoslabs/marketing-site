import { describe, expect, it } from "vitest";
import { buildHeading, chooseHeading, headingProblems, isCategoryHeading, sharesContent } from "./rec-heading";
import { sentenceProblems, sentencesOf, withoutDamagedClauses } from "./editorial";
import { humaniseRefs } from "./rec-refine";
import { CHALLENGE_CASES } from "./heading-challenge.fixtures";

// SIG-030 / SIG-031. Dataset A: the known production failures, as the general patterns they belong to (no production wording, IDs or
// brands). Dataset B: 100+ independent challenge cases (heading-challenge.fixtures.ts). Every heading must be complete by the grammar
// check, do the instruction's action (never only "keep"), use the instruction's own words, and name the expected object.

const PRESERVE_VERBS = /^(?:keep|leave|retain|preserve|maintain)\b/i;

function headingFor(instruction: string, existing?: string): string | null {
  const built = buildHeading({ instruction });
  const chosen = chooseHeading([...(existing ? [{ text: existing, source: "existing" as const }] : []), ...(built ? [{ text: built.heading, source: built.source }] : [])], instruction);
  return chosen && !chosen.fallback ? chosen.heading : null;
}

describe("dataset A: the production failure patterns", () => {
  const cases: [string, string, RegExp][] = [
    ["a slash compound is never cut", "If more examples exist, consider showing a second person's before/after alongside the existing demo while keeping the disclaimer as it is now.", /before\/after/],
    ["a correlative keeps both halves", "At 0:59-1:04, frame the shot so both the top and bottom rows are visible together in the same close-up.", /both the top and bottom/],
    ["a relative clause keeps its object", "Consider adding a single summary line late in the video that states plainly how the two parts work together, before the CTA.", /^Add a single summary line/],
    ["a quotation is never left open", "Between 0:25 and 0:34, add an on-screen caption summarizing the spoken line 'They've got two formulas in one strip, so you don't have to choose between them' for muted viewers.", /^Add an on-screen caption summarizing the spoken line$/],
    ["an element's description is not stacked with the direction", "Move the purple product box held upside down at 1:01 up so it sits inside the safe zone.", /^Move the purple product box up$/],
    ["the change, not the constraint, is the heading", "At 0:44-0:48, keep the 'staff results' disclosure exactly as shown, and adjust the caption to reflect that the examples are from staff.", /^Adjust the caption/],
  ];
  for (const [name, instruction, expected] of cases) {
    it(name, () => {
      const h = headingFor(instruction);
      expect(h, instruction).not.toBeNull();
      expect(headingProblems(h!)).toEqual([]);
      expect(h).toMatch(expected);
    });
  }
  it("the broken headings seen live all fail the check", () => {
    for (const bad of ["Show a second person's before/", "Frame the shot so both the top", "Add a single summary line late in the video that states plainly", "Add an on-screen caption to see a difference'", "Move the purple product box upside down up", "Keep the disclosure exactly as shown", "Keep the disclosure wording in full but adjust its to feel native", "Add a brief", "Trim the repeated", "Move the product boxes in", "Show a second person's alongside the existing demo"]) {
      expect(headingProblems(bad), bad).not.toEqual([]);
    }
  });
  it("category names are never chosen when an action exists", () => {
    const h = headingFor("At 0:03-0:05, angle or hold the jar so the label is legible as soon as the product appears.", "Improve product and brand presence");
    expect(h).toMatch(/^Angle or hold the jar/);
    expect(isCategoryHeading("Improve product and brand presence")).toBe(true);
  });
});

describe("dataset A: sentences Signal writes stay whole (SIG-031)", () => {
  it("keeps the verb 'see' when it is a verb, and still drops a reference's introducer", () => {
    expect(humaniseRefs("Frame the shot, making the difference easier to see (F@59, F@61).")).toBe("Frame the shot, making the difference easier to see (at 0:59, 1:01).");
    expect(humaniseRefs("The text sits low against the background, per (F@11).")).toBe("The text sits low against the background (at 0:11).");
  });
  it("never splits a sentence inside a quotation, straight or curly", () => {
    expect(sentencesOf("Raise the contrast of 'Terms apply. See site.' so it reads. Then stop.")).toEqual(["Raise the contrast of 'Terms apply. See site.' so it reads.", "Then stop."]);
    expect(sentencesOf('Move "Offer ends soon. Limits apply." up.')).toHaveLength(1);
  });
  it("flags an infinitive left without its verb, and not a preposition English allows at the end", () => {
    expect(sentenceProblems("Making the colour difference easier to.")).toContain("unfinished");
    expect(sentenceProblems("So viewers are able to.")).toContain("unfinished");
    expect(sentenceProblems("Show the page it links to.")).not.toContain("unfinished");
  });
  it("leaves out only a damaged last clause, when what remains is whole", () => {
    expect(withoutDamagedClauses("Frame the shot so both rows are visible, making the difference easier to.")).toEqual({ text: "Frame the shot so both rows are visible.", repaired: true });
    expect(withoutDamagedClauses("Add the caption 'easier to.' at 0:02.").repaired).toBe(false);
  });
});

describe(`dataset B: ${CHALLENGE_CASES.length} independent challenge cases`, () => {
  it("has at least 100 cases", () => expect(CHALLENGE_CASES.length).toBeGreaterThanOrEqual(100));
  for (const c of CHALLENGE_CASES) {
    it(c.instruction.slice(0, 80), () => {
      const h = headingFor(c.instruction, c.keep);
      if (c.must.length === 0) {
        // No complete heading can be made: the caller falls back, it never shows a fragment.
        if (h) expect(headingProblems(h)).toEqual([]);
        for (const n of c.not ?? []) if (h) expect(h).not.toBe(n);
        return;
      }
      expect(h, c.instruction).not.toBeNull();
      expect(headingProblems(h!), h!).toEqual([]);
      if (c.keep) expect(h).toBe(c.keep);
      if (c.verb) expect(h!.split(/\s+/)[0]).toBe(c.verb);
      if (!c.verb || !/^Keep$/.test(c.verb)) expect(PRESERVE_VERBS.test(h!) && /\b(?:exactly|as it is|unchanged|verbatim|in full)\b/i.test(h!)).toBe(false);
      for (const w of c.must) expect(h!.toLowerCase(), h!).toContain(w.toLowerCase());
      for (const n of c.not ?? []) expect(h!.startsWith(n), h!).toBe(false);
      expect(sharesContent(h!, c.instruction)).toBe(true);
    });
  }
});

describe("dataset A: reference lists stay closed (SIG-031, found on production 17 Dec)", async () => {
  const { withClosedReferences, boundText } = await import("./editorial");
  it("closes a list an earlier cut left open, and merges two that touch", () => {
    expect(withClosedReferences("with no supporting on-screen text (at 0:35, 0:41, 0:45.").text).toBe("with no supporting on-screen text (at 0:35, 0:41, 0:45).");
    expect(withClosedReferences("across many frames (at 0:00, 0:26 (at 0:38, 0:44.").text).toBe("across many frames (at 0:00, 0:26, 0:38, 0:44).");
    expect(withClosedReferences("Fine (at 0:10, 0:12) here.").repaired).toBe(false);
  });
  it("never cuts a long sentence inside a bracket", () => {
    const long = `The text ${"is small and ".repeat(40)}hard to read (F@35, F@41, F@45, T@45#2) and ${"more ".repeat(200)}words.`;
    const out = boundText(long, 400);
    expect((out.match(/\(/g) ?? []).length).toBe((out.match(/\)/g) ?? []).length);
  });
});

describe("dataset A: no sentence fragment starts in lower case (production, 17 Dec)", async () => {
  const { withJoinedFragments } = await import("./editorial");
  it("joins a fragment an earlier removal left behind", () => {
    expect(withJoinedFragments("Add a recap caption that combines the restock and price points in one line. summarizing that the strips are $2.50 each.").text).toBe("Add a recap caption that combines the restock and price points in one line, summarizing that the strips are $2.50 each.");
  });
  it("leaves abbreviations, quotations and real sentences alone", () => {
    for (const t of ["Add a direct line (e.g. prompting the viewer to shop).", "Compare the two (vs. the old one).", "Show 'it works. trust me' on screen.", "Trim the pause. Then add a caption."]) expect(withJoinedFragments(t).repaired, t).toBe(false);
  });
});

describe("moment lists a reference rewrite broke (production, 17 Dec; stored text)", async () => {
  const { withRepairedMoments, sentenceProblems } = await import("./editorial");
  const { humaniseRefs } = await import("./rec-refine");
  it("repairs the stored shapes without changing a word", () => {
    expect(withRepairedMoments("the close-up shots (at 0:49),) repeat similar framing.").text).toBe("the close-up shots (at 0:49) repeat similar framing.");
    expect(withRepairedMoments("across 0:00-0:11 (at 0:01, 0:02) and 0:03,), making it harder to read.").text).toBe("across 0:00-0:11 (at 0:01, 0:02 and 0:03), making it harder to read.");
    expect(withRepairedMoments("the caption at that point (at 0:47) 'strength') is only a single word.").text).toBe("the caption at that point (at 0:47, 'strength') is only a single word.");
    expect(withRepairedMoments("Terms apply at example.com') is shown small, beside the caption 'for you.'.").text).toBe("The text 'Terms apply at example.com' is shown small, beside the caption 'for you.'.");
    for (const t of ["the close-up shots (at 0:49),) repeat.", "the caption (at 0:47) 'strength') is short."]) expect(sentenceProblems(withRepairedMoments(t).text)).toEqual([]);
  });
  it("leaves whole text alone", () => {
    for (const t of ["Fine (at 0:10, 0:12) here.", "The caption (at 0:47, 'strength') is short.", "Keep the line ('as is') in place.", "Results (see the end card) vary."]) expect(withRepairedMoments(t).repaired).toBe(false);
  });
  it("turns id lists into moments however the model separates them", () => {
    expect(humaniseRefs("Between 0:43 and 0:56 the shots (F@43, F@49, F@56,) repeat.")).toBe("Between 0:43 and 0:56 the shots (at 0:49) repeat.");
    expect(humaniseRefs("Shown small across 0:00-0:11 (F@1, F@2 and F@3), so hard to read.")).toBe("Shown small across 0:00-0:11 (at 0:01, 0:02, 0:03), so hard to read.");
    expect(humaniseRefs("The caption at that point (F@47: 'strength') is one word.")).toBe("The caption at that point (at 0:47, 'strength') is one word.");
    expect(humaniseRefs("The caption at 0:47 (T@47#2 'strength') is one word.")).toBe("The caption at 0:47 ('strength') is one word.");
  });
});
