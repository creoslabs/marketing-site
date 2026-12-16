// @vitest-environment node
// Regression suite for the 16 December 2026 audit (SIG-001 to SIG-011), written against functions that existed before the fix, so each
// test can be run against the earlier code to show it failing there (the before/after record is in docs/signal-audit-2026-12-16.md).
// Fixtures are derived from the audited reports and sanitised: brand, product and domain names are replaced; the sentence structure that
// broke is kept exactly.
import { describe, expect, it } from "vitest";
import type { Recommendation } from "@/app/signal/presentation";
import { humaniseRefs, intentsOf, refineRecommendations, shortTitle } from "./rec-refine";
import { renderFigmaReportHtml } from "./report-html-figma";
import type { ReportModel } from "./report-data";
import { specificMeasured, transcriptOf } from "./v3/view";

let n = 0;
function rec(title: string, text: string, over: Partial<Recommendation> = {}): Recommendation {
  n++;
  return {
    id: `a${n}`, type: "scored", kind: "edit", title, priority: "medium", timestamps: [], frameT: null, primaryTimestamps: [], supportingTimestamps: [],
    summary: "", issue: "", actions: [{ id: `aa${n}`, text, timestamps: [], criteria: [], source: "model" }], edit: text, benefit: "",
    criteria: ["Message clarity"], criteriaRaw: ["Message clarity"], evidence: ["ai"], evidenceRefs: [], placements: [], objective: null, review: [], ...over,
  } as Recommendation;
}
type Status = "strong" | "opportunity" | "weak";
const ctx = (statuses: Record<string, Status> = {}, over: Record<string, unknown> = {}) => ({
  assessment: { platform: "x", objective: "general", technical: [], strategic: Object.entries(statuses).map(([name, status]) => ({ kind: "strategic", name, status, tier: 2, evidence: "", category: "Message", source: "ai", weight: 1 })), evidence: {} } as never,
  corpus: "",
  ...over,
});
const STRONG_NOTE = /already assessed as strong/;
// Independent of the code under test: a title or sentence that stops on a word that needs something after it.
const DANGLING = /\b(?:through|per|to|of|for|with|the|a|an|and|or|than|fewer|as|from|into|via)\.?$/i;

// ---------------------------------------------------------------------------------------------------------------------------------------
describe("SIG-001 transcription contamination", () => {
  // The audited corn video: the brand profile's categories, sent to Whisper as a hint, written back as a 28-second "line" over music.
  const echoed = "Ssocial media marketing tools, Ad creative intelligence, Competitive content intelligence";
  const stored = { speech: { status: "transcribed", model: "whisper-large-v3", language: "en", segments: [
    { start: 0.4, end: 3.2, text: "Okay so today I'm testing these strips on a corn cob." },
    { start: 44.0, end: 49.6, text: "Yeah, just what I thought, the formula works. Let me explain how it works." },
    { start: 50.0, end: 78.3, text: echoed },
  ] } };

  it("keeps a long, sparse segment over music out of the transcript every surface reads, and says which stretch it was", () => {
    const t = transcriptOf(stored);
    expect(t.segments.map((s) => s.text)).not.toContain(echoed);
    expect(t.segments).toHaveLength(2);
    expect(t.note).toMatch(/0:50/);
  });
  it("withholds a recommendation founded on that segment", () => {
    const r = rec("Remove the whitening strip demonstration", "From 0:50 onward, ensure the audio track continues narration relevant to the whitening strip demonstration rather than switching to unrelated phrases.", { issue: `Segment 0:50 ('${echoed}') reads as unrelated audio.`, evidenceRefs: [{ evidence: `Said at 0:50: “${echoed}”` }] as never });
    const out = refineRecommendations([r], ctx({}, { uncertainSpeech: [echoed] })).recs;
    expect(out.map((x) => x.title).join(" | ")).not.toMatch(/whitening strip/i);
    expect(JSON.stringify(out)).not.toMatch(/media marketing tools/i);
  });
  it("drops only the evidence line quoting it from a recommendation that stands on other evidence", () => {
    const r = rec("Add captions to the spoken lines", "Add captions to the spoken lines so a muted viewer can follow.", { evidenceRefs: [{ evidence: `Said at 0:50: “${echoed}”` }, { evidence: "Said at 0:44: “Let me explain how it works.”" }] as never });
    const out = refineRecommendations([r], ctx({}, { uncertainSpeech: [echoed] })).recs;
    expect(out).toHaveLength(1);
    expect(out[0].evidenceRefs.map((e) => e.evidence).join(" ")).not.toMatch(/marketing tools/);
    expect(out[0].evidenceRefs.map((e) => e.evidence).join(" ")).toMatch(/explain how it works/);
  });
  it("a silent file has no transcript and nothing to quote", () => {
    expect(transcriptOf({ speech: { status: "no_speech", model: "whisper-large-v3" } }).segments).toHaveLength(0);
    expect(transcriptOf({ speech: { status: "not_measured", reason: "The file has no audible sound to transcribe." } }).segments).toHaveLength(0);
  });
  it("music-only audio written as a looping phrase is not speech", () => {
    const t = transcriptOf({ speech: { status: "transcribed", model: "w", language: "en", segments: [{ start: 2, end: 9, text: "Thank you so much. Thank you so much. Thank you so much." }] } });
    expect(t.segments).toHaveLength(0);
  });
  it("real speech that names the brand and its product is kept (no false positive)", () => {
    const t = transcriptOf({ speech: { status: "transcribed", model: "w", language: "en", segments: [{ start: 1, end: 4.5, text: "Introducing the Brightco X9 colour corrector serum." }, { start: 4.6, end: 7.4, text: "It works in one use, and it's enamel safe." }] } });
    expect(t.segments).toHaveLength(2);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------------
describe("SIG-002 one classification, never an optional note on a scored weakness", () => {
  it("a material weakness merged with a near-identical optional refinement carries no 'already assessed as strong' note", () => {
    const text = "Rework the bottom of the frame: move key content up out of the bottom interface margin and add a short call to action above it.";
    const weak = rec("Add a call to action above the bottom safe zone", text, { criteria: ["CTA and objective alignment"], criteriaRaw: ["CTA and objective alignment"], findingClass: "strategic", priority: "high" });
    const strong = rec("Add a call to action above the bottom safe zone", text, { criteria: ["Text presentation and legibility"], criteriaRaw: ["Text presentation and legibility"] });
    const out = refineRecommendations([weak, strong], ctx({ "CTA and objective alignment": "weak", "Text presentation and legibility": "strong" })).recs;
    expect(out).toHaveLength(1);
    expect(out[0].optional).toBe(false);
    expect((out[0].notes ?? []).join(" ")).not.toMatch(STRONG_NOTE);
  });
  it("the mouthwash layout merge: a CTA weakness folded with optional safe-zone clean-up stays a weakness, with no optional note", () => {
    const adder = rec("Add a call to action", "Add a short call to action such as 'Shop now' near the bottom of the frame.", { criteria: ["CTA and objective alignment"], criteriaRaw: ["CTA and objective alignment"], findingClass: "strategic", priority: "high" });
    const clearer = rec("Keep the bottom clear", "Move the survey disclaimer inside the safe zone, clear of the interface at the bottom.", { criteria: ["Credibility and persuasion"], criteriaRaw: ["Credibility and persuasion"] });
    const out = refineRecommendations([adder, clearer], ctx({ "CTA and objective alignment": "weak", "Credibility and persuasion": "strong" })).recs;
    const lead = out.find((r) => /call to action/i.test(r.title))!;
    expect(lead.optional).toBe(false);
    expect((lead.notes ?? []).join(" ")).not.toMatch(STRONG_NOTE);
  });
  it("zero score: a weak check is a material weakness", () => {
    const [r] = refineRecommendations([rec("State the offer", "State the offer on screen in the first three seconds.", { findingClass: "strategic" })], ctx({ "Message clarity": "weak" })).recs;
    expect(r.optional).toBe(false);
    expect(r.tier).toBe(2);
    expect((r.notes ?? []).join(" ")).not.toMatch(STRONG_NOTE);
  });
  it("partial score: an opportunity is not optional", () => {
    const [r] = refineRecommendations([rec("State the offer", "State the offer on screen in the first three seconds.")], ctx({ "Message clarity": "opportunity" })).recs;
    expect(r.optional).toBe(false);
  });
  it("strong score: a refinement, and only then the 'already assessed as strong' note", () => {
    const [r] = refineRecommendations([rec("State the offer", "State the offer on screen in the first three seconds.")], ctx({ "Message clarity": "strong" })).recs;
    expect(r.optional).toBe(true);
    expect((r.notes ?? []).join(" ")).toMatch(STRONG_NOTE);
  });
  it("a failed measured check inside a category rated strong is not an optional refinement", () => {
    const [r] = refineRecommendations([rec("State the main message earlier", "The main message first appears at 0:36. State it in the opening seconds.", { id: "v3-m-opening_window-message_timing", failedCheck: true, criteria: ["Opening window"], criteriaRaw: ["Opening window"] } as never)], ctx({ "Opening window": "strong" })).recs;
    expect(r.optional).toBe(false);
    expect((r.notes ?? []).join(" ")).not.toMatch(STRONG_NOTE);
  });
  it("mixed checks, one weak: not optional", () => {
    const [r] = refineRecommendations([rec("State the offer", "State the offer on screen in the first three seconds.", { criteria: ["Message clarity", "Value proposition"], criteriaRaw: ["Message clarity", "Value proposition"] })], ctx({ "Message clarity": "strong", "Value proposition": "weak" })).recs;
    expect(r.optional).toBe(false);
  });
  it("missing data (no scoring check): optional, never described as 'already assessed as strong'", () => {
    const [r] = refineRecommendations([rec("Test a second hook", "Test a second opening line that names the problem.", { type: "refinement", criteria: [], criteriaRaw: [] })], ctx()).recs;
    expect(r.optional).toBe(true);
    expect((r.notes ?? []).join(" ")).not.toMatch(STRONG_NOTE);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------------
describe("SIG-003 the edit moves the element the evidence measured", () => {
  const base = { id: "m-framing_safe_zones-safe_zone", title: "Move key content inside the safe zone", edit: "Move the affected text, logo or product inward so it sits inside the placement's safe zone; the evidence names the tightest moment and edge." };
  it("the audited case: a disclaimer measured, a caption in the same frame", () => {
    const s = specificMeasured({ ...base, problem: "The disclaimer “Money back guarantee based on satisfaction & covers product price only. T&Cs apply only at brightco.example” sits 77px from the bottom at 1:15, inside the 677px Meta Stories keeps clear there (16 of 16 sampled frames are affected).", evidence: ["On-screen text at 1:15: “it actually makes.”", "Frame at 1:15: Overhead shot of the kit."], timestamps: [75], placements: ["Facebook & Instagram Stories", "Facebook & Instagram Reels", "TikTok"] });
    expect(`${s?.title} ${s?.edit}`).not.toMatch(/it actually makes/);
    expect(s?.title).toMatch(/disclaimer/i);
    expect(s?.edit).toMatch(/^Move the disclaimer “Money back guarantee/);
  });
  it("with no element named and two texts in the frame, no quotation is picked", () => {
    const s = specificMeasured({ ...base, problem: "Closest key content is 3% from the bottom", evidence: ["On-screen text at 0:20: “Shop the kit”", "On-screen text at 0:20: “Results may vary”"], timestamps: [20], placements: ["TikTok"] });
    expect(s?.title).not.toMatch(/“/);
    expect(s?.edit).not.toMatch(/Shop the kit|Results may vary/);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------------
describe("SIG-004 a title never asks for the opposite of its instruction", () => {
  const out = (title: string, text: string) => refineRecommendations([rec(title, text)], ctx()).recs[0]?.title ?? "";
  it("'whitening strip demonstration' is a product, not an instruction to remove anything", () => {
    expect(intentsOf("Ensure the audio continues narration relevant to the whitening strip demonstration rather than switching to unrelated phrases.").map((i) => i.dir)).not.toContain("remove");
    expect(out("", "From 0:50 onward, ensure the audio track continues narration relevant to the whitening strip demonstration rather than switching to unrelated phrases.")).not.toMatch(/^Remove/);
  });
  const PAIRS: [string, string, RegExp][] = [
    ["Remove the disclaimer", "Keep the disclaimer exactly as it is, and increase its contrast so it reads on a phone.", /^Remove/],
    ["Add a logo end card", "Remove the logo end card so the reveal is the last shot.", /^Add/],
    ["Make the logo larger", "Reduce the logo so it no longer covers the product.", /larger/],
    ["Bring the offer in earlier", "Delay the offer until after the demonstration lands.", /earlier/],
    ["Shorten the reveal", "Extend the reveal by a second so the result can be seen.", /^Shorten/],
    ["Delete the testimonial", "Move the testimonial to the end, after the product shot.", /^Delete/],
  ];
  for (const [title, text, bad] of PAIRS) it(`'${title}' over '${text.slice(0, 40)}…'`, () => expect(out(title, text)).not.toMatch(bad));
});

// ---------------------------------------------------------------------------------------------------------------------------------------
describe("SIG-005 complete headings and evidence", () => {
  const out = (title: string, text: string) => refineRecommendations([rec(title, text)], ctx()).recs[0]?.title ?? "";
  const CASES: [string, string, string][] = [
    ["A (captions through a range)", "Add captions", "Add burned-in captions for the spoken lines from 0:06 through 0:22 (the claim, the benefit, and the 'get it right now with the link' call to action) so a muted viewer can follow the full message and the ask."],
    ["B (comparative cut at a comma)", "", "Between 0:03 and 0:09, tighten the abstract animation sequence to fewer, more visually distinct cards so the claim moves faster into the presenter's explanation that begins at 0:09."],
    ["C (broken noun phrase)", "", "Repeat a short version of the dual active/ABC+ claim from 0:35 as on-screen text earlier in the video (for example during the 30-minute wait segment around 0:13) to reinforce the benefit before the end."],
    ["captions through a bare range", "Add captions", "Add burned-in captions through 0:00-0:40 repeating the spoken instructions and the dual active/ABC+ claim exactly as said, so a muted viewer can follow the demonstration and the product claim."],
    ["pair with nothing", "Pair the existing headline", "At 0:00, consider pairing the existing headline with the specific before/after claim shown later to sharpen the curiosity earlier."],
  ];
  for (const [name, title, text] of CASES) {
    it(name, () => {
      const t = out(title, text);
      expect(t).not.toMatch(DANGLING);
      expect(t).not.toMatch(/\bthe (?:as|to|of|for|from)\b/i);
      expect(t).not.toBe("Pair the existing headline");
      // A connective left where a moment was removed, anywhere in the title ("captions through repeating").
      expect(t).not.toMatch(/\b(?:through|from|between|until)\s+(?![\d])(?:repeating|so|the|and|to)\b/i);
      expect(t.split(" ").length).toBeGreaterThanOrEqual(3);
    });
  }
  it("C keeps the product claim it names", () => expect(out("", CASES[2][2])).toMatch(/claim/));
  it("D: a reference list removed from an evidence sentence takes its 'per' with it", () => {
    expect(humaniseRefs("At 0:11 the disclaimer 'This portion of the video has been digitally created.' is shown at low contrast against the dark background, per (F@11, T@11#2).")).toBe("At 0:11 the disclaimer 'This portion of the video has been digitally created.' is shown at low contrast against the dark background.");
  });
  it("a range in a title is removed whole", () => {
    expect(shortTitle("Add burned-in captions for the spoken lines from 0:06 through 0:22 so a muted viewer can follow")).not.toMatch(DANGLING);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------------
describe("SIG-006 one problem, one recommendation", () => {
  const P3 = ["Facebook & Instagram Stories", "Facebook & Instagram Reels", "TikTok"] as never;
  const pacing = () => [
    rec("Trim or vary the visuals", "Trim or vary the visuals between 0:12 and 0:31 (e.g. add a quick cutaway or progress indicator) so the waiting period doesn't feel as static.", { criteria: ["Pacing and duration suitability"], criteriaRaw: ["Pacing and duration suitability"], placements: P3, timestamps: [13], findingClass: "execution" }),
    rec("Shorten or add quick visual variation to the segment", "Shorten or add quick visual variation to the 0:12-0:31 segment to better match the faster browsing rhythm typical of the TikTok feed.", { criteria: ["Platform-native execution"], criteriaRaw: ["Platform-native execution"], placements: ["TikTok"] as never, timestamps: [13], findingClass: "execution" }),
    rec("Add a quick visual cutaway or on-screen timer", "Add a quick visual cutaway or on-screen timer during 0:12-0:31 to keep the Reels viewer's attention without changing the demonstration concept.", { criteria: ["Platform-native execution"], criteriaRaw: ["Platform-native execution"], placements: ["Facebook & Instagram Reels"] as never, timestamps: [13], findingClass: "execution" }),
    rec("Trim the repeated prop shots", "Trim the repeated prop shots between 0:12 and 0:31 so the narrative moves more directly from application to the reveal at 0:36.", { criteria: ["Narrative"], criteriaRaw: ["Narrative"], timestamps: [13] }),
  ];
  const statuses = { "Pacing and duration suitability": "opportunity", "Platform-native execution": "opportunity", Narrative: "strong" } as Record<string, Status>;
  it("the four edits to the 0:12-0:31 demonstration become one, keeping the placement guidance", () => {
    const out = refineRecommendations(pacing(), ctx(statuses)).recs;
    const about = out.filter((r) => /0:12/.test(r.edit) || r.timestamps.includes(13));
    expect(about).toHaveLength(1);
    const edit = about[0].edit;
    expect(edit).toMatch(/For TikTok:/);
    expect(edit).toMatch(/For Meta Reels:/);
    expect(about[0].optional).toBe(false);
    expect(new Set(about[0].criteriaRaw)).toEqual(new Set(["Pacing and duration suitability", "Platform-native execution", "Narrative"]));
  });
  it("the two 'claim earlier' refinements become one", () => {
    const a = rec("Move a short version of the dual active/ABC+ claim earlier", "Move a short version of the dual active/ABC+ claim earlier, for example restating it briefly around 0:13-0:18 alongside the 'do these work' question, so the core message is reinforced earlier as well as at 0:35.", { type: "refinement", criteria: [], criteriaRaw: [], timestamps: [13] });
    const b = rec("Bring the as on-screen text in earlier", "Repeat a short version of the dual active/ABC+ claim from 0:35 as on-screen text earlier in the video (for example during the 30-minute wait segment around 0:13) to reinforce the benefit before the end.", { type: "refinement", criteria: [], criteriaRaw: [], timestamps: [34] });
    expect(refineRecommendations([a, b], ctx()).recs).toHaveLength(1);
  });
  it("distinct edits at the same moment stay separate", () => {
    const trim = pacing()[0];
    const captions = rec("Add captions", "Between 0:12 and 0:31, add captions for the spoken instructions so muted viewers can follow.", { criteria: ["Sound-on and sound-off experience"], criteriaRaw: ["Sound-on and sound-off experience"], timestamps: [13], placements: P3 });
    expect(refineRecommendations([trim, captions], ctx({ "Pacing and duration suitability": "opportunity", "Sound-on and sound-off experience": "weak" })).recs).toHaveLength(2);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------------
describe("SIG-008 no 'Top 100%' in the PDF", () => {
  const model = (comparison: unknown) => ({
    title: "Fixture", brand: { showSignal: true, logoDataUrl: null, displayName: "Signal", clientName: null },
    exec: { readiness: 41, tier: "Major revision", assessment: "x.", strengths: [], priorities: [] }, platforms: [], recs: [], bars: [], frames: [], hero: null, slides: [], cover: null,
    file: { kind: "video", platforms: "TikTok", summaryLine: "Video", objective: "Sales" }, specsVerifiedOn: "2026-12-07", comparison, fixChanges: [], techByPlatform: [],
  }) as unknown as ReportModel;
  it("the lowest of five comparable videos is not described as 'Top 100%' or 'readier than 0%'", () => {
    const html = renderFigmaReportHtml(model({ median: 66, percentile: 0, peers: 4 }));
    expect(html).not.toMatch(/Top 100%|Readier than 0%/);
  });
});
