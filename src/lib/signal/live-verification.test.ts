import { describe, expect, it } from "vitest";
import type { Recommendation } from "@/app/signal/presentation";
import { sentenceProblems, tidyRefs } from "./editorial";
import { onlyPreserves, refineRecommendations, sameProblem, titleProblems, withoutUnconfirmedSpeech } from "./rec-refine";
import { assembleV3 } from "./v3/pipeline";
import { fixtureEvidence, fixtureJudgements } from "./v3/fixtures";

// Defects found by reading the deployed reports on 16 December 2026 (the production check the audit asked for), each reproduced here with
// made-up wording of the same grammatical shape. Every case failed on the code deployed that day.

let n = 0;
const rec = (over: Partial<Recommendation> & { text: string }): Recommendation => {
  const id = over.id ?? `r${++n}`;
  const criteria = over.criteria ?? ["Credibility and persuasion"];
  return { id, type: "scored", kind: "edit", title: over.title ?? "", priority: "medium", timestamps: over.timestamps ?? [], frameT: null, primaryTimestamps: [], supportingTimestamps: [], summary: over.issue ?? "", issue: over.issue ?? "The evidence for this finding.", actions: [{ id: `${id}a`, text: over.text, timestamps: [], criteria, source: "model" }], edit: over.text, benefit: "", criteria, criteriaRaw: criteria, evidence: ["ai"], evidenceRefs: [], placements: [], objective: null, review: [], optional: over.optional, failedCheck: over.failedCheck, findingClass: over.findingClass } as Recommendation;
};
const refine = (recs: Recommendation[]) => refineRecommendations(recs, { assessment: { platform: "x", objective: "general", technical: [], strategic: [], evidence: {} } as never, corpus: "" });
const titleOf = (r: Recommendation) => refine([r]).recs[0]?.title;

describe("titles cut before what completes them are caught", () => {
  it("a participle whose object follows", () => {
    expect(titleProblems("Add a short note beside the pack identifying", "Consider adding a short note beside the pack identifying that ingredient, without adding new claims.")).toContain("cut_mid_phrase");
    const t = titleOf(rec({ title: "Add a short note beside the pack identifying", text: "If supporting detail is available (such as how the formula works), consider adding a short explanatory note beside the pack shot identifying that ingredient, without adding any new testing or results claim." }));
    expect(t).toBe("Add a short explanatory note beside the pack shot");
  });
  it("a degree word whose adverb and participle follow", () => {
    expect(titleProblems("Trim the demo to the two steps most", "Consider trimming the demo to the two steps most clearly linked to the main claim, so it lands.")).toContain("cut_mid_phrase");
    expect(titleOf(rec({ title: "Trim the demo to the two steps most", text: "Consider trimming the demonstration between 0:20 and 0:31 to the two steps most clearly linked to the main claim, keeping the rest brief, so the claim stays the takeaway." }))).toBe("Trim the demonstration to the two steps");
  });
  it("a title left ending in 'rather' or 'instead'", () => {
    expect(titleProblems("Show the full line as one caption rather")).toContain("closed_class_end");
    expect(titleProblems("Use a still frame instead")).toContain("closed_class_end");
  });
});

describe("specific titles where the instruction has one", () => {
  it("an opening moment with a qualifier", () => {
    expect(titleOf(rec({ title: "Improve sound-on and sound-off experience", criteria: [], text: "Between roughly 0:10 and 0:14, add a caption carrying the comparison made in speech (the plain strip shows no change) so muted viewers get the same point." }))).toBe("Add a caption carrying the comparison made in speech");
  });
  it("an opening location", () => {
    const t = titleOf(rec({ title: "Improve value proposition", criteria: [], text: "Beside the pack shot, add one line linking the named formula to the result already shown in the headline (e.g. a line connecting the formula to brighter teeth), without new claims." }));
    expect(t).toMatch(/^Add one line linking the named formula to the result\b/);
    expect(titleProblems(t ?? "", "Beside the pack shot, add one line linking the named formula to the result already shown in the headline.")).toEqual([]);
  });
  it("an action after a sentence that declines to change something", () => {
    expect(titleOf(rec({ title: "Improve credibility and persuasion", text: "No change recommended to the warning itself; keep its full wording and visibility. If available, the creator could add a diagram that shows how the two ingredients work (stain lift. colour balance) more clearly separated from the animated sequences, so the explanation has a visual anchor." }))).toBe("Add a diagram that shows how the two ingredients work");
  });
  it("an example in brackets is not the instruction's direction", () => {
    expect(titleOf(rec({ title: "Improve product and brand presence", criteria: ["Product and brand presence"], text: "Add a visible brand mark (e.g. the bottle or logo) earlier in the video, such as during the 0:04 product shot, so the brand is identifiable well before the end." }))).toBe("Add a visible brand mark earlier in the video");
  });
  it("a long instruction joined by 'and' keeps its first complete action", () => {
    expect(titleOf(rec({ title: "Improve credibility and persuasion", text: "Between 0:01 and 0:03, keep a continuous shot of the woman applying the serum and wiping the excess onto the towel so the result's connection to the product is shown rather than implied." }))).toBe("Keep a continuous shot of the woman applying the serum");
  });
  it("'keep the wording but make it larger' is the legibility edit", () => {
    expect(titleOf(rec({ title: "", criteria: ["Text presentation and legibility"], text: "From 0:12 to 0:30, keep the exact same disclaimer wording but increase its size and contrast (e.g. add a solid dark strip behind the text) so it reads clearly on a phone." }))).toBe("Make the disclosure text easier to read");
  });
});

describe("a recommendation that asks for nothing is withheld, and only that", () => {
  it("keeping something exactly as it is", () => {
    const text = "Keep the warning exactly as worded and fully visible for its full duration (do not shorten or shrink it); this is a labelling requirement, not a hook element to change.";
    expect(onlyPreserves(text)).toBe(true);
    const out = refine([rec({ title: "Keep the warning exactly as worded", optional: true, criteria: [], text })]);
    expect(out.recs).toHaveLength(0);
    expect(out.notes.map((x) => x.code)).toContain("NO_ACTION");
  });
  it("never a 'keep' that asks for a new shot, or a kept wording with a change", () => {
    expect(onlyPreserves("Between 0:01 and 0:03, keep a continuous shot of the woman applying the serum.")).toBe(false);
    expect(onlyPreserves("At 0:00, keep the full disclaimer wording exactly as is, but raise its contrast.")).toBe(false);
    const material = rec({ findingClass: "strategic", text: "Between 0:01 and 0:03, keep a continuous shot of the woman applying the serum so the result is shown." });
    expect(refine([material]).recs).toHaveLength(1);
  });
});

describe("the opening-window finding and 'bring the same message earlier' are one recommendation", () => {
  const opening = () => rec({ id: "v3-m-message_timing-x", failedCheck: true, findingClass: "execution", criteria: ["Opening window and timing"], issue: "The primary message is first said at 0:21 (transcript); the Meta Reels opening window is 3 seconds.", text: "The main message first appears at 0:21. State it in the opening seconds, on screen or in the first spoken line." });
  it("merges them, keeps the specific instruction, and keeps it a recommended change", () => {
    const later = rec({ optional: true, criteria: [], issue: "The price claim does not arrive until 0:22, after the demonstration.", text: "Move a short version of the price claim earlier, around 0:05, so the offer is clear sooner." });
    expect(sameProblem(opening(), later)).toBe("earlier");
    const out = refine([opening(), later]).recs;
    expect(out).toHaveLength(1);
    expect(out[0].optional).toBeFalsy();
    expect(out[0].actions.map((a) => a.text).join(" ")).toMatch(/price claim/);
  });
  it("not when the other recommendation is about a different moment", () => {
    const other = rec({ optional: true, criteria: [], issue: "The guarantee does not arrive until 0:40.", text: "Move the guarantee statement earlier so it lands before the end card." });
    expect(sameProblem(opening(), other)).toBeNull();
  });
});

describe("Signal's own measured wording", () => {
  it("times and possessives in stored evidence are written as moments", () => {
    expect(tidyRefs("The primary message said at 36.0s (transcript); Meta Stories's window is 3s.")).toBe("The primary message first said at 0:36 (transcript); the Meta Stories opening window is 3 seconds.");
    expect(tidyRefs("At 0:13-18s, rerecord the line.")).toBe("At 0:13–0:18, rerecord the line.");
    expect(tidyRefs("Add a visual of the mechanism (stain lift. colour balance) beside the claim.")).toBe("Add a visual of the mechanism (stain lift, colour balance) beside the claim.");
    expect(tidyRefs("Keep the label (approx. 2% tall) legible.")).toBe("Keep the label (approx. 2% tall) legible.");
  });
  it("the validator flags them where they are not repaired", () => {
    expect(sentenceProblems("At 0:13-18s, rerecord the line.")).toContain("broken_time");
    expect(sentenceProblems("The message said at 6.4s (transcript).")).toContain("broken_time");
    expect(sentenceProblems("Show the mechanism (stain lift. colour balance) clearly.")).toContain("stray_period");
  });
  it("new analyses write the timing evidence the same way, with the same level", () => {
    const e = fixtureEvidence();
    const v3 = assembleV3({ evidence: e, judgements: fixtureJudgements(["Facebook & Instagram Reels"]), placements: ["Facebook & Instagram Reels"], objective: "sales", brand: null, keys: { evidence: "e", assessment: "a" } });
    const lines = JSON.stringify(v3);
    expect(lines).toMatch(/first said at 0:0\d \(transcript\); the Meta Reels opening window is \d+ seconds\./);
    expect(lines).not.toMatch(/'s window is \d+s\./);
  });
});

describe("no displayed text quotes speech that could not be confirmed (SIG-001, deployed check)", () => {
  it("a stored category observation loses only the clause quoting it; scores and ids are untouched", () => {
    const echo = ["Garden hoses, Patio furniture, Outdoor lighting solutions"];
    const stored = {
      readiness: 58,
      strategy: [{ id: "sound_experience", points: 90, observation: "Speech is clear and supports the picture, fulfilling the sound-on need well; the trailing segment ('Garden hoses, Patio furniture...') appears disconnected from the demonstration.", rationale: "Good." }],
      findings: [{ id: "f1", problem: "The close-up is short." }],
    };
    const shown = withoutUnconfirmedSpeech(stored, echo);
    expect(shown.strategy[0].observation).toBe("Speech is clear and supports the picture, fulfilling the sound-on need well.");
    expect(JSON.stringify(shown)).not.toMatch(/Garden hoses|Patio furniture/);
    expect(shown.readiness).toBe(58);
    expect(shown.strategy[0].points).toBe(90);
    expect(shown.findings).toEqual(stored.findings);
    // The record itself is not changed.
    expect(stored.strategy[0].observation).toMatch(/Garden hoses/);
    expect(withoutUnconfirmedSpeech(stored, [])).toBe(stored);
  });
});
