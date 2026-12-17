import { describe, expect, it, vi } from "vitest";
import { headingProblems } from "./rec-heading";
import type { Recommendation } from "@/app/signal/presentation";
import type { Asset } from "@/app/signal/data";
import { cutMidPhrase, formatTitle, isGoodTitle, refineRecommendations, withoutPerformancePromises } from "./rec-refine";
import { restsOnUnreadVisuals } from "@/app/signal/live-data";
import { opportunityMap } from "./opportunity";

// Regressions from the independent audit of 2026-12-16. The strings are the audit's own; no analysis, report id or workspace is
// referenced by the code under test.
let n = 0;
function rec(title: string, text: string, over: Partial<Recommendation> = {}): Recommendation {
  n++;
  return {
    id: `r${n}`, type: "scored", kind: "edit", title, priority: "medium", timestamps: [], frameT: null, primaryTimestamps: [], supportingTimestamps: [],
    summary: "", issue: "", actions: [{ id: `a${n}`, text, timestamps: [], criteria: [], source: "model" }], edit: text, benefit: "",
    criteria: ["Message clarity"], criteriaRaw: ["Message clarity"], evidence: ["ai"], evidenceRefs: [], placements: [], objective: null, review: [], ...over,
  };
}
const ctx = (corpus = "") => ({ assessment: { platform: "x", objective: "general", technical: [], strategic: [], evidence: {} } as never, corpus });
const refineOne = (r: Recommendation, corpus = "") => refineRecommendations([r], ctx(corpus)).recs[0];

describe("unsupported claims (audit P0)", () => {
  it("never suggests an in-house or lab test reference, or a measurement, the creative does not make", () => {
    const t = "Add a brief independent/lab test reference callout, e.g. tested in-house or a specific stain-removal measurement.";
    // The creative makes no testing claim: the suggestion is not a finding about it, and is left out (audit 2026-12-16, second pass).
    expect(refineOne(rec("Add a brief independent/lab test reference callout", t), "Hismile V34 whitening strips. Shop now.")).toBeUndefined();
    // The creative does make one ("tested"): the useful edit is to identify that test, with no claim wording an editor could publish.
    const out = refineOne(rec("Add a brief independent/lab test reference callout", t), "Hismile V34 whitening strips, tested by our team. Shop now.");
    expect(out.edit).toMatch(/^If /);
    expect(out.edit).toMatch(/Otherwise, /);
    expect(`${out.title} ${out.edit}`).not.toMatch(/in-house|stain-removal measurement/i);
  });
  it("covers credentials, scarcity, rankings and testimonials, each with an alternative that needs no new claim", () => {
    // Each kind of claim the creative itself makes (a dentist, an offer, a ranking, reviews, research): conditional on verification.
    const makes: [string, string][] = [
      ["Add an on-screen callout of the dentist's credentials (e.g. 'Dr Smith, BDS').", "A dentist explains how the strips work."],
      ["Add a 'Limited stock' urgency line next to the offer.", "20% off this week only. Shop now."],
      ["Mention that it is the #1 rated whitening strip in Australia.", "Award-winning whitening strips."],
      ["Add a short testimonial quote from a satisfied customer.", "Customers love the results. Read the reviews."],
      ["Add a 'clinically proven' badge.", "Backed by research into enamel-safe whitening."],
    ];
    for (const [t, corpus] of makes) {
      const out = refineOne(rec(t, t), corpus);
      expect(out?.edit, t).toMatch(/^If /);
      expect(out?.edit, t).toMatch(/Otherwise, /);
    }
    // The same suggestions on a creative that makes none of those claims are left out, never turned into a task.
    for (const [t] of makes) expect(refineOne(rec(t, t), "Hismile V34 whitening strips. Shop now."), t).toBeUndefined();
  });
  it("keeps a claim the creative already makes available to discuss", () => {
    const t = "Hold the 'Limited stock' line on screen a beat longer.";
    expect(refineOne(rec(t, t), "LIMITED STOCK – shop now").edit).toBe(t);
  });
  it("never promises campaign results", () => {
    expect(withoutPerformancePromises("Add a clearer spoken call to action at 0:53 to boost conversions, which will increase CTR.")).toBe("Add a clearer spoken call to action at 0:53 to make the next step clearer.");
    expect(withoutPerformancePromises("This edit will increase ROAS.")).toBe("This edit may make the creative easier to act on.");
  });
});

describe("recommendation headings (audit P0)", () => {
  const cases: [string, string][] = [
    ["Add a small persistent brand wordmark or logo overlay onward r", "From 0:02, add a small persistent brand wordmark or logo overlay onward rather than relying on the closing pack shot alone."],
    ["Add on-screen text reinforcing", "At 0:53, add on-screen text reinforcing the spoken call to action so sound-off viewers see it."],
    ["Shorten the offer", "Bring the offer card forward from 0:41 so it appears earlier, before the repeated application shots."],
    ["Add a brief on-screen summary line during", "Add a brief on-screen summary line (e.g. 'PAP = deep stain removal') during 0:06-0:23 so muted viewers get the same explanation as listeners."],
    ["Increase the disclaimer text size and contrast so it is", "Increase the disclaimer text size and contrast so it is legible on a phone screen at 0:37."],
    ["Increase the disclaimer's size and contrast at every f", "Increase the disclaimer's size and contrast at every frame where it appears (0:37, 0:48, 0:53)."],
    ["Add a CTA", "Move the existing 'Shop now' call to action up from the bottom edge at 0:55 into the safe area."],
  ];
  it("are complete instructions with no cut word or dangling fragment", () => {
    for (const [title, edit] of cases) {
      const t = refineOne(rec(title, edit)).title;
      expect(isGoodTitle(t), `${title} -> ${t}`).toBe(true);
      expect(t, title).not.toMatch(/\b(?:r|f|reinforcing|during|so it is|call)$/);
    }
  });
  it("say the same action as the instruction", () => {
    expect(refineOne(rec("Shorten the offer", cases[2][1])).title).not.toMatch(/^Shorten/);
    expect(refineOne(rec("Add a CTA", cases[6][1])).title).toMatch(/^Move the existing/);
    expect(refineOne(rec("Add a CTA", cases[6][1])).title).toMatch(/call to action\b/);
  });
  it("write acronyms and platforms as they are written", () => {
    // An instruction with no action of its own gets a complete action for its check, never "Improve <check>" (SIG-032, 17 Dec).
    expect(refineOne(rec("Improve cTA and objective alignment", "Improve cTA and objective alignment", { criteria: ["CTA and objective alignment"], criteriaRaw: ["CTA and objective alignment"] })).title).toBe("Make the call to action explicit");
    expect(formatTitle("shorten the opening for meta stories and tiktok, and fix the cta")).toBe("Shorten the opening for Meta Stories and TikTok, and fix the CTA");
  });
  it("recognises a title that stops mid-phrase, but not one that stops at a clause boundary", () => {
    expect(cutMidPhrase("Add on-screen text reinforcing", "At 0:53, add on-screen text reinforcing the spoken call to action.")).toBe(true);
    expect(cutMidPhrase("Insert a brief cutaway partway through the explanation", "Insert a brief cutaway partway through the explanation to match the rhythm.")).toBe(false);
  });
});

describe("evidence integrity (audit P0)", () => {
  it("withholds an edit that rests on frames that could not be read, and keeps file, technical and spoken ones", () => {
    const visual = rec("Add a text overlay", "Add a text overlay at 0:00 naming the product category.", { evidenceRefs: [{ criterion: "Hook", label: "Hook", evidence: "Frame at 0:00: a fruit on a table." }] });
    const absence = rec("Add a logo", "Add a small persistent logo from 0:00.", { summary: "No brand name or logo appears in any sampled frame." });
    const spoken = rec("Vary the reaction line", "At 1:05 vary the reaction line so it adds a new piece of information.", { evidenceRefs: [{ criterion: "Sound", label: "Sound", evidence: "Said at 65.1s: “Oh my god, look at the difference!”" }] });
    const length = rec("Cut a version of 60 seconds or less", "Cut a version of 60 seconds or less.", { id: "v3-m-pacing_duration-duration" });
    const technical = rec("Re-export at a higher resolution", "Re-export at 1080 × 1920.", { kind: "technical" });
    expect(restsOnUnreadVisuals(visual)).toBe(true);
    expect(restsOnUnreadVisuals(absence)).toBe(true);
    expect(restsOnUnreadVisuals(spoken)).toBe(false);
    expect(restsOnUnreadVisuals(length)).toBe(false);
    expect(restsOnUnreadVisuals(technical)).toBe(false);
  });
  it("leaves an analysis whose frames could not be read off the opportunity map", () => {
    const a = (id: string, angle: string, format: string, state?: "failed" | "complete") => ({ id, filename: `${id}.mp4`, format: "video", platforms: ["TikTok"], score: state === "failed" ? null : 70, createdAtIso: new Date().toISOString(), classification: { messagingAngle: { value: angle }, visualFormat: { value: format } }, completeness: state ? { state, scored: state !== "failed" } : undefined }) as unknown as Asset;
    const pool = [a("1", "product_benefits", "ugc"), a("2", "product_benefits", "ugc"), a("3", "trust_credibility", "ugc"), a("4", "product_benefits", "product_demo"), a("5", "trust_credibility", "expert", "failed")];
    const map = opportunityMap(pool);
    const all = JSON.stringify(map);
    expect(all).not.toMatch(/"5"/);
  });
});

describe("white-label wording (audit P0)", () => {
  it("keeps sentences whole and capitalised when the product name is removed", async () => {
    const { neutraliseText } = await import("./report-html-figma");
    expect(neutraliseText("Signal's guideline for Meta Stories is 15s or less.")).toBe("The assessment's guideline for Meta Stories is 15s or less.");
    expect(neutraliseText("1:18; Signal's guideline for TikTok is 15s or less.")).toBe("1:18; the assessment's guideline for TikTok is 15s or less.");
    expect(neutraliseText("Readiness rated by Signal. Signal does not verify claims.")).toBe("Readiness rated by the assessment. The assessment does not verify claims.");
    expect(neutraliseText("Report prepared by Creos Labs · 2026")).toBe("Report prepared · 2026");
    expect(neutraliseText("Signal by Creos Labs")).toBe("");
  });
});

describe("context-appropriate recommendations (audit P1)", () => {
  it("never makes spoken audio a correction for a silent file", () => {
    const r = refineRecommendations([rec("Add a voiceover", "Add a voiceover in the first two seconds naming the product.")], { ...ctx(), silent: true }).recs[0];
    expect(r.edit).toMatch(/^If a version meant to play with sound is wanted, add a voiceover/);
  });
  it("never makes a presenter a correction for a deliberately produced animation", () => {
    const r = refineRecommendations([rec("Open on a creator", "Open with a creator holding the product to camera.")], { ...ctx(), deliberateStyle: true }).recs[0];
    expect(r.edit).toMatch(/^As a separate version to test, open with a creator/);
  });
  it("leaves the same edits alone where they fit", () => {
    const t = "Add a voiceover in the first two seconds naming the product.";
    expect(refineRecommendations([rec("Add a voiceover", t)], ctx()).recs[0].edit).toBe(t);
  });
});

describe("white-label output leaves styles and scripts alone", () => {
  it("rewrites only visible text", async () => {
    const { renderFigmaReportHtml } = await import("./report-html-figma");
    const { variant, BRANDS } = await import("@/app/qa/pdf-file/variants");
    const { buildReportModel } = await import("./report-data");
    const model = await buildReportModel({ detail: variant("video"), brand: BRANDS.white, notes: null, comparison: null, options: { reportType: "client", theme: "light", includeEvidence: true } });
    const white = renderFigmaReportHtml(model);
    const signal = renderFigmaReportHtml({ ...model, brand: BRANDS.signal });
    const css = (h: string) => h.match(/<style>[\s\S]*?<\/style>/)?.[0];
    const js = (h: string) => h.match(/<script>[\s\S]*?<\/script>/)?.[0];
    expect(css(white)).toBe(css(signal));
    expect(js(white)).toBe(js(signal));
    expect(white.replace(/<style>[\s\S]*?<\/style>|<script>[\s\S]*?<\/script>/g, "")).not.toMatch(/Signal|Creos/);
  });
});

describe("a report whose frames could not be read claims nothing visual (audit P0, 8ff319c3 shape)", () => {
  it("keeps technical, file and spoken findings, and drops visual verdicts, peaks and observations", async () => {
    vi.mock("server-only", () => ({}));
    const { v3VideoFixture } = await import("@/app/qa/report/fixture");
    const read = v3VideoFixture();
    const unread = v3VideoFixture({ visualsRead: false });
    expect(unread.recommendations.length).toBeLessThan(read.recommendations.length);
    expect(unread.recommendations.every((r) => !restsOnUnreadVisuals(r))).toBe(true);
    expect(unread.exec.strengths).toEqual([]);
    expect(unread.momentum ?? []).toEqual([]);
    expect(unread.assessments.flatMap((a) => a.strategic).every((x) => /^Said at|^Not assessed/.test(x.evidence))).toBe(true);
    // Nothing about the score changes.
    expect(unread.asset.score).toBe(read.asset.score);
  });
});

describe("live check after deploy (6a3961ae)", () => {
  it("rewrites a claim introduced with 'consider adding'", () => {
    const t = "At 0:23 and 0:28, consider adding a brief independent/lab test reference callout (e.g. 'tested in-house' or a specific stain-removal measurement) rather than relying solely on the mouth-model demonstration disclosed as a dramatisation.";
    // No testing claim in the creative: left out entirely, so no claim wording reaches the report.
    expect(refineOne(rec("Add a brief independent/lab test reference callout", t), "Everyone. Temporary results, results may vary, staff results.")).toBeUndefined();
    const out = refineOne(rec("Add a brief independent/lab test reference callout", t), "Everyone. Lab tested. Temporary results, results may vary.");
    expect(out.edit).not.toMatch(/in-house|stain-removal measurement|independent\/lab/i);
    expect(out.edit).toMatch(/^If /);
  });
  it("writes headings from 'consider splitting' and 'from 0:02 onward'", () => {
    expect(refineOne(rec("Improve platform-native execution", "For a Stories version, consider splitting the explanation into two sequential Stories cards (claim+teaser, then mechanism) rather than one continuous 63-second piece.", { criteria: ["Platform-native execution"], criteriaRaw: ["Platform-native execution"] })).title).toMatch(/^Split the explanation into two/);
    expect(refineOne(rec("Add a small persistent brand wordmark or logo overlay onward r", "Add a small persistent brand wordmark or logo overlay from 0:02 onward (alongside the product demo shots) rather than waiting until the packshot at 1:00.")).title).toBe("Add a small persistent brand wordmark or logo overlay");
  });
});

describe("headings from the live check (821b9e34, b63e246b)", () => {
  const t = (title: string, text: string) => refineOne(rec(title, text)).title;
  it("are specific and complete", () => {
    const h1 = t("Add on-screen text reinforcing", "At 0:59-1:04 where the CTA is spoken, add on-screen text reinforcing 'Shop HiSmile V34 strips — link in bio/caption' to give a clear next step beyond the verbal mention.");
    expect(h1).not.toBe("Add on-screen text");
    // Complete and specific by the heading check (rec-heading.ts). Since SIG-030 (17 Dec) a heading may run past the old 70-character
    // cap when that is what keeps it whole (here, the quoted on-screen line); length is a preference, not a reason to cut.
    expect(headingProblems(h1)).toEqual([]);
    expect(t("Add an on-screen brand", "At 0:04 or 0:05, where the 'Temporary results, results may vary' caption first appears, add a small persistent on-screen brand/product name text (e.g., 'HiSmile V34 Whitening Strips') rather than waiting for the box reveal at 1:02")).toBe("Add a small persistent on-screen brand/product name text");
    expect(t("Trim or condense the explanation since the visual contrast", "Trim or condense the explanation at 0:16-0:20 ('off just so I can see the difference between the color') since the visual contrast of top vs bottom teeth makes the same point more quickly later.")).toBe("Trim or condense the explanation");
    expect(t("Improve CTA and objective alignment", "At 0:42-45, replace or add to 'work the hype' a direct instruction such as 'link in bio to shop' alongside the box shot (at 0:44).")).not.toBe("Improve CTA and objective alignment");
  });
  it("drops an 'edit' that says no edit is needed", () => {
    expect(refineRecommendations([rec("Improve value proposition", "No specific edit needed; disclaimer is standard compliance text, not a creative issue.")], ctx()).recs).toHaveLength(0);
  });
});

describe("dentist creative (8ecfa6c3)", () => {
  it("gives the summary-line edit a specific heading", () => {
    const h = refineOne(rec("Add on-screen text", "At 0:10, add a short on-screen text line summarising 'Fake strips ≠ Hismile V34' alongside the existing 'from Hismile' / 'from Temu' captions so the contrast is explicit the moment it appears.")).title;
    expect(h).not.toBe("Add on-screen text");
    expect(isGoodTitle(h)).toBe(true);
  });
});

describe("reaction creative (8771f77c)", () => {
  it("never heads the comparison-frame edit 'Add a sequence'", () => {
    const h = refineOne(rec("Add a sequence", "Insert a brief side-by-side or split-screen comparison frame around 0:52-0:58 showing before and after teeth together to substantiate the whitening claim more concretely.")).title;
    expect(h).toBe("Insert a brief side-by-side or split-screen comparison frame");
  });
});

describe("what a report page sends to the browser (live sweep 2026-12-16)", () => {
  it("carries the refined brief, never the stored assessment's raw recommendations or internal references", async () => {
    vi.mock("server-only", () => ({}));
    const { v3VideoFixture } = await import("@/app/qa/report/fixture");
    const d = v3VideoFixture();
    expect(d.recommendations.length).toBeGreaterThan(0);
    expect(d.v3?.assessment.findings).toEqual([]);
    expect(d.v3?.assessment.summary).toBe("");
    expect(d.v3?.assessment.understanding).toBeNull();
    // Scores are untouched.
    expect(d.v3?.assessment.readiness).toBeGreaterThan(0);
    expect(JSON.stringify(d)).not.toMatch(/\[F@\d+|\bF@\d+\]|\[S\d+\]|\bT@\d/);
  });
});

describe("Signal's own measured headings survive the refiner whole (production, 17 Dec)", () => {
  it("keeps the placements in a length heading", () => {
    const edit = "Cut a version of 15 seconds or less for Meta Stories and TikTok, and 30 seconds or less for Meta Reels and YouTube Shorts, by shortening the middle while keeping the opening hook, the core message and the closing call to action.";
    const out = refineOne(rec("Cut a 15-second version for Meta Stories and TikTok", edit, { id: "v3-m-pacing_duration-duration", criteria: ["Pacing and duration suitability"], criteriaRaw: ["Pacing and duration suitability"] }));
    expect(out.title).toBe("Cut a 15-second version for Meta Stories and TikTok");
  });
  it("keeps a prioritised safe-zone heading rather than the template", () => {
    const edit = "Move the disclaimer “Results may vary” (at 0:44) and the purple strip (at 0:44) above the bottom interface so they sit inside the Meta Stories safe zone, clear of the placement's interface.";
    const out = refineOne(rec("Move the disclaimer and the purple strip above the bottom interface", edit, { id: "v3-m-framing_safe_zones-safe_zone", criteria: ["Placement framing and safe zones"], criteriaRaw: ["Placement framing and safe zones"] }));
    expect(out.title).toBe("Move the disclaimer and the purple strip above the bottom interface");
  });
});

describe("found in the first output the new code generated (production, 17 Dec)", () => {
  it("keeps a placement list that names only some placements", () => {
    const edit = "Cut a version of 15 seconds or less for Meta Stories and TikTok, and 30 seconds or less for Meta Reels and YouTube Shorts, by shortening the middle.";
    const out = refineOne(rec("Cut a 15-second version for Meta Stories and TikTok", edit, { id: "v3-m-pacing_duration-duration", placements: ["Meta Stories", "Meta", "TikTok", "YouTube Shorts"] }));
    expect(out.actions[0].text).toMatch(/15 seconds or less for Meta Stories and TikTok, and 30 seconds or less for Meta Reels and YouTube Shorts/);
  });
  it("uses the model's own heading for a finding rather than a category action that contradicts the edit", () => {
    const out = refineOne(rec("Improve sound-on and sound-off experience", "Trim or fill the gap between 0:20 and 0:23 with either continued narration or a visual cue so the audio experience stays continuous into the reveal.", { criteria: ["Sound-on and sound-off experience"], criteriaRaw: ["Sound-on and sound-off experience"], issue: "There is a silent gap between the tease and the reveal.", modelHeading: "Close the silent gap between the tease and reveal" }));
    expect(out.title).not.toBe("Caption the key spoken lines");
    expect(out.title).toMatch(/gap/i);
  });
  it("takes the model's heading without its times, and accepts any plain verb", async () => {
    const { normaliseModelHeading, chooseHeading } = await import("./rec-heading");
    expect(normaliseModelHeading("Introduce the brand name earlier than 0:43")).toBe("Introduce the brand name earlier");
    expect(normaliseModelHeading("Give the five-ingredient list at 0:43-0:60 more breathing room")).toBe("Give the five-ingredient list more breathing room");
    const c = chooseHeading([{ text: "Distinguish dramatised visuals from the literal verbal claims more clearly", source: "model" }], "Pair the technical claims with a visual that is not labelled as dramatised.", [], "The dramatised visuals carry the literal verbal claims.");
    expect(c?.heading).toBe("Distinguish dramatised visuals from the literal verbal claims more clearly");
  });
  it("folds two recommendations that end with the same heading into one", () => {
    const legible = { criteria: ["Text legibility"], criteriaRaw: ["Text legibility"] };
    const a = rec("Increase contrast on the recurring dramatisation disclaimer", "Keep the full wording of the disclaimer exactly as is, but increase its contrast (e.g. brighter white text or added background plate) so it is easier to read against the frame.", { ...legible, id: "v3-j-text_legibility-1", modelHeading: "Increase contrast on the recurring dramatisation disclaimer", timestamps: [0, 36, 42] });
    const b = rec("Text legibility", "Keep the full disclosure wording and timing, but present it with higher contrast (e.g. solid background band or brighter text colour) so it is easier to read.", { ...legible, id: "v3-j-text_legibility-2" });
    const out = refineRecommendations([a, b], ctx("")).recs;
    expect(out).toHaveLength(1);
    expect(out[0].actions.length).toBeGreaterThanOrEqual(1);
  });
  it("gives two kept-apart recommendations different headings", () => {
    // The shape of a production pair (17 Dec), with the brand and wording made generic: two different disclosures, at different moments.
    const legible = { criteria: ["Text presentation and legibility"], criteriaRaw: ["Text presentation and legibility"] };
    const issue = "At 0:00-0:05 and again at 0:36-0:42 the text 'This is a dramatisation' is shown at only medium contrast and ~2% screen height, making it harder to read quickly on a phone.";
    const a = rec("Text presentation and legibility", "Keep the full wording of the disclaimer exactly as is, but increase its contrast (e.g. brighter white text or added background plate) so it is easier to read against the frame.", { ...legible, id: "v3-j-text_legibility-1", timestamps: [0, 36, 42], primaryTimestamps: [0], supportingTimestamps: [36, 42], issue, summary: issue, modelHeading: "Increase contrast on the recurring dramatisation disclaimer" });
    const b = rec("Text presentation and legibility", "Keep the full disclosure wording and timing, but present it with higher contrast (e.g. solid background band or brighter text colour) so it is easier to read.", { ...legible, id: "v3-j-text_legibility-2", timestamps: [60], primaryTimestamps: [60] });
    const out = refineRecommendations([a, b], ctx("")).recs;
    expect(out).toHaveLength(2);
    expect(new Set(out.map((r) => r.title)).size).toBe(2);
    for (const r of out) expect(headingProblems(r.title)).toEqual([]);
  });
  it("never ends a heading on an adverb that needs its reference point", async () => {
    const { headingProblems } = await import("./rec-heading");
    expect(headingProblems("Add a brief restatement of the core benefit immediately")).toContain("dangling_end");
  });
});
