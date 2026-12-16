import { describe, expect, it } from "vitest";
import type { Recommendation } from "@/app/signal/presentation";
import { alignMoments, humaniseRefs, isGoodTitle, refineRecommendations, resolveSegmentRefs, withoutUnsupportedClaims } from "./rec-refine";
import { tidyRefs, withoutLeadingSentence } from "./editorial";
import { availabilityOf, framesWereRead } from "./completeness";

// Permanent regressions from the commercial-readiness remediation of 2026-12-16. Every input is generic: no analysis, report id,
// workspace or customer appears in the code under test, and each rule is checked on wording it was not written from.
let n = 0;
function rec(title: string, text: string, over: Partial<Recommendation> = {}): Recommendation {
  n++;
  return {
    id: `r${n}`, type: "scored", kind: "edit", title, priority: "medium", timestamps: [], frameT: null, primaryTimestamps: [], supportingTimestamps: [],
    summary: "", issue: "", actions: [{ id: `a${n}`, text, timestamps: [], criteria: [], source: "model" }], edit: text, benefit: "",
    criteria: ["Message clarity"], criteriaRaw: ["Message clarity"], evidence: ["ai"], evidenceRefs: [], placements: [], objective: null, review: [], ...over,
  };
}
const ctx = (corpus = "", over: Record<string, unknown> = {}) => ({ assessment: { platform: "x", objective: "general", technical: [], strategic: [], evidence: {} } as never, corpus, ...over });
const visible = (r: Recommendation) => [r.title, r.summary, r.issue, r.edit, r.benefit, ...r.actions.map((a) => a.text), ...(r.evidenceRefs ?? []).map((e) => (typeof e === "string" ? e : JSON.stringify(e)))].join(" ");
// A word that has swallowed a copy of its own ending ("evidenceenceence"), the signature of the old splice loop.
const STUTTER = /([a-z]{3,})\1{1,}\b/i;

describe("claim handling never corrupts text (root cause: a regex splice that re-triggered on its own output)", () => {
  const descriptive = "The opening shot holds attention. Adding a 'clinically proven' badge would strengthen trust. The pacing suits vertical placements.";
  it("removes a sentence that suggests a new claim whole, and keeps the rest word for word", () => {
    expect(withoutUnsupportedClaims(descriptive, "")).toBe("The opening shot holds attention. The pacing suits vertical placements.");
  });
  it("is idempotent: five passes give the one-pass result, with no stutter", () => {
    let s = descriptive;
    const once = withoutUnsupportedClaims(s, "");
    for (let i = 0; i < 5; i++) s = withoutUnsupportedClaims(s, "");
    expect(s).toBe(once);
    expect(s).not.toMatch(STUTTER);
    expect(s).not.toMatch(/would need verified evidence/);
  });
  it("keeps a claim the creative itself makes, and quoted ad copy in a description", () => {
    expect(withoutUnsupportedClaims(descriptive, "CLINICALLY PROVEN whitening")).toBe(descriptive);
    const quoted = "The on-screen line reads 'Dentist formulated' at the open.";
    expect(withoutUnsupportedClaims(quoted, "")).toBe(quoted);
  });
  it("leaves no stutter in any field after refining a recommendation five times", () => {
    let recs = [rec("Add a testimonial", "Add a short testimonial quote from a satisfied customer.", { summary: "The proof is thin. Consider adding a 'dentist recommended' line to build trust.", issue: "Nothing backs the promise. Adding a '#1 rated' badge would help." })];
    const first = refineRecommendations(recs, ctx("Whitening strips. Shop now.")).recs;
    recs = first;
    for (let i = 0; i < 5; i++) recs = refineRecommendations(recs, ctx("Whitening strips. Shop now.")).recs;
    for (const r of recs) {
      expect(visible(r)).not.toMatch(STUTTER);
      expect(r.summary).not.toMatch(/dentist recommended/i);
    }
    expect(recs.map((r) => [r.title, r.edit, r.summary, r.issue])).toEqual(first.map((r) => [r.title, r.edit, r.summary, r.issue]));
  });
});

describe("transcript segment ids read as moments, never as ids (S13-S17, S20/S12, word-S4 shapes)", () => {
  const tx = Array.from({ length: 20 }, (_, i) => ({ start: i * 4, end: i * 4 + 3, text: `line ${i + 1}` }));
  it("resolves an id joined to a word by a hyphen", () => {
    const out = resolveSegmentRefs("The benefit is explained-S4 and repeated later.", tx);
    expect(out).not.toMatch(/\bS\d+\b/);
    expect(out).toMatch(/0:12/);
  });
  it("leaves no id when the transcript is empty, and keeps the sentence readable", () => {
    const out = humaniseRefs("The claim at S7 repeats the phrasing of S3.", []);
    expect(out).not.toMatch(/\bS\d+\b/);
    expect(out).not.toMatch(/\bat\s*[.,]|\bof\s*[.,]|\s{2,}/);
  });
});

describe("frame ranges and clock times", () => {
  it("reads a frame range as one span", () => {
    expect(humaniseRefs("Increase contrast of the disclaimer from F@1-F@5.", [])).toBe("Increase contrast of the disclaimer from 0:01–0:05.");
    expect(humaniseRefs("Visible in the frame at F@2 - the frame at F@6.", [])).not.toMatch(/the frame at/);
  });
  it("never shows a decimal clock, an impossible clock or the same time twice", () => {
    expect(tidyRefs("The line lands at 0:19.3 on screen.")).toBe("The line lands at 0:19 on screen.");
    expect(tidyRefs("The cut at 0:60 is late.")).toBe("The cut at 1:00 is late.");
    expect(tidyRefs("Hold the shot at 0:05 at 0:05.")).not.toMatch(/0:05\D+0:05/);
  });
});

describe("one disclosure task, not two (a scored and an optional recommendation about the same disclaimer)", () => {
  it("merges overlapping disclosure-legibility recommendations into the higher-priority one", () => {
    const scored = rec("Increase the disclaimer's size and contrast", "At 0:01-0:05, increase size and contrast of the 'Results may vary' disclaimer so it can be read on a phone.", { priority: "high", timestamps: [1, 5], primaryTimestamps: [1], supportingTimestamps: [5], criteria: ["Text presentation"], criteriaRaw: ["Text presentation"] });
    const optional = rec("Enlarge the legal text", "Enlarge and bold the legal disclaimer text during 0:01-0:05.", { type: "refinement", optional: true, priority: "low", timestamps: [1, 5], primaryTimestamps: [1], supportingTimestamps: [5] });
    const out = refineRecommendations([scored, optional], ctx("Results may vary")).recs;
    const about = out.filter((r) => /disclaimer|disclosure|legal/i.test(`${r.title} ${r.edit}`));
    expect(about).toHaveLength(1);
    expect(about[0].type).toBe("scored");
    expect(about[0].optional).toBeFalsy();
  });
  it("keeps two disclosure recommendations about different moments apart", () => {
    const a = rec("Increase the disclaimer's size", "At 0:01, increase the size of the 'Results may vary' disclaimer.", { timestamps: [1], primaryTimestamps: [1] });
    const b = rec("Increase the end disclaimer's size", "At 0:40, increase the size of the closing terms and conditions line.", { timestamps: [40], primaryTimestamps: [40] });
    expect(refineRecommendations([a, b], ctx("Results may vary")).recs.length).toBe(2);
  });
});

describe("a recommendation's moment is the one its instruction names", () => {
  it("takes the instruction's lead time as the primary moment", () => {
    const r = alignMoments(rec("Hold the reveal", "At 1:05, hold the result shot a beat longer.", { timestamps: [36, 65], primaryTimestamps: [36], supportingTimestamps: [65] }), 70);
    expect(r.primaryTimestamps).toEqual([65]);
    expect(r.supportingTimestamps).toEqual([36]);
  });
  it("drops moments past the end of the creative", () => {
    const r = alignMoments(rec("Tighten the middle", "Tighten the middle section.", { timestamps: [12, 80], primaryTimestamps: [80] }), 60);
    expect(r.timestamps).toEqual([12]);
    expect(r.primaryTimestamps).toEqual([12]);
  });
});

describe("headings read as natural instructions", () => {
  it("rewrites 'replace or add to X a Y' as a pairing", () => {
    const t = refineRecommendations([rec("Replace or add to 'feel the glow' a direct instruction", "Replace or add to 'feel the glow' a direct instruction such as 'Tap to shop'.")], ctx("feel the glow")).recs[0].title;
    expect(t).not.toMatch(/^Replace or add to/i);
    expect(t).toMatch(/^Pair /);
    expect(isGoodTitle(t)).toBe(true);
  });
  it("accepts camera verbs as the opening verb", () => {
    for (const verb of ["Angle", "Tilt", "Reframe", "Zoom"]) {
      const text = `${verb} the camera so the product fills more of the frame at 0:04.`;
      const t = refineRecommendations([rec(text, text)], ctx()).recs[0].title;
      expect(t.startsWith(verb), `${verb}: ${t}`).toBe(true);
      expect(isGoodTitle(t)).toBe(true);
    }
  });
});

describe("the summary never repeats its heading", () => {
  it("drops an opening sentence that only restates the readiness heading", () => {
    expect(withoutLeadingSentence("Minor improvements recommended. The hook lands early.", "Minor improvements recommended")).toBe("The hook lands early.");
  });
  it("keeps a summary that says more than the heading, or only the heading", () => {
    expect(withoutLeadingSentence("Minor improvements recommended for the offer card. The hook lands early.", "Minor improvements recommended")).toBe("Minor improvements recommended for the offer card. The hook lands early.");
    expect(withoutLeadingSentence("Minor improvements recommended.", "Minor improvements recommended")).toBe("Minor improvements recommended.");
  });
});

describe("one availability record for what an analysis could read", () => {
  const reasons = (code: string) => ({ reasons: [{ code, message: "" }] }) as never;
  it("says frames were unread when the record says so, and every surface reads the same answer", () => {
    const a = availabilityOf({ completeness: reasons("no_frames"), width: 1080, height: 1920, durationSeconds: 30, isVideo: true, transcriptLines: 12, silentFile: false });
    expect(a).toEqual({ file: true, duration: true, frames: false, transcript: true, audio: true });
    expect(framesWereRead(reasons("no_frames"))).toBe(a.frames);
    expect(framesWereRead(reasons("evidence_unreadable"))).toBe(false);
  });
  it("treats a complete still image as fully available, with no audio or transcript", () => {
    expect(availabilityOf({ completeness: { reasons: [] } as never, width: 1080, height: 1350, isVideo: false, transcriptLines: 0, silentFile: true })).toEqual({ file: true, duration: true, frames: true, transcript: false, audio: false });
  });
  it("reports a silent video as having no audio", () => {
    expect(availabilityOf({ completeness: null, width: 1080, height: 1920, durationSeconds: 15, isVideo: true, transcriptLines: 0, silentFile: true }).audio).toBe(false);
  });
});

describe("the PDF summary says nothing twice (audit: the readiness heading and the first change repeated)", () => {
  async function modelWith(assessment: string) {
    const { buildReportModel } = await import("./report-data");
    const { BRANDS, variant } = await import("@/app/qa/pdf-file/variants");
    const detail = variant("video");
    return buildReportModel({ detail: { ...detail, exec: { ...detail.exec, assessment } }, brand: BRANDS.signal, notes: null, comparison: { median: 70, percentile: 74, peers: 6 }, options: { reportType: "client", theme: "light", includeEvidence: true } });
  }
  it("drops an opening sentence that repeats the heading, and adds no first change", async () => {
    const detail = (await import("@/app/qa/pdf-file/variants")).variant("video");
    const m = await modelWith(`${detail.exec.tier}. The hook lands in the first second.`);
    expect(m.exec.assessment).toBe("The hook lands in the first second.");
    expect(m.exec.assessment).not.toMatch(/first change to make/i);
  });
  it("leaves the summary out when a stored summary has no finished sentence, rather than rebuilding it from the heading", async () => {
    const m = await modelWith("The creator opens on the product and the pacing of the middle sect");
    expect(m.exec.assessment).toBe("");
    const { renderFigmaReportHtml } = await import("./report-html-figma");
    expect(renderFigmaReportHtml(m)).not.toMatch(/<p class="assessText"><\/p>/);
  });
});

describe("a report page is not sent the stored findings' text (live check after deploy: ids such as 'S11' rode along unseen)", () => {
  it("keeps where each finding is and what it is about, and drops its text", async () => {
    const { findingsForPage } = await import("@/app/signal/live-data");
    const out = findingsForPage([{ id: "f1", t: 12, criterion: "Pacing", tier: 2, failure: true, body: "The segment (S11, 29.4-34.1s) runs long." }]);
    expect(out).toEqual([{ id: "f1", t: 12, criterion: "Pacing", tier: 2, failure: true, body: "" }]);
  });
});

describe("a count that covers every creative says 'all' (live Insights read 'weak in 16 of the 16')", () => {
  it("reads 'all 16' when every creative assessed has the weakness, and 'N of the M' otherwise", async () => {
    const { strategicItems } = await import("./strategic-insights");
    const ids = Array.from({ length: 16 }, (_, i) => `a${i}`);
    const all = strategicItems({ assets: [], weaknesses: [{ label: "Placement framing and safe zones", names: [], ids, applicable: 16 }] as never }).items[0];
    expect(all.observed).toBe("Placement framing and safe zones is weak in all 16 creatives assessed on it.");
    const most = strategicItems({ assets: [], weaknesses: [{ label: "Placement framing and safe zones", names: [], ids: ids.slice(0, 12), applicable: 16 }] as never }).items[0];
    expect(most.observed).toBe("Placement framing and safe zones is weak in 12 of the 16 creatives assessed on it.");
  });
});
