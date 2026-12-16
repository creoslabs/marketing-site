import { describe, expect, it, vi } from "vitest";
import type { Recommendation } from "@/app/signal/presentation";
import { humaniseRefs, isGoodTitle, refineRecommendations } from "./rec-refine";
import { completeQuotes, quoteText } from "./editorial";

// Regressions from the commercial-readiness audit of 2026-12-16 (second pass). Each input has the shape of a defect reproduced on the
// live reports; the wording is generic, and no analysis, report id or workspace appears in the code under test.
let n = 0;
function rec(title: string, text: string, over: Partial<Recommendation> = {}): Recommendation {
  n++;
  return {
    id: `q${n}`, type: "scored", kind: "edit", title, priority: "medium", timestamps: [], frameT: null, primaryTimestamps: [], supportingTimestamps: [],
    summary: "", issue: "", actions: [{ id: `qa${n}`, text, timestamps: [], criteria: [], source: "model" }], edit: text, benefit: "",
    criteria: ["Credibility and persuasion"], criteriaRaw: ["Credibility and persuasion"], evidence: ["ai"], evidenceRefs: [], placements: [], objective: null, review: [], ...over,
  };
}
const ctx = (corpus = "", over: Record<string, unknown> = {}) => ({ assessment: { platform: "x", objective: "general", technical: [], strategic: [], evidence: {} } as never, corpus, ...over });
const all = (r: Recommendation) => [r.title, r.issue, r.summary, r.edit, r.benefit, ...r.actions.map((a) => a.text), ...(r.notes ?? [])].join(" ");
// What a customer may never read: the refine step's own record of what it changed.
const REPAIR_LANGUAGE = /original suggestion|would have (?:reduced|made)|was replaced|Combined with (?:a|another)|Several suggestions competed|was left out|has been corrected|the model assumed/i;

describe("a recommendation never criticises a claim the creative does not make (fruit: 'Support the statistic with its source')", () => {
  const spoken = "This unique formula is the reason why we've seen this work in chair and grown so popular for those at home. Right now, it's our only whitening product that actually guarantees results or you can get your money back.";
  it("drops an instruction that only adds a statistic the creative never states, rather than turning it into a 'support the statistic' task", () => {
    const r = rec("Add a popularity statistic", "Add an on-screen statistic (e.g. a percentage of customers who saw results) to back up the popularity claim.", { priority: "high", evidenceRefs: [{ evidence: `Said at 59.6s: “${spoken.slice(0, 110)}”` }] as never });
    const out = refineRecommendations([r], ctx(spoken)).recs;
    expect(out.map((x) => x.title).join(" | ")).not.toMatch(/statistic/i);
    expect(out.map(all).join(" ")).not.toMatch(/verified statistic/i);
  });
  it("keeps an instruction about a statistic the creative does make, asking for its source", () => {
    const r = rec("Source the 92% figure", "Add the source of the 92% of users saw whiter teeth statistic on screen.");
    const out = refineRecommendations([r], ctx("92% of users saw whiter teeth*")).recs;
    expect(out).toHaveLength(1);
  });
  it("keeps the rest of a recommendation when only one of its instructions adds the claim", () => {
    const r = rec("Strengthen the proof", "Hold the result close-up for two seconds longer.", { actions: [{ id: "x1", text: "Hold the result close-up for two seconds longer.", timestamps: [], criteria: [], source: "model" }, { id: "x2", text: "Add an on-screen statistic about how many customers saw results.", timestamps: [], criteria: [], source: "model" }] });
    const out = refineRecommendations([r], ctx(spoken)).recs;
    expect(out).toHaveLength(1);
    expect(out[0].edit).toMatch(/Hold the result close-up/);
    expect(out[0].edit).not.toMatch(/statistic/i);
  });
});

describe("customers never read the refine step's repair notes", () => {
  it("keeps internal notes out of every recommendation, and keeps the reason an item is optional", () => {
    const recs = [
      rec("Add a statistic", "Add an on-screen statistic about customer results."),
      rec("Shrink the disclaimer", "Make the 'results may vary' disclaimer smaller so it does not distract.", { criteria: ["Text presentation and legibility"], criteriaRaw: ["Text presentation and legibility"] }),
    ];
    const out = refineRecommendations(recs, ctx("results may vary")).recs;
    for (const r of out) for (const note of r.notes ?? []) expect(note).not.toMatch(REPAIR_LANGUAGE);
  });
});

describe("a stated absence never contradicts the recommendation's own evidence (dentist: 'no supporting visual (e.g. clinical setting…)')", () => {
  it("removes an example of what is missing when the recorded evidence shows it", () => {
    const issue = "The claim 'tried and tested in clinic' at 0:45-0:48 is stated verbally with no supporting visual (e.g. clinical setting, trial data, before/after chart) beyond the dentist's own word.";
    const r = rec("Source the existing research reference", "If supporting research is available, identify the test method or source alongside the existing research reference.", {
      issue, summary: issue, type: "refinement", optional: true,
      evidenceRefs: [{ evidence: "Frame at 0:48: Dentist standing in clinic holding the product next to a seated patient." }] as never,
    });
    const out = refineRecommendations([r], ctx("These are the only purple strips I've tried and tested in clinic.")).recs[0];
    for (const t of [out.issue, out.summary]) {
      expect(t).not.toMatch(/clinical setting/i);
      expect(t).toMatch(/trial data/);
    }
  });
  it("never takes out an example that the evidence only resembles (live re-check: 'trial data' lost to 'tried')", () => {
    const issue = "The claim is stated verbally with no supporting visual (e.g. clinical setting, trial data, before/after chart) beyond the dentist's own word.";
    const r = rec("Identify the test behind the claim", "If supporting research is available, identify the test method or source alongside the existing research reference.", {
      issue, summary: issue, type: "refinement", optional: true,
      evidenceRefs: [{ evidence: "Frame at 0:48: Dentist standing in clinic holding the product." }, { evidence: "Said at 45.3s: “These are the only purple strips I've tried and tested in clinic.”" }] as never,
    });
    const out = refineRecommendations([r], ctx("These are the only purple strips I've tried and tested in clinic.")).recs[0];
    expect(out.issue).toMatch(/\(e\.g\. trial data, before\/after chart\)/);
  });
});

describe("a stated range covers the moments the same instruction points to (video70: 'Between 0:47 and 0:56 … the shot at 0:57')", () => {
  it("widens the range to a cited moment just outside it", () => {
    const text = "Between 0:47 and 0:56, hold at least two of the shots (e.g., the price card at 0:49 and the warehouse shot at 0:57) for an extra beat each.";
    const r = refineRecommendations([rec("Hold at least two of the shots", text, { criteria: ["Pacing and duration suitability"], criteriaRaw: ["Pacing and duration suitability"], timestamps: [47, 49, 57] })], ctx("", { durationSeconds: 60 })).recs[0];
    expect(r.edit).toMatch(/Between 0:47 and 0:57\b/);
  });
  it("leaves a moment well outside the range alone", () => {
    const text = "Between 0:10 and 0:14, hold the reveal, as the closing shot at 0:40 already does.";
    const r = refineRecommendations([rec("Hold the reveal", text, { criteria: ["Pacing and duration suitability"], criteriaRaw: ["Pacing and duration suitability"], timestamps: [10, 40] })], ctx("", { durationSeconds: 60 })).recs[0];
    expect(r.edit).toMatch(/Between 0:10 and 0:14\b/);
  });
});

describe("a heading stands on its own (mouthwash: 'Use that instead while keeping full and clear source attribution')", () => {
  it("never starts with a verb whose object points back to a clause the heading dropped", () => {
    const text = "If a more directly oral-health-relevant source or survey is available, consider using that instead while keeping full and clear source attribution; otherwise leave the existing citation exactly as written.";
    const t = refineRecommendations([rec("Use that instead while keeping full and clear source attribution", text, { type: "refinement", optional: true })], ctx("*Based on a 2025 survey of 2,000 Americans.")).recs[0].title;
    expect(t).not.toMatch(/\b(?:that|this|it|them) instead\b|^(?:Use|Make|Do|Fix|Change) (?:that|this|it)\b/i);
    expect(isGoodTitle(t)).toBe(true);
  });
  it("rejects headings that depend on context the reader does not have", () => {
    for (const t of ["Use that instead", "Make this clearer", "Fix the issue above", "Change it accordingly", "Address this problem"]) expect(isGoodTitle(t), t).toBe(false);
  });
});

describe("evidence references on a still image name the text, not a video time (static66: 'the on-screen text at 0:00-#7')", () => {
  it("reads a range of text blocks as one reference, with no time on a still and no left-over '#7'", () => {
    const still = humaniseRefs("The amount of small static text (T@0#1-#7) requires lingering to read.", [], { still: true });
    expect(still).not.toMatch(/0:00|#\d|T@/);
    expect(still).toMatch(/on-screen text/);
    const video = humaniseRefs("The caption T@3#1-#4 crowds the frame.", []);
    expect(video).not.toMatch(/#\d|T@/);
    expect(video).toMatch(/0:03/);
  });
  it("gives a single text or frame reference on a still no time", () => {
    expect(humaniseRefs("See T@0#2 and F@0.", [], { still: true })).not.toMatch(/0:00/);
  });
});

describe("quotations are complete or visibly shortened, never cut mid-word (mouthwash: '…survey of 2,000 America')", () => {
  const source = "*Based on a 2025 survey of 2,000 Americans by Affordable Dentures & Implants.";
  it("completes a quotation that was cut from a longer recorded text", () => {
    expect(completeQuotes("The disclaimer “*Based on a 2025 survey of 2,000 America” sits 19px from the bottom.", [source])).toBe(`The disclaimer “${source}” sits 19px from the bottom.`);
    expect(completeQuotes("The subtitle “Apply it to your toothpaste or mouth tra”, as recorded.", ["Apply it to your toothpaste or mouth tray before use."])).toMatch(/“Apply it to your toothpaste or mouth tray before use\.”/);
  });
  it("leaves a complete quotation, and one with no recorded source, alone", () => {
    expect(completeQuotes("The line “Shop now” is clear.", ["Shop now"])).toBe("The line “Shop now” is clear.");
    expect(completeQuotes("The line “Shop no” is clear.", [])).toBe("The line “Shop no” is clear.");
  });
  it("shortens a long quotation at a word boundary with an ellipsis, and never mid-word", () => {
    const long = "Use as directed. Results may vary. Contains hydrogen peroxide at the maximum concentration permitted for over-the-counter whitening products.";
    const q = quoteText(long, 60);
    expect(q.endsWith("…")).toBe(true);
    expect(long.startsWith(q.slice(0, -1).trimEnd())).toBe(true);
    expect(long.charAt(q.slice(0, -1).trimEnd().length)).toMatch(/[\s.,;:]/);
    expect(quoteText("Shop now", 60)).toBe("Shop now");
  });
});

describe("a report's stored text is repaired where every surface reads it (the display step shared by the page, share page and PDF)", () => {
  it("completes a stored quotation from the recorded on-screen text, and never sends that text to the browser", async () => {
    vi.mock("server-only", () => ({}));
    const { v3VideoFixture } = await import("@/app/qa/report/fixture");
    const full = "*Based on a 2025 survey of 2,000 Americans by Affordable Dentures & Implants.";
    const d = v3VideoFixture({
      adjust: (raw) => {
        raw.recordedText = [full];
        const v3 = raw.v3 as { assessment: { placements: { platform: { observation?: string }[] }[] } };
        v3.assessment.placements[0].platform[0].observation = "The disclaimer “*Based on a 2025 survey of 2,000 America” sits 19px from the bottom.";
      },
    });
    const obs = d.v3?.assessment.placements[0].platform[0] as { observation?: string };
    expect(obs.observation).toBe(`The disclaimer “${full}” sits 19px from the bottom.`);
    expect(JSON.stringify(d)).not.toMatch(/2,000 America”/);
    expect((d as unknown as Record<string, unknown>).recordedText).toBeUndefined();
  });
});

describe("unavailable evidence is never a failed check (fruit: a length guideline filed under 'Pacing … not assessed')", () => {
  it("files no recommendation under a check the report shows as not assessed when the frames could not be read", async () => {
    const { v3VideoFixture } = await import("@/app/qa/report/fixture");
    const d = v3VideoFixture({ visualsRead: false });
    const unassessed = new Set(d.assessments.flatMap((a) => a.strategic.filter((x) => /^Not assessed/.test(x.evidence ?? "")).map((x) => x.name)));
    expect(unassessed.size).toBeGreaterThan(0);
    for (const r of d.recommendations) for (const c of [...r.criteria, ...r.criteriaRaw]) expect(unassessed.has(c), `${r.title}: ${c}`).toBe(false);
  });
});

describe("generated counts agree with their verb (PDF: 'The other 1 placement are previewed in the report.')", () => {
  it("says 'placement is' for one, 'placements are' for more, and nothing for none", async () => {
    const { othersPreviewed } = await import("./report-html-figma");
    expect(othersPreviewed(0)).toBe("");
    expect(othersPreviewed(1)).toBe(" The other placement is previewed in the report.");
    expect(othersPreviewed(2)).toBe(" The other 2 placements are previewed in the report.");
  });
});

describe("the PDF's priority step never prints the change's own paragraph again (audit: 'What to change first' repeated change 01)", () => {
  it("points to the change instead of repeating a one-sentence edit", async () => {
    const { stepSummary } = await import("./report-html-figma");
    const r = { title: "Hold the closing offer on screen", summary: "", edit: "Hold the closing offer and call to action on screen for at least three seconds." };
    expect(stepSummary(r, false, "01")).toBe("See change 01.");
    expect(stepSummary(r, true, "01")).toBe("See change 01.");
  });
  it("keeps a short reason when it is an excerpt that the change does not repeat word for word", async () => {
    const { stepSummary } = await import("./report-html-figma");
    const r = { title: "Hold the closing offer on screen", summary: "The offer leaves before it can be read. Viewers who pause at the end see only the logo.", edit: "Hold the offer card for three seconds." };
    expect(stepSummary(r, true, "02")).toBe("The offer leaves before it can be read. See change 02.");
    // A one-sentence summary is printed in full under the change when evidence is included, so it is not repeated above it.
    expect(stepSummary({ ...r, summary: "The offer leaves before it can be read." }, true, "02")).toBe("See change 02.");
    expect(stepSummary({ ...r, summary: "The offer leaves before it can be read." }, false, "02")).toBe("The offer leaves before it can be read. See change 02.");
  });
});

describe("a quotation is never split into two sentences (PDF step: 'The disclaimer “*Based on … Implants. See change 01.')", () => {
  it("keeps a quoted disclaimer inside its sentence", async () => {
    const { sentencesOf } = await import("./editorial");
    const t = "The disclaimer “*Based on a 2025 survey of 2,000 Americans by Affordable Dentures & Implants. Results may vary.” sits 19px from the bottom. Move it up.";
    expect(sentencesOf(t)).toEqual(["The disclaimer “*Based on a 2025 survey of 2,000 Americans by Affordable Dentures & Implants. Results may vary.” sits 19px from the bottom.", "Move it up."]);
  });
});

describe("the library and the report decide an analysis's status the same way", () => {
  it("reads the same facts from the stored metadata as the library reads from its columns, in every state", async () => {
    const { eligibilityFactsFromMeta, eligibilityFactsFromRow, resolveEligibility } = await import("./completeness");
    // The library's columns are JSON paths into analysis_meta (completeness.ts ELIGIBILITY_META_COLUMNS); built here the same way.
    const asRow = (status: string, methodology: string, meta: Record<string, unknown>) => {
      const m = meta as { completeness?: unknown; v3?: { methodologyVersion?: unknown; coverage?: unknown; strategyScore?: unknown; understanding?: { offeringLabel?: unknown } }; v3Evidence?: { format?: unknown; frames?: { t?: unknown }[]; problem?: unknown } };
      const t = m.v3Evidence?.frames?.[0]?.t;
      return { status, methodology_version: methodology, completeness: m.completeness, v3Version: m.v3?.methodologyVersion, v3Coverage: m.v3?.coverage, v3StrategyScore: m.v3?.strategyScore, v3Offering: m.v3?.understanding?.offeringLabel, v3EvidenceFormat: m.v3Evidence?.format, v3FirstFrame: t === undefined || t === null ? null : String(t), v3EvidenceProblem: m.v3Evidence?.problem };
    };
    const v3 = (over: Record<string, unknown> = {}) => ({ v3: { methodologyVersion: "3.0.2", coverage: 0.9, strategyScore: 70, understanding: { offeringLabel: "whitening strips" } }, v3Evidence: { format: "static", frames: [{ t: 0 }] }, ...over });
    const cases: [string, string, string, Record<string, unknown>][] = [
      ["scored", "done", "3.0.2", v3()],
      ["score of zero", "done", "3.0.2", v3({ v3: { methodologyVersion: "3.0.2", coverage: 0.9, strategyScore: 0, understanding: { offeringLabel: "x" } } })],
      ["frames unread", "done", "3.0.2", v3({ v3Evidence: { format: "video", frames: [], problem: "no_frames" } })],
      ["first frame without a time", "done", "3.0.2", v3({ v3Evidence: { format: "static", frames: [{}] } })],
      ["processing", "processing", "3.0.2", v3()],
      ["failed run", "failed", "3.0.2", v3()],
      ["legacy", "done", "2.5.0", {}],
    ];
    for (const [name, status, method, meta] of cases) {
      const fromMeta = resolveEligibility(eligibilityFactsFromMeta({ status, methodology_version: method, analysis_meta: meta }));
      const fromRow = resolveEligibility(eligibilityFactsFromRow(asRow(status, method, meta)));
      expect(fromMeta, name).toEqual(fromRow);
    }
    expect(resolveEligibility(eligibilityFactsFromMeta({ status: "processing", methodology_version: "3.0.2", analysis_meta: v3() })).state).toBe("processing");
  });
});

describe("a still image's recorded evidence names the image, not a video time (live re-check: 'Frame at 0:00: A dark background image…')", () => {
  it("reads the picture's evidence lines without a time on a still, and leaves a video's alone", async () => {
    const { stillWording } = await import("@/app/signal/live-data");
    expect(stillWording("Frame at 0:00: A dark background image featuring a statistic about bad breath.", true)).toBe("The image: A dark background image featuring a statistic about bad breath.");
    expect(stillWording("On-screen text at 0:00: “Shop now”", true)).toBe("On-screen text: “Shop now”");
    expect(stillWording("The amount of text (the on-screen text at 0:00-#7) is high.", true)).toBe("The amount of text (the on-screen text) is high.");
    expect(stillWording("Frame at 0:00: The presenter holds the packet.", false)).toBe("Frame at 0:00: The presenter holds the packet.");
  });
});
