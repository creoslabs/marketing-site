import { describe, expect, it } from "vitest";
import type { Platform } from "@/app/signal/data";
import { refineRecommendations } from "../rec-refine";
import { assembleV3 } from "./assemble";
import { accountForWeaknesses, experimentAsInstruction, materialWeaknesses, withWeaknessCoverage } from "./coverage";
import { fixtureEvidence, fixtureJudgements } from "./fixtures";
import { v3Recommendations, v3TestIdeas } from "./view";

// Production, 17 Dec: a static for a sales objective scored its call to action 0/100; its summary named the missing call to action as
// the main issue; the only place adding one appeared was a creative experiment. Every material weakness must be accounted for by a
// recommended change. These cases are built independently of the HiSmile data: other categories, objectives and wordings.
const REELS: Platform = "Facebook & Instagram Reels";
const keys = { evidence: "e", assessment: "a" };
const build = (over: Parameters<typeof fixtureJudgements>[1], alternativeTests?: { idea: string; rationale: string; evidenceIds: string[] }[], objective: "sales" | "awareness" = "sales") => {
  const j = fixtureJudgements([REELS], over);
  if (alternativeTests) j.alternativeTests = alternativeTests;
  return assembleV3({ evidence: fixtureEvidence(), judgements: j, placements: [REELS], objective, brand: null, keys });
};
const refine = (recs: ReturnType<typeof v3Recommendations>) => refineRecommendations(recs, { assessment: { platform: "x", objective: "general", technical: [], strategic: [], evidence: {} } as never, corpus: "" }).recs;
const run = (a: ReturnType<typeof build>) => {
  const c = withWeaknessCoverage(a);
  const recs = refine(v3Recommendations(c.assessment, "sales"));
  return { ...c, ...accountForWeaknesses(recs, c.assessment), ideas: v3TestIdeas(c.assessment) };
};
const ctaNone = { cta_objective: { level: 0 as const, issues: [], rationale: "For a sales objective the creative needs to ask for the purchase; nothing on screen or in speech does." } };

describe("every material weakness has a recommended change", () => {
  it("makes the model's experiment on the weakness a recommended change, and takes it out of the experiments", () => {
    const a = build(ctaNone, [{ idea: "Test adding a direct call-to-action line such as 'Shop now' near the end card.", rationale: "There is no ask.", evidenceIds: [] }]);
    expect(materialWeaknesses(a).map((w) => w.id)).toContain("cta_objective");
    // The defect: without the coverage step the CTA weakness has no recommended change at all.
    expect(refine(v3Recommendations(a, "sales")).some((x) => x.criteria.includes("CTA and objective alignment") && !x.optional)).toBe(false);
    const r = run(a);
    const cta = r.recs.find((x) => x.criteria.includes("CTA and objective alignment"));
    expect(cta, "a recommended change for the call to action").toBeTruthy();
    expect(cta!.optional).toBeFalsy();
    expect(cta!.edit).toMatch(/^Add a direct call-to-action line/);
    expect(r.ideas.some((i) => /call-to-action/.test(i))).toBe(false);
    expect(r.entries.find((e) => e.category === "cta_objective")?.status).toBe("covered");
  });
  it("writes one from the category's rationale when there is no experiment on it", () => {
    const r = run(build(ctaNone, [{ idea: "Test a version that opens on the result.", rationale: "x", evidenceIds: [] }]));
    const cta = r.recs.find((x) => x.criteria.includes("CTA and objective alignment"));
    expect(cta?.optional).toBeFalsy();
    expect(cta?.edit).toMatch(/ask for the purchase/);
    expect(r.added.find((x) => x.category === "cta_objective")?.status).toBe("from_rationale");
  });
  it("never makes a whole other version an edit", () => {
    expect(experimentAsInstruction("Test a short animated version of this concept for Reels.")).toBeNull();
    expect(experimentAsInstruction("Test a version where the presenter speaks first.")).toBeNull();
    expect(experimentAsInstruction("Test adding a clear purchase prompt over the final frame.")).toBe("Add a clear purchase prompt over the final frame.");
    expect(experimentAsInstruction("Try moving the logo into the first second.")).toBe("Move the logo into the first second.");
  });
  it("leaves a weakness that already has a recommended change as it is", () => {
    const a = build({ product_brand: { level: 1 } });
    const before = a.findings.filter((f) => f.category === "product_brand").length;
    const c = withWeaknessCoverage(a);
    expect(c.assessment.findings.filter((f) => f.category === "product_brand").length).toBe(before);
    expect(c.added.find((x) => x.category === "product_brand")).toBeUndefined();
  });
  it("does not count a strong or adequate category as a weakness", () => {
    const ids = materialWeaknesses(build({})).map((w) => w.id);
    expect(ids).not.toContain("message_clarity");
    expect(ids).not.toContain("hook");
  });
  it("covers an awareness creative's weak hook as well as a sales creative's missing ask", () => {
    const r = run(build({ hook: { level: 1, issues: [], rationale: "The first second shows a static product shot with no reason to keep watching." } }, [], "awareness"));
    const hook = r.recs.find((x) => x.criteria.includes("Hook effectiveness"));
    expect(hook?.optional).toBeFalsy();
  });
  it("makes an optional refinement the recommended change when it is the weakness's only action", () => {
    const recs = [{ id: "r1", criteria: ["CTA and objective alignment"], criteriaRaw: ["CTA and objective alignment"], optional: true, notes: [] }] as never;
    const out = accountForWeaknesses(recs, build(ctaNone));
    expect(out.recs[0].optional).toBe(false);
    expect(out.entries.find((e) => e.category === "cta_objective")?.status).toBe("promoted_optional");
  });
  it("never changes a score", () => {
    const a = build(ctaNone);
    const c = withWeaknessCoverage(a);
    expect(c.assessment.readiness).toBe(a.readiness);
    expect(c.assessment.strategy.map((s) => s.points)).toEqual(a.strategy.map((s) => s.points));
  });
});

describe("an action written from a rationale is an instruction, not a note on the scale", () => {
  it("leaves out what the rationale says about levels", () => {
    const a = build({ cta_objective: { level: 0, issues: [], rationale: "The close never asks for the purchase, which keeps this from the top level." } }, []);
    const f = withWeaknessCoverage(a).assessment.findings.find((x) => x.category === "cta_objective");
    expect(f?.edit).toMatch(/asks for the purchase/);
    expect(f?.edit).not.toMatch(/level/);
  });
});
