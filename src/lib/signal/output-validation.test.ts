// @vitest-environment node
// Unit tests for the output validation added for the 16 December 2026 audit: the editorial validator (SIG-005), title validation
// (SIG-004/005), classification invariants (SIG-002), consolidation (SIG-006), placement list states (SIG-007), benchmark wording
// (SIG-008), classification gaps (SIG-010) and the speech screen (SIG-001).
import { describe, expect, it } from "vitest";
import type { Recommendation } from "@/app/signal/presentation";
import { sentenceProblems, withoutDanglingEnds } from "./editorial";
import { classificationProblems, quotesUnconfirmed, refineRecommendations, sameProblem, titleProblems } from "./rec-refine";
import { benchmarkOf, MIN_PERCENTILE_GROUP, placementListState } from "./report-facts";
import { classificationGap, classificationGapText } from "./library-filter";
import { echoesHint, screenSegments, segmentRisk, spellingHint } from "./v3/speech-quality";

// ---------------------------------------------------------------------------------------------------------------------------------------
describe("SIG-005 editorial validator: Signal's own sentences", () => {
  // Each must be flagged. 26 failure cases.
  const BROKEN: [string, string][] = [
    ["…against the dark background, per.", "dangling_end"],
    ["Add a source, such as.", "dangling_end"],
    ["The claim lands later than.", "dangling_end"],
    ["Keep the caption and the.", "dangling_end"],
    ["The offer appears, e.g.", "dangling_end"],
    ["The disclaimer reads “”.", "empty_quote"],
    ["The caption reads ''.", "empty_quote"],
    ["The headline “Whiter in one use sits at the top.", "unbalanced_quote"],
    ["The caption (shown at 0:04 sits low.", "unbalanced_bracket"],
    ["Move the the logo up.", "duplicate_word"],
    ["The offer is {{offer}}.", "placeholder"],
    ["The price is ${price}.", "placeholder"],
    ["The CTA is undefined.", "placeholder"],
    ["Brand shown at NaN seconds.", "placeholder"],
    ["See [object Object] for details.", "placeholder"],
    ["Replace [brand] with the product name.", "placeholder"],
    ["The logo at F@12 is small.", "internal_id"],
    ["The text T@3#2 is low contrast.", "internal_id"],
    ["Measured by X:audio.", "internal_id"],
    ["The framing_safe_zones check fell short.", "internal_id"],
    ["The hook lands at 0:6.", "broken_time"],
    ["The CTA appears at 0:75.", "broken_time"],
    ["The claim is said at 0:19.3.", "broken_time"],
    ["The logo appears at, then fades.", "broken_time"],
    ["The caption is cut off mid-.", "cut_word"],
    ["The disclaimer is too small to read on a phone", "unfinished"],
  ];
  for (const [text, problem] of BROKEN) it(`flags ${problem}: ${text}`, () => expect(sentenceProblems(text)).toContain(problem));

  // Legitimate sentences that must pass untouched. 18 cases.
  const FINE = [
    "Move the call to action “Shop now” up so it sits inside the TikTok safe zone.",
    "The line it opens with is the strongest moment.",
    "Show what the formula is made of.",
    "Hold the reveal for 1.5 seconds longer.",
    "The ingredient list names 35% hydrogen peroxide and PAP+.",
    "The offer is A$49, down from A$79.",
    "The narrator says “that that's the trick” at 0:12.",
    "They had had enough of yellow teeth, the presenter says.",
    "Captions run from 0:06 to 0:22.",
    "The V34 colour corrector appears at 0:03.",
    "Results may vary.",
    "Keep the disclaimer “Temporary results, results may vary.” complete and legible.",
    "Use the brand name as it is written: iD.",
    "The headline reads 'Whiter in one use'.",
    "The comparison frame shows before and after side by side.",
    "Signal could not fully assess this placement.",
    "The 2,000-person survey is cited at 0:41.",
    "Move the logo clear of the button column.",
  ];
  for (const text of FINE) it(`passes: ${text}`, () => expect(sentenceProblems(text)).toEqual([]));

  it("repairs a dangling ending without touching quotations", () => {
    expect(withoutDanglingEnds("Shown at low contrast against the background, per.")).toBe("Shown at low contrast against the background.");
    expect(withoutDanglingEnds("The caption reads “Pick one, the.” at 0:03.")).toBe("The caption reads “Pick one, the.” at 0:03.");
  });
  it("covers at least 40 cases", () => expect(BROKEN.length + FINE.length).toBeGreaterThanOrEqual(40));
});

describe("SIG-004/005 title validator", () => {
  const BAD: [string, string, string][] = [
    ["Add burned-in captions for the spoken lines through", "", "closed_class_end"],
    ["Tighten the abstract animation sequence to fewer", "", "dangling_quantifier"],
    ["Bring the as on-screen text in earlier", "", "broken_phrase"],
    ["Pair the existing headline", "", "missing_complement"],
    ["Ensure the audio continues narration relevant", "", "closed_class_end"],
    ["Repeat a short version", "Repeat a short version of the claim earlier in the video.", "cut_mid_phrase"],
    ["Remove the whitening strip demonstration", "Keep the narration on the whitening strip demonstration.", "unsupported_action"],
    ["Add a logo end card", "Remove the logo end card so the reveal is last.", "contradicts_instruction"],
    ["Move the the logo up", "", "malformed"],
  ];
  for (const [t, instr, problem] of BAD) it(`flags ${problem}: ${t}`, () => expect(titleProblems(t, instr)).toContain(problem));
  const GOOD: [string, string][] = [
    ["Add burned-in captions for the spoken lines", "Add burned-in captions for the spoken lines from 0:06 through 0:22 so a muted viewer can follow."],
    ["Shorten the abstract animation sequence", "Between 0:03 and 0:09, tighten the abstract animation sequence to fewer, more distinct cards."],
    ["Move the disclaimer inside the safe zone", "Move the disclaimer “Money back guarantee” at 1:15 up so it sits inside the Meta Stories safe zone."],
    ["Pair the headline with the before/after claim", "Pair the headline with the before/after claim shown later."],
    ["Insert a brief side-by-side or split-screen comparison frame", "Insert a brief side-by-side or split-screen comparison frame around 0:52-0:58 showing before and after."],
  ];
  for (const [t, instr] of GOOD) it(`passes: ${t}`, () => expect(titleProblems(t, instr)).toEqual([]));
});

// ---------------------------------------------------------------------------------------------------------------------------------------
let n = 0;
const rec = (title: string, text: string, over: Partial<Recommendation> = {}): Recommendation =>
  ({ id: `u${++n}`, type: "scored", kind: "edit", title, priority: "medium", timestamps: [], frameT: null, primaryTimestamps: [], supportingTimestamps: [], summary: "", issue: "", actions: [{ id: `ua${n}`, text, timestamps: [], criteria: [], source: "model" }], edit: text, benefit: "", criteria: ["Message clarity"], criteriaRaw: ["Message clarity"], evidence: ["ai"], evidenceRefs: [], placements: [], objective: null, review: [], ...over }) as Recommendation;
const ctx = (st: Record<string, string> = {}) => ({ assessment: { platform: "x", objective: "general", technical: [], strategic: Object.entries(st).map(([name, status]) => ({ name, status, tier: 2 })), evidence: {} } as never, corpus: "" });

describe("SIG-002 classification invariants", () => {
  it("every refined recommendation meets them, across strong, weak, partial, missing and mixed checks", () => {
    const statuses = { "Message clarity": "weak", "Value proposition": "opportunity", "Text presentation and legibility": "strong" };
    const input = [
      rec("State the offer", "State the offer on screen in the first three seconds.", { findingClass: "strategic" }),
      rec("Name the benefit", "Name the whitening benefit beside the product shot.", { criteria: ["Value proposition"], criteriaRaw: ["Value proposition"] }),
      rec("Raise the headline contrast", "Raise the headline's contrast against the background.", { criteria: ["Text presentation and legibility"], criteriaRaw: ["Text presentation and legibility"] }),
      rec("Test a second hook", "Test a second opening line that names the problem.", { type: "refinement", criteria: [], criteriaRaw: [] }),
      rec("Move the logo up", "Move the logo up out of the bottom margin.", { criteria: ["Text presentation and legibility"], criteriaRaw: ["Text presentation and legibility"], failedCheck: true } as never),
    ];
    const c = ctx(statuses);
    for (const r of refineRecommendations(input, c).recs) expect(classificationProblems(r, c)).toEqual([]);
  });
  it("detects each contradiction it guards against", () => {
    const c = ctx({ "Message clarity": "weak" });
    const strongNote = "Optional: this area was already assessed as strong, so this is a refinement rather than a fix for a scored weakness.";
    expect(classificationProblems({ ...rec("x", "y"), tier: 2, optional: true }, c)).toContain("weakness_marked_optional");
    expect(classificationProblems({ ...rec("x", "y"), tier: 2, optional: false, notes: [strongNote] }, c)).toEqual(expect.arrayContaining(["optional_note_on_fix", "strong_note_on_weak_check"]));
    expect(classificationProblems({ ...rec("x", "y"), optional: true }, c)).toContain("missing_tier");
  });
});

describe("SIG-006 sameProblem", () => {
  it("pacing remedies over the same stretch are one problem; different remedies are not", () => {
    const a = rec("Trim", "Trim the visuals between 0:12 and 0:31 so it moves faster.");
    const b = rec("Cutaway", "Add a quick cutaway or on-screen timer during 0:12-0:31.");
    const c = rec("Captions", "Add captions between 0:12 and 0:31 for muted viewers.");
    expect(sameProblem(a, b)).toBe("pace");
    expect(sameProblem(a, c)).toBeNull();
  });
  it("moving the same named claim earlier is one problem; moving different things earlier is not", () => {
    const a = rec("x", "Move the dual active ABC+ claim earlier, around 0:13.");
    const b = rec("y", "Repeat the dual active ABC+ claim as on-screen text earlier in the video.");
    const c = rec("z", "Bring the logo in earlier, within the first 3 seconds.");
    expect(sameProblem(a, b)).toBe("earlier");
    expect(sameProblem(a, c)).toBeNull();
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------------
describe("SIG-007 placement list states", () => {
  const base = { assessed: true, placementSpecific: 0, sharedChanges: 0, technicalOpen: 0, placementsNeedingReview: 0, placements: 2 };
  it("no state when placement-specific edits exist", () => expect(placementListState({ ...base, placementSpecific: 1 })).toBeNull());
  it("A: shared changes remain (the audited case: 0 of 2 ready, edits in Overview)", () => {
    const s = placementListState({ ...base, sharedChanges: 3, placementsNeedingReview: 2 })!;
    expect(s.state).toBe("shared_changes");
    expect(s.text).toBe("No placement-specific changes. Resolve the 3 shared creative improvements in Overview.");
    expect(s.text).not.toMatch(/Nothing to improve/);
    expect(placementListState({ ...base, sharedChanges: 1 })!.text).toMatch(/the shared creative improvement in Overview/);
  });
  it("B: technical requirements met, creative improvements remain", () => expect(placementListState({ ...base, placementsNeedingReview: 1 })!.text).toBe("Technical requirements met. Creative improvements are still recommended."));
  it("C: a technical requirement is open", () => {
    expect(placementListState({ ...base, technicalOpen: 1, sharedChanges: 2 })!.text).toMatch(/Resolve the outstanding technical requirement before publishing\.$/);
    expect(placementListState({ ...base, technicalOpen: 2 })!.text).toMatch(/Resolve the 2 outstanding technical requirements/);
  });
  it("D: nothing outstanding", () => {
    expect(placementListState(base)!.text).toBe("No further changes recommended for these placements.");
    expect(placementListState({ ...base, placements: 1 })!.text).toBe("No further changes recommended for this placement.");
  });
  it("E: insufficient evidence", () => expect(placementListState({ ...base, assessed: false, sharedChanges: 4 })!.text).toBe("Signal could not fully assess these placements."));
});

describe("SIG-008 benchmark wording", () => {
  const group = (size: number) => Array.from({ length: size }, (_, i) => 90 - i * (60 / Math.max(1, size)));
  it("0 and 1 creatives: no ranking", () => {
    expect(benchmarkOf(50, [], "video").rank).toBeNull();
    expect(benchmarkOf(50, [50], "video").text).toBe("No other comparable videos in this workspace yet, so there is no ranking");
  });
  it("2 creatives: not ranked, and says why", () => {
    const b = benchmarkOf(50, [50, 70], "video");
    expect(b.rank).toBeNull();
    expect(b.text).toBe("Not ranked: 1 other comparable video in this workspace, fewer than the 3 a ranking needs");
  });
  it("5 creatives: ordinal ranking with the group size, never a percentage", () => {
    const g = [80, 75, 70, 65, 58];
    expect(benchmarkOf(80, g, "video").text).toBe("1st of 5 comparable videos in this workspace");
    expect(benchmarkOf(70, g, "video").text).toBe("3rd of 5 comparable videos in this workspace");
    expect(benchmarkOf(58, g, "video").text).toBe("5th of 5 comparable videos in this workspace");
    for (const s of g) expect(benchmarkOf(s, g, "video").text).not.toMatch(/%|Top/);
  });
  it("10 creatives: ordinal only", () => expect(benchmarkOf(group(10)[9], group(10), "static").text).toBe("10th of 10 comparable static creatives in this workspace"));
  it(`${MIN_PERCENTILE_GROUP} and 100 creatives: a percentage is added, except at the ends`, () => {
    const g20 = group(20);
    expect(benchmarkOf(g20[10], g20, "video").text).toMatch(/^11th of 20 comparable videos in this workspace; readier than 47% of them$/);
    expect(benchmarkOf(g20[19], g20, "video").text).toBe("20th of 20 comparable videos in this workspace");
    const g100 = group(100);
    expect(benchmarkOf(g100[0], g100, "video").text).toBe("1st of 100 comparable videos in this workspace");
    expect(benchmarkOf(g100[49], g100, "video").percentile).toBe(51);
  });
  it("ties share the higher place and are named", () => {
    const g = [80, 70, 70, 60, 50];
    expect(benchmarkOf(70, g, "video").text).toBe("2nd of 5 comparable videos in this workspace, tied with 1 other");
    expect(benchmarkOf(60, g, "video").rank).toBe(4);
  });
  it("never 'Top 100%' at any size", () => {
    for (const size of [0, 1, 2, 5, 10, 20, 100]) {
      const g = group(size);
      for (const s of g.length ? g : [50]) expect(benchmarkOf(s, g, "video").text).not.toMatch(/Top \d+%|readier than (?:0|100)%/i);
    }
  });
});

describe("SIG-010 why a creative is not fully classified", () => {
  const isV3 = (v: string | null | undefined) => (v ?? "").startsWith("3.");
  it("a current analysis without labels is not called an earlier creative", () => {
    expect(classificationGap({ classification: {}, methodologyVersion: "3.0.2" } as never, isV3)).toBe("missing");
    expect(classificationGap({ classification: {}, methodologyVersion: "2.3.0" } as never, isV3)).toBe("earlier");
    expect(classificationGap({ classification: { hookType: { value: "question" } }, methodologyVersion: "3.0.2" } as never, isV3)).toBe("partial");
    expect(classificationGap({ classification: { messagingAngle: { value: "a" }, visualFormat: { value: "b" } }, methodologyVersion: "3.0.2" } as never, isV3)).toBeNull();
  });
  it("the explanation matches the state", () => {
    expect(classificationGapText(["missing"], 40)).toMatch(/^It was analysed recently, but no labels were saved with the analysis\./);
    expect(classificationGapText(["missing"], 40)).not.toMatch(/before Signal described creative/);
    expect(classificationGapText(["earlier"], 40)).toMatch(/^It was analysed before Signal described creative this way\./);
    // A partly labelled creative is offered one look at its kept frames (labels kept); after that look it is set by hand on its report.
    expect(classificationGapText(["partial"], 40)).toMatch(/Signal can look at the frames it kept once more/);
    expect(classificationGapText(["partial_checked"], 40)).toMatch(/set it on the creative's report/);
    expect(classificationGapText(["earlier", "missing", "partial_checked"], 40)).toMatch(/Signal can classify the other 2/);
    expect(classificationGapText(["earlier", "missing", "partial"], 40)).toMatch(/Signal can classify them/);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------------
describe("SIG-001 speech screen", () => {
  it("uses Whisper's own confidence values when they are there", () => {
    expect(segmentRisk({ start: 0, end: 2, text: "Shop the kit now.", avg_logprob: -1.4 })).toBe("low_confidence");
    expect(segmentRisk({ start: 0, end: 2, text: "Shop the kit now.", compression_ratio: 2.9 })).toBe("repetition");
    expect(segmentRisk({ start: 0, end: 2, text: "Shop the kit now.", avg_logprob: -0.3, compression_ratio: 1.4 })).toBeNull();
  });
  it("a hint repeated back as a list is an echo; the same names in a sentence are speech", () => {
    const hint = ["Brightco", "X9 Colour Corrector", "Whitening Strips"];
    expect(echoesHint("Brightco, X9 Colour Corrector, Whitening Strips", hint)).toBe(true);
    expect(echoesHint("Introducing the Brightco X9 Colour Corrector.", hint)).toBe(false);
    expect(echoesHint("Brightco, the brand.", hint)).toBe(false);
  });
  it("only proper names are sent as a hint, never categories or descriptions", () => {
    expect(spellingHint(["Signal (ad creative intelligence tool)", "Outlier (competitive content intelligence tool)", "Social media marketing tools", "ad creative intelligence", "Brightco X9"])).toEqual(["Signal", "Outlier", "Brightco X9"]);
  });
  it("screens segments and keeps the rest in order", () => {
    const { kept, uncertain } = screenSegments([{ start: 0, end: 2, text: "Hi." }, { start: 2, end: 30, text: "Garden furniture, outdoor lighting" }, { start: 30, end: 33, text: "That's the result after one use." }]);
    expect(kept.map((k) => k.start)).toEqual([0, 30]);
    expect(uncertain).toEqual([{ start: 2, end: 30, reason: "too_sparse" }]);
  });
  it("a quotation of unconfirmed speech is recognised in a recommendation, and unrelated text is not", () => {
    const u = ["Social media marketing tools, Ad creative intelligence"];
    expect(quotesUnconfirmed("Segment 0:50 ('Social media marketing tools, Ad creative…') reads as unrelated.", u)).toBe(true);
    expect(quotesUnconfirmed("Add captions for the marketing claim.", u)).toBe(false);
  });
});
