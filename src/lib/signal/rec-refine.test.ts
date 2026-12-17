import { describe, expect, it } from "vitest";
import type { Assessment, StrategicResult } from "@/app/signal/methodology";
import type { Recommendation } from "@/app/signal/presentation";
import {
  fallbackTitle, humaniseRefs, intentsOf, isGoodTitle, makesClaimAbsolute, refineRecommendations, safeCopyLines, shortTitle, textSimilarity, unsupportedClaim, weakensDisclosure, withoutUnsupportedClaims,
} from "./rec-refine";

// Synthetic recommendations shaped like the ones the 2.x builder and the 3.0.0 view produce. No real analysis.
let n = 0;
function rec(over: Partial<Recommendation> & { text?: string }): Recommendation {
  const { text: given, ...rest } = over;
  const text = given ?? over.edit ?? over.title ?? "Move the caption higher.";
  n++;
  return {
    id: over.id ?? `r${n}`,
    type: "scored",
    kind: "edit",
    title: text,
    priority: "medium",
    timestamps: [],
    frameT: null,
    primaryTimestamps: [],
    supportingTimestamps: [],
    summary: "",
    issue: "",
    actions: [{ id: `a${n}`, text, timestamps: over.timestamps ?? [], criteria: [], source: "model" }],
    edit: text,
    benefit: "",
    criteria: over.criteriaRaw ?? ["Message clarity"],
    criteriaRaw: ["Message clarity"],
    evidence: ["ai"],
    evidenceRefs: [],
    placements: [],
    objective: null,
    review: [],
    ...rest,
  };
}
const strat = (name: string, status: StrategicResult["status"], tier: 1 | 2 = 2): StrategicResult => ({ kind: "strategic", name, status, category: "Message", evidence: "", source: "ai", tier, weight: 1 });
function assessment(strategic: StrategicResult[] = [strat("Message clarity", "weak"), strat("Placement framing and safe zones", "weak", 1), strat("Hook", "strong")]): Assessment {
  return { platform: "Facebook & Instagram Stories", objective: "general", methodologyVersion: "3.0.0", technical: [], strategic, strategicScore: 50, technicalPassRate: null, readiness: 60, evidence: { assessed: 3, unverified: 0, notApplicable: 0, completeness: 1, insufficient: false, provisional: false, reasons: [] } } as Assessment;
}
const ctx = (over: Partial<Parameters<typeof refineRecommendations>[1]> = {}) => ({ assessment: assessment(), ...over });

describe("disclosure safeguards", () => {
  it("never recommends making a legal disclaimer smaller or less prominent", () => {
    expect(weakensDisclosure("Make the legal disclaimer smaller so it doesn't compete with the product.")).not.toBeNull();
    expect(weakensDisclosure("Reduce the disclaimer to a single short line.")).not.toBeNull();
    expect(weakensDisclosure("Move the T&Cs off-screen after the first second.")).not.toBeNull();
    expect(weakensDisclosure("Fade out the qualifying statement earlier.")).not.toBeNull();
  });
  it("allows improving a disclaimer's position, contrast or legibility", () => {
    expect(weakensDisclosure("Increase the disclaimer's contrast and move it above the safe-zone boundary.")).toBeNull();
    expect(weakensDisclosure("Change the disclaimer colour to white for contrast.")).toBeNull();
    expect(weakensDisclosure("Remove the background clutter behind the disclaimer.")).toBeNull();
  });
  it("never removes or replaces a commercial-relationship disclosure", () => {
    expect(weakensDisclosure('Replace "TikTok Affiliate Testimonial" with "Customer Review" for a cleaner look.')).not.toBeNull();
    expect(weakensDisclosure("Remove the paid partnership label from the opening.")).not.toBeNull();
    // Rewording that keeps the disclosure is allowed.
    expect(weakensDisclosure('Replace "TikTok Affiliate" with "Paid partnership with HiSmile" in larger type.')).toBeNull();
  });
  it("replaces a weakening instruction and the recommendation keeps the disclosure", () => {
    const { recs, notes } = refineRecommendations([rec({ id: "d", text: "Make the legal disclaimer smaller and less prominent so the product stands out." })], ctx());
    expect(recs[0].actions[0].text).toMatch(/^Retain the full disclaimer wording and its time on screen, and never reduce its size or contrast/);
    expect(recs[0].edit).not.toMatch(/smaller/);
    expect(recs[0].title).toBe("Keep the disclosure fully legible");
    expect(notes.some((x) => x.code === "DISCLOSURE_PROTECTED")).toBe(true);
    // The replacement is recorded for audit, never shown to the customer as repair language (audit 2026-12-16, second pass).
    expect(notes.find((x) => x.code === "DISCLOSURE_PROTECTED")?.message).toMatch(/does not cover legal compliance/);
    expect(recs[0].notes?.join(" ") ?? "").not.toMatch(/would have|was replaced/);
  });
  it("a smaller-disclaimer and a more-visible-disclaimer recommendation never both survive as opposites", () => {
    const { recs } = refineRecommendations(
      [rec({ id: "a", text: "Make the disclaimer smaller so it doesn't distract." }), rec({ id: "b", text: "Increase the disclaimer's contrast so it is legible." })],
      ctx()
    );
    const all = recs.flatMap((r) => r.actions.map((a) => a.text)).join(" ");
    expect(all).not.toMatch(/smaller/);
  });
});

describe("claim safeguards", () => {
  it("makes an unobserved lab claim conditional on verified evidence", () => {
    expect(unsupportedClaim("Add 'tested in our in-house lab' under the product shot.")).toBe("tested in our in-house lab");
    // The creative itself says it was tested, so the useful edit is conditional on identifying that test. On a creative that makes no
    // testing claim the suggestion is left out (below).
    expect(refineRecommendations([rec({ text: "Add a line saying it was tested in our in-house lab." })], ctx()).recs).toHaveLength(0);
    const { recs, notes } = refineRecommendations([rec({ text: "Add a line saying it was tested in our in-house lab." })], ctx({ corpus: "Tested on real teeth." }));
    // Conditional on the evidence, and with no claim wording an editor could publish as it stands.
    expect(recs[0].actions[0].text).toBe("If supporting research is available, identify the test method or source alongside the existing research reference. Otherwise, keep the reference as it is and add no new claim to it.");
    expect(recs[0].edit).not.toMatch(/in-house lab/);
    expect(recs[0].actions[0].conditional).toBe(true);
    expect(notes[0].code).toBe("CLAIM_CONDITIONAL");
  });
  it("a lab coat is not evidence of laboratory testing", () => {
    const corpus = "A person in a branded lab coat holds the whitening kit.";
    expect(unsupportedClaim("Add the line 'tested in our in-house lab' under the lab-coat shot.", corpus)).not.toBeNull();
    const { recs } = refineRecommendations([rec({ title: "Add 'tested in our in-house lab' to the opening", text: "Add 'tested in our in-house lab' as on-screen text at 0:03." })], ctx({ corpus }));
    expect(JSON.stringify(recs[0])).not.toMatch(/in-house lab/);
    expect(recs[0].title).toBe("Add verified testing details");
  });
  it("does not flag a claim the creative already makes", () => {
    expect(unsupportedClaim("Add 'clinically proven' as on-screen text at 0:03.", "The presenter says it is clinically proven to whiten.")).toBeNull();
  });
  it("flags invented credentials, statistics and offers, but not an offer the creative already shows", () => {
    expect(unsupportedClaim("State that it is dentist-recommended in the opening.")).not.toBeNull();
    expect(unsupportedClaim("Add '93% saw whiter teeth' to the end card.")).not.toBeNull();
    expect(unsupportedClaim("Add the 20% off offer to the end card.")).not.toBeNull();
    expect(unsupportedClaim("Add the 20% off offer to the end card.", "End card text: 20% OFF today with code SMILE.")).toBeNull();
    // Moving existing text introduces nothing.
    expect(unsupportedClaim("Move 'Clinically proven' text above the caption.")).toBeNull();
  });
  it("does not make a claim more absolute", () => {
    expect(makesClaimAbsolute("Remove 'may help' so the whitening claim reads stronger.")).toBe(true);
    const { recs } = refineRecommendations([rec({ text: "Remove 'may help' so the whitening claim reads stronger." })], ctx());
    expect(recs[0].actions[0].text).toMatch(/Keep the claim's qualifying wording/);
  });
  it("drops alternative copy lines that invent claims", () => {
    expect(safeCopyLines(["Whiter teeth in minutes", "Clinically proven whitening", "Dentist recommended shade"])).toEqual(["Whiter teeth in minutes"]);
  });
});

describe("internal references", () => {
  it("turns evidence ids into readable moments", () => {
    const tx = [{ start: 1, end: 2, text: "a" }, { start: 43.2, end: 45, text: "b" }];
    expect(humaniseRefs("The caption sits low [F@60].")).toBe("The caption sits low (at 1:00).");
    expect(humaniseRefs("The claim is made (S2, T@3#1).", tx)).toBe("The claim is made (at 0:03, 0:43).");
    expect(humaniseRefs("Evidence: X:file")).toBe("Evidence: the file measurements");
    expect(humaniseRefs("Shown at M:firstProduct with {{brand}} visible")).toBe("Shown at the product's first appearance with visible");
    expect(humaniseRefs("Samsung S24 Ultra in frame")).toBe("Samsung S24 Ultra in frame");
  });
  it("leaves no id in any recommendation field", () => {
    const { recs } = refineRecommendations([rec({ text: "At 0:53 move the caption up [F@53].", summary: "Caption is low (F@53, T@53#1).", evidenceRefs: [{ criterion: "x", label: "x", evidence: "X:file" }] })], ctx());
    const all = JSON.stringify(recs[0]);
    expect(all).not.toMatch(/F@\d|T@\d|X:file|\[S\d/);
  });
});

describe("titles", () => {
  it("writes a short editorial title without the placement list or an ellipsis", () => {
    const t = shortTitle("Move the key text, logo or product inward so it clears the interface margins of Meta Stories, Meta Reels and TikTok; the tightest moment is named in the evidence.");
    // The cap is 84 characters since 17 Dec (a complete heading over a clipped one); the title still stops at a clause boundary.
    expect(t.length).toBeLessThanOrEqual(84);
    expect(t).not.toMatch(/…|Meta|TikTok/);
    expect(t).toMatch(/^Move the key text, logo or product inward/);
  });
  it("never ends on a dangling word", () => {
    const t = shortTitle("At 0:04 replace the headline 'Quality you can trust' with the specific benefit said at 0:07 so the opening states what the product does for the viewer");
    expect(t.length).toBeLessThanOrEqual(70);
    expect(t).not.toMatch(/\b(and|the|to|of|with|so)$/);
    expect(t).toMatch(/^Replace the headline/);
  });
  it("gives measured findings a fixed title", () => {
    const { recs } = refineRecommendations([rec({ id: "v3-m-framing_safe_zones-safe_zone", criteriaRaw: ["Placement framing and safe zones"], text: "Move the key text, logo or product inward so it clears the interface margins of Meta Stories and Meta Reels; the tightest moment is named in the evidence.", placements: ["Facebook & Instagram Stories", "Facebook & Instagram Reels"] })], ctx());
    expect(recs[0].title).toBe("Move key content inside the safe zone");
    expect(recs[0].edit).not.toMatch(/Meta Stories/);
  });
});

describe("titles from the live audit", () => {
  const broken = [
    ", increase the contrast (e.g",
    "Where the CTA is spoken",
    "Introduce a brief shot",
    "Add a small persistent brand logo watermark from 0:00, or overlay",
    "Open with a quick flash of the whitened-teeth reveal moment before",
  ];
  it("never accepts the broken headings as written", () => {
    for (const b of broken) expect(isGoodTitle(b)).toBe(false);
  });
  it("turns each into a complete instruction or a controlled fallback", () => {
    for (const b of broken) {
      const { recs } = refineRecommendations([rec({ title: b, text: `${b.replace(/^[,\s]+/, "")} so the message reads clearly.`, criteriaRaw: ["Message clarity"], criteria: ["Message clarity"] })], ctx());
      const t = recs[0].title;
      expect(isGoodTitle(t) || t === fallbackTitle(recs[0])).toBe(true);
      expect(t).not.toMatch(/\(|e\.g|\b(?:before|or|overlay)$|^Where\b|\d:\d\d/);
      expect(t.length).toBeLessThanOrEqual(70);
    }
  });
  it("keeps good editorial titles", () => {
    for (const g of ["Move the closing caption higher", "Introduce the product earlier", "Shorten the second reaction sequence", "Improve the disclaimer contrast"]) expect(isGoodTitle(g)).toBe(true);
  });
});

describe("duplicates", () => {
  it("merges the same edit written once per placement", () => {
    const a = rec({ id: "reels", text: "Add a packaging comparison cutaway between 0:10 and 0:21 for Reels.", timestamps: [10, 21], placements: ["Facebook & Instagram Reels"] });
    const b = rec({ id: "stories", text: "Add a packaging comparison graphic between 0:10 and 0:21 for Stories.", timestamps: [10, 21], placements: ["Facebook & Instagram Stories"] });
    expect(textSimilarity(a.edit, b.edit)).toBeGreaterThanOrEqual(0.7);
    const { recs, notes } = refineRecommendations([a, b], ctx());
    expect(recs).toHaveLength(1);
    expect(recs[0].placements.sort()).toEqual(["Facebook & Instagram Reels", "Facebook & Instagram Stories"]);
    expect(notes.some((x) => x.code === "MERGED")).toBe(true);
  });
  it("merges two instructions to shorten the same reaction sequence", () => {
    const { recs } = refineRecommendations([rec({ text: "Shorten the reaction sequence between 0:14 and 0:19.", timestamps: [14, 19] }), rec({ text: "Trim the reaction shots at 0:15 so the demo arrives sooner.", timestamps: [15] })], ctx());
    expect(recs).toHaveLength(1);
  });
  it("merges several disclosure-visibility instructions", () => {
    const { recs } = refineRecommendations([rec({ text: "Increase the disclaimer's contrast." }), rec({ text: "Make the legal disclaimer larger and more legible." }), rec({ text: "Improve the readability of the fine print." })], ctx());
    expect(recs.length).toBeLessThanOrEqual(2);
  });
  it("does not merge different edits that share a moment", () => {
    const { recs } = refineRecommendations([rec({ text: "Add the logo to the frame at 0:05.", timestamps: [5] }), rec({ text: "Shorten the product demo at 0:05.", timestamps: [5] })], ctx());
    expect(recs).toHaveLength(2);
  });
  it("keeps edits at different moments apart", () => {
    const { recs } = refineRecommendations([rec({ text: "Add a caption at 0:02 naming the product.", timestamps: [2] }), rec({ text: "Add a caption at 0:40 naming the product.", timestamps: [40] })], ctx());
    expect(recs).toHaveLength(2);
  });
});

describe("contradictions", () => {
  it("reads what an instruction changes", () => {
    expect(intentsOf("Add captions and remove the music.")).toEqual(expect.arrayContaining([{ element: "caption", dir: "add" }, { element: "music", dir: "remove" }]));
    expect(intentsOf("Make the logo larger.")).toEqual([{ element: "logo", dir: "increase" }]);
  });
  it("never shows add and remove of the same element at the same moment", () => {
    const { recs, notes } = refineRecommendations([rec({ id: "x", text: "Add the logo to the opening frame.", priority: "high" }), rec({ id: "y", text: "Remove the logo from the opening frame.", priority: "low" })], ctx());
    expect(recs).toHaveLength(1);
    expect(recs[0].id).toBe("x");
    expect(notes.some((x) => x.code === "CONTRADICTION")).toBe(true);
    // Recorded for audit; the customer sees the one recommendation, not how it was chosen.
    expect(notes.find((x) => x.code === "CONTRADICTION")?.message).toMatch(/opposing suggestion/);
    expect(recs[0].notes?.join(" ") ?? "").not.toMatch(/opposing suggestion/);
  });
  it("keeps legitimate placement differences as one recommendation with per-placement guidance", () => {
    const { recs } = refineRecommendations(
      [
        rec({ id: "s", text: "Shorten the demo scene to fit the faster pace.", placements: ["Facebook & Instagram Stories"] }),
        rec({ id: "f", text: "Extend the demo scene so the feature is clear.", placements: ["Facebook & Instagram Feed"] }),
      ],
      ctx()
    );
    expect(recs).toHaveLength(1);
    expect(recs[0].actions.map((a) => a.text).join(" ")).toMatch(/For Meta Stories:.*For Meta Feed:/);
  });
});

describe("spatial reconciliation", () => {
  it("resolves a bottom CTA, a bottom margin and a crowded bottom as one layout change", () => {
    const { recs, notes } = refineRecommendations(
      [
        rec({ id: "cta", text: "Add a CTA near the bottom of the frame below the product." }),
        rec({ id: "sz", criteriaRaw: ["Placement framing and safe zones"], criteria: ["Placement framing and safe zones"], text: "Move key elements away from the bottom interface margin." }),
        rec({ id: "busy", text: "Simplify the bottom portion because it is already overcrowded." }),
      ],
      ctx()
    );
    expect(recs).toHaveLength(1);
    expect(recs[0].title).toBe("Add a call to action above the bottom safe zone");
    expect(recs[0].actions[0].text).toMatch(/call to action inside the safe area/);
    // One instruction, not the originals listed beneath it: "add a CTA near the bottom" never sits beside "keep the bottom clear".
    expect(recs[0].actions).toHaveLength(1);
    expect(recs[0].edit).not.toMatch(/near the bottom of the frame/);
    expect(notes.some((n) => n.code === "SPATIAL")).toBe(true);
  });

  it("keeps safety and label text when the bottom of a static is reworked (live 1804728437481065)", () => {
    const { recs } = refineRecommendations(
      [
        rec({ id: "cta", text: "Add a short direct CTA line near the bottom of the frame (e.g., 'Shop Now' or 'Get Yours Today') below the product, so the close asks for the purchase action." }),
        rec({ id: "sz", criteriaRaw: ["Placement framing and safe zones"], criteria: ["Placement framing and safe zones"], text: "Move the key text, logo or product inward so it clears the interface margins; the tightest moment is named in the evidence." }),
        rec({ id: "busy", text: "Simplify the bottom portion of the image to a single clean callout line (e.g., '6% Hydrogen Peroxide') instead of the dense label text block." }),
      ],
      ctx()
    );
    expect(recs).toHaveLength(1);
    expect(recs[0].edit).toBe("Rework the bottom of the frame as one change: move key content up out of the bottom interface margin, and add a short call to action (such as “Shop Now”) inside the safe area, above that margin rather than at the very bottom. Clear decorative clutter from that area so what remains reads at a glance. Keep any safety, label or disclosure text complete and legible.");
  });
});

describe("priority", () => {
  it("orders technical blockers, then weaknesses, and marks unscored advice optional", () => {
    const { recs } = refineRecommendations(
      [
        rec({ id: "opt", type: "refinement", criteriaRaw: [], criteria: [], text: "Try a warmer colour grade on the closing shot." }),
        rec({ id: "weak", criteriaRaw: ["Message clarity"], text: "State the benefit in the first line of on-screen text." }),
        rec({ id: "tech", kind: "technical", criteriaRaw: ["Aspect ratio"], criteria: ["Aspect ratio"], text: "Re-export in an aspect ratio the placement accepts.", priority: "high" }),
        rec({ id: "strong", criteriaRaw: ["Hook"], text: "Tighten the first two seconds of the hook." }),
      ],
      ctx()
    );
    expect(recs.map((r) => r.id)).toEqual(["tech", "weak", "strong", "opt"]);
    expect(recs[0].tier).toBe(1);
    expect(recs.find((r) => r.id === "opt")?.optional).toBe(true);
    expect(recs.find((r) => r.id === "strong")?.optional).toBe(true);
    expect(recs.find((r) => r.id === "weak")?.optional).toBe(false);
  });
  it("makes a hard-sell CTA conditional on an awareness campaign", () => {
    const { recs } = refineRecommendations([rec({ text: "Add a 'Shop now' end card." })], ctx({ objective: "awareness" }));
    expect(recs[0].actions[0].text).toMatch(/^If this creative should also prompt a direct response/);
  });
});

describe("evidence-aware claim policy (third pass)", () => {
  it("never offers a quantified result or a figure left to fill in", () => {
    expect(unsupportedClaim("Add '2 shades whiter in X days' beside the ingredient callout.")).not.toBeNull();
    expect(unsupportedClaim("Add a caption: whiter teeth in 7 days.")).not.toBeNull();
    expect(unsupportedClaim("Add 'N% saw results' to the end card.")).not.toBeNull();
    // No result claim in the creative: the invented figure is left out entirely.
    expect(refineRecommendations([rec({ title: "Add 2 shades whiter in X days", text: "Add '2 shades whiter in X days' beside the ingredient callout at 0:12." })], ctx({ corpus: "On-screen text: PAP+ formula. Enamel safe." })).recs).toHaveLength(0);
    // The creative claims a result: the edit is to state the verified version, never the invented figure.
    const { recs } = refineRecommendations([rec({ title: "Add 2 shades whiter in X days", text: "Add '2 shades whiter in X days' beside the ingredient callout at 0:12." })], ctx({ corpus: "On-screen text: PAP+ formula. Enamel safe. Visibly whiter teeth." }));
    const out = JSON.stringify(recs[0]);
    expect(out).not.toMatch(/shades whiter|X days/);
    expect(recs[0].actions[0].text).toBe("If verified product results are available, communicate the documented outcome and timeframe in their approved wording. Otherwise, let the product demonstration show the result without a stated figure or timeframe.");
    expect(recs[0].title).toBe("Support the product benefit with approved evidence");
  });
  it("sources an existing research reference instead of adding to it", () => {
    const corpus = "On-screen text: Clinically tested formula.";
    const { recs } = refineRecommendations([rec({ title: "Add 'tested in our in-house lab' to the research claim", text: "Add a caption saying tested in our in-house lab under the clinically tested line." })], ctx({ corpus }));
    expect(recs[0].actions[0].text).toBe("If supporting research is available, identify the test method or source alongside the existing research reference. Otherwise, keep the reference as it is and add no new claim to it.");
    expect(recs[0].title).toBe("Identify the test behind the claim");
    expect(JSON.stringify(recs[0])).not.toMatch(/in-house lab/);
  });
  it("covers comparisons, reviews, offers and ingredients, and accepts those the creative already makes", () => {
    expect(unsupportedClaim("Add 'whiter than the leading brand' to the hook.")).not.toBeNull();
    expect(unsupportedClaim("Add '4.8 out of 5 stars' to the end card.")).not.toBeNull();
    expect(unsupportedClaim("Add 'Free shipping today only' to the end card.")).not.toBeNull();
    expect(unsupportedClaim("Add 'peroxide-free' to the product shot.")).not.toBeNull();
    expect(unsupportedClaim("Add 'peroxide-free' to the product shot.", "Packaging reads: Peroxide-free whitening.")).toBeNull();
    // An ordinary edit that happens to use "contains" or "with" introduces no claim.
    expect(unsupportedClaim("Trim the section that contains the second reaction.")).toBeNull();
    expect(unsupportedClaim("Open with the product in hand.")).toBeNull();
  });
  it("describes, never quotes, an unobserved claim in summaries and benefits", () => {
    expect(withoutUnsupportedClaims("A line such as 'dentist recommended' would add authority.")).not.toMatch(/dentist recommended/);
    expect(withoutUnsupportedClaims("The creator says it is dentist recommended.", "The creator says it is dentist recommended.")).toMatch(/dentist recommended/);
  });
});

describe("semantic consolidation, conflicts and headings (third pass)", () => {
  it("merges two wordings of the same reaction-cluster edit into one recommendation with one instruction", () => {
    const a = rec({ text: "Cut the second reaction cluster at 0:16–0:24 down to a single reaction.", timestamps: [16, 24], criteriaRaw: ["Pacing"], criteria: ["Pacing"] });
    const b = rec({ text: "Trim one of the two near-identical reaction clusters at 0:16–0:24.", timestamps: [16, 24], criteriaRaw: ["Storytelling"], criteria: ["Storytelling"] });
    const { recs } = refineRecommendations([a, b], ctx({ assessment: assessment([strat("Pacing", "weak"), strat("Storytelling", "opportunity")]) }));
    expect(recs).toHaveLength(1);
    expect(recs[0].actions).toHaveLength(1);
    expect(recs[0].criteriaRaw.sort()).toEqual(["Pacing", "Storytelling"]);
  });
  it("merges the same cutaway suggested for two placements into one recommendation for both", () => {
    const a = rec({ text: "Insert a fake-vs-real packaging comparison cutaway during the 0:10–0:21 explanation.", timestamps: [10, 21], placements: ["Instagram Reels"] });
    const b = rec({ text: "Add a quick side-by-side of fake and real packaging while the creator explains, 0:10–0:21.", timestamps: [10, 21], placements: ["Instagram Stories"] });
    const { recs } = refineRecommendations([a, b], ctx());
    expect(recs).toHaveLength(1);
    expect(recs[0].placements.sort()).toEqual(["Instagram Reels", "Instagram Stories"]);
    expect(recs[0].actions).toHaveLength(1);
  });
  it("keeps two different edits at the same moment apart", () => {
    const a = rec({ text: "Add a caption naming the product at 0:05.", timestamps: [5] });
    const b = rec({ text: "Trim the pause before the product reveal at 0:05.", timestamps: [5] });
    expect(refineRecommendations([a, b], ctx()).recs).toHaveLength(2);
  });
  it("resolves 'enlarge the disclosure' against 'keep it at its current size' into one legible-disclosure instruction", () => {
    const a = rec({ text: "Increase the size of the affiliate disclosure so it reads on mobile." });
    const b = rec({ text: "Keep the affiliate disclosure at its current size." });
    const { recs, notes } = refineRecommendations([a, b], ctx());
    const disclosure = recs.filter((r) => /disclosure/i.test(r.edit));
    expect(disclosure).toHaveLength(1);
    expect(disclosure[0].actions[0].text).toBe("Retain the full disclosure wording and duration. Increase its size and contrast where necessary so it remains legible on mobile.");
    expect(disclosure[0].edit).not.toMatch(/current size/);
    expect(notes.some((x) => x.code === "CONTRADICTION")).toBe(true);
  });
  it("never shows a broken heading: no ellipsis, open quotation, generic noun or cut word", () => {
    for (const bad of ["Add a text", "Add a sequence", "Add a key on-screen text", "Add a small persistent brand wordmark or logo overlay onward r…", "Add a brief on-screen reference to what 'tested in clin…"]) expect(isGoodTitle(bad)).toBe(false);
    const { recs } = refineRecommendations([
      rec({ title: "Add a sequence", text: "Add a fake-vs-real packaging comparison sequence during the explanation at 0:10." }),
      rec({ title: "Add a small persistent brand wordmark or logo overlay onward r…", text: "Add a small persistent brand wordmark in the top corner from 0:03 onward, kept inside the safe zone." }),
      rec({ title: "Add a text", text: "Add a text overlay naming the product benefit in the opening frame." }),
    ], ctx());
    for (const r of recs) {
      expect(r.title).not.toMatch(/…|\.\.\.$|^Add an? (?:text|sequence)$/);
      expect(r.title.split(" ").length).toBeGreaterThanOrEqual(3);
    }
    const titles = recs.map((r) => r.title);
    expect(titles).toContain("Add a fake-vs-real packaging comparison sequence");
    expect(titles.some((t) => /^Add a small persistent brand wordmark/.test(t))).toBe(true);
    expect(titles.some((t) => /^Add a text overlay naming the product benefit/.test(t))).toBe(true);
  });
  it("does not let an optional refinement claim a failed check it does not address", () => {
    const { recs } = refineRecommendations([rec({ type: "refinement", text: "Test a warmer colour grade on the product shots.", criteriaRaw: [], criteria: [] })], ctx());
    expect(recs[0].optional).toBe(true);
    expect(recs[0].criteriaRaw).toEqual([]);
  });
  it("keeps every evidence reference when two recommendations merge", () => {
    const a = rec({ text: "Cut the second reaction cluster at 0:16–0:24 down to a single reaction.", timestamps: [16, 24], evidenceRefs: [{ id: "F@16", evidence: "Frame 0:16: second reaction" } as never] });
    const b = rec({ text: "Trim one of the two near-identical reaction clusters at 0:16–0:24.", timestamps: [16, 24], evidenceRefs: [{ id: "T@18", evidence: "Transcript 0:18: 'oh my god'" } as never] });
    const { recs } = refineRecommendations([a, b], ctx());
    expect(recs).toHaveLength(1);
    expect(recs[0].evidenceRefs).toHaveLength(2);
  });
});

// Regressions taken from the live HiSmile reports checked on 2026-12-15 (the stored strings, not invented ones).
describe("live regressions", () => {
  it("rewrites an in-house-lab claim the creative never makes, sourcing the research reference it does make (1508351223712889)", () => {
    // The corpus is only what the creative showed or said: here it mentions "hismile research", never a lab.
    const corpus = "Backed by hismile research \n PAP+ for deep stain removal";
    const { recs } = refineRecommendations([rec({ id: "lab", text: "At 0:17, add a short caption naming what 'hismile research' tested (e.g. 'tested in our in-house lab') to substantiate the authority cue." })], ctx({ corpus }));
    expect(recs[0].edit).toBe("If supporting research is available, identify the test method or source alongside the existing research reference. Otherwise, keep the reference as it is and add no new claim to it.");
    expect(recs[0].title).toBe("Identify the test behind the claim");
    expect(`${recs[0].title} ${recs[0].edit}`).not.toMatch(/in-house lab/i);
  });

  it("never suggests inventing study details such as how many patients were tested (809976442137003)", () => {
    const corpus = "These are the only purple strips I've tried and tested in clinic.";
    const { recs } = refineRecommendations([rec({ id: "n", text: "At 0:48 where the dentist holds the product, add a brief on-screen reference to what 'tested in clinic' involved (e.g. number of patients or a simple before/after split-screen) to back the spoken claim." })], ctx({ corpus }));
    expect(recs[0].edit).toBe("If supporting research is available, identify the test method or source alongside the existing research reference. Otherwise, keep the reference as it is and add no new claim to it.");
    expect(recs[0].edit).not.toMatch(/number of patients/);
  });

  it("writes complete headings from the instruction, never a cut fragment or a generic object", () => {
    const cases: [string, string][] = [
      ["Add a brand name overlay or verbal mention so view", "Add a brand name overlay or verbal mention (e.g. during the product box shots at 0:04-0:05 or 0:34) so viewers can identify who makes the product."],
      ["Add a sequence showing the before and", "Insert a brief side-by-side or split-screen comparison frame around 0:52-0:58 showing before and after teeth together to substantiate the whitening claim more concretely."],
      ["Move a condensed version", "Move a condensed version of the hydrogen-peroxide-free/PAP claim earlier, around 0:10-0:12 during the strip application, so the core message lands sooner."],
      ["Add a CTA", "At the close (around 0:58-1:01), add an on-screen and/or spoken CTA such as 'link in bio' or a product name plus purchase prompt."],
      ["Add a sequence", "Within 0:10-0:21, insert a brief cutaway (e.g. a close-up of the fake vs real packaging side by side) partway through the explanation to match the quicker visual rhythm Reels viewers expect."],
      ["Add a text overlay", "Add a text overlay at 0:00 such as 'Fruit stands in for teeth — whitening strip test' to anchor the curiosity-gap immediately."],
      ["Add a logo", "Add a small persistent Hismile logo in the top corner from 0:00 so the brand is recognisable before 0:52."],
    ];
    for (const [title, edit] of cases) {
      const { recs } = refineRecommendations([rec({ title, text: edit, edit })], ctx());
      const t = recs[0].title;
      expect(isGoodTitle(t), t).toBe(true);
      expect(t).not.toMatch(/\b(?:so view|before and|andor)\b|^Add a (?:text overlay|logo|sequence|CTA)$|^Move a condensed version$/);
      expect(t).not.toMatch(/\bcta\b/);
    }
  });

  it("never heads a recommendation with only the name of its scoring check", () => {
    const { recs } = refineRecommendations([rec({ title: "Improve platform-native execution", text: "For a Stories cut, trim or compress the 0:00-0:30 setup to reach the first visible whitening result faster.", criteria: ["Platform-native execution"], criteriaRaw: ["Platform-native execution"] })], ctx());
    expect(recs[0].title).not.toBe("Improve platform-native execution");
    expect(isGoodTitle(recs[0].title)).toBe(true);
  });

  it("keeps an on-screen text line apart from a visual cutaway at the same moment, and joins the cutaway to its twin (809976442137003, second check)", () => {
    const { recs } = refineRecommendations(
      [
        rec({ id: "txt", type: "refinement", placements: ["Meta Stories"], timestamps: [10, 16], title: "Add on-screen text", text: "At 0:10, add a short on-screen text line summarising 'Fake strips ≠ Hismile V34' alongside the existing 'from Hismile' / 'from Temu' captions so the contrast is explicit the moment it appears." }),
        rec({ id: "reels", type: "refinement", placements: ["Meta"], timestamps: [10, 16], title: "Add a sequence", text: "Within 0:10-0:21, insert a brief cutaway (e.g. a close-up of the fake vs real packaging side by side) partway through the explanation to match the quicker visual rhythm Reels viewers expect." }),
        rec({ id: "stories", type: "refinement", placements: ["Meta Stories"], timestamps: [10, 16], title: "Improve platform-native execution", text: "Within 0:10-0:21, add a quick visual insert (e.g. side-by-side fake vs real packaging graphic) to break up the single static shot for Stories' faster tapping behaviour." }),
      ],
      ctx()
    );
    expect(recs).toHaveLength(2);
    const text = recs.find((r) => r.edit.includes("on-screen text line"))!;
    const cut = recs.find((r) => r.edit.includes("cutaway"))!;
    expect(text.edit).not.toMatch(/visual insert/);
    expect(cut.placements).toEqual(expect.arrayContaining(["Meta", "Meta Stories"]));
    expect(isGoodTitle(text.title) && !/^Add on-screen text$/.test(text.title)).toBe(true);
  });

  it("folds a disclaimer-contrast edit into the legible-disclosure recommendation (809976442137003, 1367462695462883)", () => {
    const { recs } = refineRecommendations(
      [
        rec({ id: "keep", type: "refinement", text: "Reduce the size of the 'Temporary results, results may vary, staff results' disclaimer so it does not undercut the proof." }),
        rec({ id: "contrast", type: "refinement", text: "At 0:37 (and its repeats at 0:48, 0:53), increase the contrast (e.g. white text with a solid dark background bar) of the disclaimer text so it is as legible as the primary subtitles." }),
      ],
      ctx()
    );
    expect(recs).toHaveLength(1);
    expect(recs[0].title).toBe("Keep the disclosure fully legible");
  });

  it("reads 'consider a shorter cut' and 'vary the line' as instructions, and never ends a heading on 'during' or 'such' (1508351223712889, 984539801068114)", () => {
    const t = (text: string, title: string) => refineRecommendations([rec({ title, text })], ctx()).recs[0].title;
    expect(t("For Stories, consider a shorter cut leading faster to the 0:41 offer card to suit tap-through behavior.", "Shorten the offer")).not.toBe("Shorten the offer");
    expect(t("Add a brief on-screen summary line (e.g. 'PAP = deep stain removal, V34 = instant color correction') during 0:06-0:23 so muted viewers get the same explanation as listeners.", "Add a brief on-screen summary line during")).not.toMatch(/\bduring$/);
    expect(t("Add a text overlay at 0:00 such as 'Fruit stands in for teeth — whitening strip test' to anchor the curiosity-gap immediately.", "Add a text overlay")).not.toMatch(/\bsuch$/);
    expect(t("At 1:05 vary the reaction line from 'Oh my god, look at the difference!' to reinforce a new piece of information rather than repeating the earlier reveal phrasing.", "Improve sound-on and sound-off experience")).toMatch(/^Vary the reaction line/);
  });

  it("reads bracketed moment lists as plain moments (1367462695462883)", () => {
    expect(humaniseRefs("No call to action appears in the final seconds ( (at 0:57), (at 1:00)).")).toBe("No call to action appears in the final seconds (at 0:57 and 1:00).");
  });

  it("merges the Reels and Stories cutaway into one recommendation (809976442137003)", () => {
    const { recs } = refineRecommendations(
      [
        rec({ id: "reels", type: "refinement", placements: ["Meta"], timestamps: [10, 16], title: "Add a sequence", text: "Within 0:10-0:21, insert a brief cutaway (e.g. a close-up of the fake vs real packaging side by side) partway through the explanation to match the quicker visual rhythm Reels viewers expect." }),
        rec({ id: "stories", type: "refinement", placements: ["Meta Stories"], timestamps: [10, 16], title: "Improve platform-native execution", text: "Within 0:10-0:21, add a quick visual insert (e.g. side-by-side fake vs real packaging graphic) to break up the single static shot for Stories' faster tapping behaviour." }),
      ],
      ctx()
    );
    expect(recs).toHaveLength(1);
    expect(recs[0].placements).toEqual(expect.arrayContaining(["Meta", "Meta Stories"]));
  });
});
