import { describe, expect, it } from "vitest";
import { OBJECTIVE_WEIGHTS } from "@/app/signal/methodology";
import type { Criterion } from "@/app/signal/data";
import { CAROUSEL_STANDARD_CHECKS, assessCarousel, carouselMeasuredCriteria, carouselTechnical, combineSlideVerdicts } from "./carousel-assess";
import { tidyCarousel } from "./claude";

type V = Criterion["verdict"] | null;
const sq = { width: 1080, height: 1080 };

describe("combining a check judged slide by slide", () => {
  const cases: [V[], V][] = [
    [["pass", "pass", "pass"], "pass"],
    [["pass", "partial", "pass"], "partial"],
    // One Weak slide in the middle is an Opportunity, not a failure.
    [["pass", "fail", "pass"], "partial"],
    [["pass", "pass", "pass", "fail", "pass"], "partial"],
    // The opening or the closing slide Weak makes it Weak.
    [["fail", "pass", "pass"], "fail"],
    [["pass", "pass", "fail"], "fail"],
    // Half or more Weak makes it Weak.
    [["pass", "fail", "fail", "pass"], "fail"],
    [["pass", "fail", "partial", "pass"], "partial"],
    // A slide that could not be assessed is left out, and a check with none assessed is not assessed.
    [["pass", null, "pass"], "pass"],
    [[null, null], null],
    [[], null],
  ];
  for (const [verdicts, expected] of cases) {
    it(`${JSON.stringify(verdicts)} -> ${expected}`, () => expect(combineSlideVerdicts(verdicts)).toBe(expected));
  }
  it("does not treat an unassessed opening slide as Weak", () => {
    expect(combineSlideVerdicts([null, "pass", "pass"])).toBe("pass");
  });
});

describe("the measured checks", () => {
  it("passes a tidy set of square slides", () => {
    const c = carouselMeasuredCriteria("Meta Feed", [sq, sq, sq]);
    expect(c.map((x) => [x.name, x.verdict])).toEqual([["Slide count", "pass"], ["Slides share one shape", "pass"], ["Aspect ratio fit", "pass"], ["Resolution quality", "pass"]]);
  });
  it("makes mixed shapes an Opportunity and names the shapes, never a failure", () => {
    const c = carouselMeasuredCriteria("Meta Feed", [sq, { width: 1080, height: 1350 }, sq]);
    const shape = c.find((x) => x.name === "Slides share one shape")!;
    expect(shape.verdict).toBe("partial");
    expect(shape.evidence).toMatch(/1:1/);
    expect(shape.evidence).toMatch(/4:5/);
    expect(c.every((x) => x.verdict !== "fail")).toBe(true);
  });
  it("counts slides against 2 to 10", () => {
    expect(carouselMeasuredCriteria("Meta Feed", Array(10).fill(sq))[0].verdict).toBe("pass");
    expect(carouselMeasuredCriteria("Meta Feed", Array(11).fill(sq))[0].verdict).toBe("partial");
    expect(carouselMeasuredCriteria("Meta Feed", [sq])[0].verdict).toBe("partial");
  });
  it("lets the smallest slide decide resolution and says which", () => {
    const c = carouselMeasuredCriteria("Meta Feed", [sq, { width: 600, height: 600 }, sq]);
    const r = c.find((x) => x.name === "Resolution quality")!;
    expect(r.verdict).toBe("partial");
    expect(r.evidence).toMatch(/slide 2/);
  });
  it("flags a slide whose shape is off the placement's guidance", () => {
    const c = carouselMeasuredCriteria("Meta Feed", [sq, { width: 1920, height: 1080 }]);
    expect(c.find((x) => x.name === "Aspect ratio fit")!.evidence).toMatch(/slide 2 is 16:9/);
  });
});

describe("the technical requirements", () => {
  it("checks every slide and the worst result decides, naming the slide", () => {
    const ok = carouselTechnical("Meta Feed", [sq, sq]);
    const withBad = carouselTechnical("Meta Feed", [sq, { width: 300, height: 100 }]);
    expect(withBad).toHaveLength(ok.length);
    const rank = { fail: 3, unverified: 2, pass: 1, na: 0 } as const;
    withBad.forEach((r, i) => expect(rank[r.status]).toBeGreaterThanOrEqual(rank[ok[i].status]));
    expect(withBad.some((r) => /^slide 2:/.test(r.evidence))).toBe(true);
  });
});

// A complete, healthy judgement of a carousel: every sequence and slide check Strong.
const judged = (over: Partial<Record<string, Criterion["verdict"]>> = {}): Criterion[] =>
  ["Opening slide", "Sequence flow", "Closing action", "Message per slide", "Visual consistency", "On-screen text legibility", "Product framing & legibility", "Safe-zone overlap"].map((name) => ({ name, tier: 2 as const, verdict: over[name] ?? "pass", evidence: `Evidence for ${name}` }));

describe("assessing a carousel", () => {
  const slides = [sq, sq, sq];
  const all = (over: Partial<Record<string, Criterion["verdict"]>> = {}) => [...judged(over), ...carouselMeasuredCriteria("Meta Feed", slides)];

  it("scores a healthy carousel high and counts every standard check as assessed", () => {
    const a = assessCarousel({ platform: "Meta Feed", criteria: all(), slides });
    expect(a.strategicScore).toBe(100);
    expect(a.readiness).toBeGreaterThanOrEqual(90);
    expect(a.evidence.assessed).toBe(CAROUSEL_STANDARD_CHECKS.length);
    expect(a.evidence.provisional).toBe(false);
  });

  it("is lowered by a weak opening slide and says so in the results", () => {
    const strong = assessCarousel({ platform: "Meta Feed", criteria: all(), slides });
    const weak = assessCarousel({ platform: "Meta Feed", criteria: all({ "Opening slide": "fail" }), slides });
    expect(weak.readiness).toBeLessThan(strong.readiness);
    expect(weak.strategic.find((r) => r.name === "Opening slide")!.status).toBe("weak");
  });

  it("uses the existing weighting: the opening slide weighs what the Hook category weighs for the objective", () => {
    for (const objective of ["general", "awareness", "sales"] as const) {
      const a = assessCarousel({ platform: "Meta Feed", objective, criteria: all(), slides });
      expect(a.strategic.find((r) => r.name === "Opening slide")!.weight).toBe(OBJECTIVE_WEIGHTS[objective].Hook);
      expect(a.strategic.find((r) => r.name === "Closing action")!.weight).toBe(OBJECTIVE_WEIGHTS[objective].Message);
    }
  });

  it("never lets a guideline about the files read as Weak", () => {
    const mixed = [sq, { width: 1080, height: 1350 }, ...Array(10).fill(sq)];
    const a = assessCarousel({ platform: "Meta Feed", criteria: [...judged(), ...carouselMeasuredCriteria("Meta Feed", mixed)], slides: mixed });
    for (const name of ["Slides share one shape", "Slide count", "Aspect ratio fit", "Resolution quality"]) {
      expect(a.strategic.find((r) => r.name === name)!.status, name).not.toBe("weak");
    }
  });

  it("does not add its own aspect ratio or resolution check on top of the carousel ones", () => {
    const a = assessCarousel({ platform: "Meta Feed", criteria: all(), slides });
    expect(a.strategic.filter((r) => r.name === "Aspect ratio fit")).toHaveLength(1);
    expect(a.strategic.filter((r) => r.name === "Resolution quality")).toHaveLength(1);
  });

  it("calls the score provisional when too few checks could be assessed", () => {
    const a = assessCarousel({ platform: "Meta Feed", criteria: [judged()[0]], slides });
    expect(a.evidence.insufficient).toBe(true);
  });
});

// What the model's answer is made into before anything is scored.

describe("tidying the model's answer", () => {
  const topFix = { title: "Lead with the benefit", body: "x", addressesCriteria: ["Opening slide"], timestamps: [] as number[], benefit: "y", priority: "high" as const };
  const slide = (n: number, verdict = "pass") => ({ slide: n, message: { verdict, evidence: "m" }, legibility: { verdict, evidence: "l" }, product: { verdict, evidence: "p" }, topClearancePct: 12, bottomClearancePct: 15 });
  const base = (over: Record<string, unknown> = {}) => ({ sequence: [{ name: "Opening slide", verdict: "pass" as const, evidence: "e" }], slides: [slide(1), slide(2), slide(3)], findings: [], topFix, ...over });

  it("returns one entry per slide, in order, however the model numbered them", () => {
    const out = tidyCarousel(base({ slides: [slide(3), slide(1), slide(2)] }), 3);
    expect(out.slides.map((s) => s.slide)).toEqual([1, 2, 3]);
  });
  it("reads anything but pass, partial or fail as not assessed", () => {
    const out = tidyCarousel(base({ slides: [slide(1, "not_assessed"), slide(2, "maybe"), slide(3)] }), 3);
    expect(out.slides.map((s) => s.message.verdict)).toEqual([null, null, "pass"]);
  });
  it("drops a finding about a slide that does not exist and keeps the rest", () => {
    const f = (slideNo: number) => ({ slide: slideNo, marker: "B" as const, criterion: "Opening slide", body: "b", region: { top: 0, left: 0, width: 10, height: 10 } });
    const out = tidyCarousel(base({ findings: [f(0), f(2), f(9), f(1.5)] }), 3);
    expect(out.findings.map((x) => x.slide)).toEqual([2]);
  });
  it("keeps only the four sequence checks", () => {
    const out = tidyCarousel(base({ sequence: [{ name: "Opening slide", verdict: "pass", evidence: "e" }, { name: "Made up", verdict: "fail", evidence: "e" }] }), 3);
    expect(out.sequence.map((c) => c.name)).toEqual(["Opening slide"]);
  });
  it("clamps clearance to 0-100 and treats a missing number as plenty of room", () => {
    const s = { ...slide(1), topClearancePct: 250, bottomClearancePct: Number.NaN };
    const out = tidyCarousel(base({ slides: [s, slide(2), slide(3)] }), 3);
    expect([out.slides[0].topClearancePct, out.slides[0].bottomClearancePct]).toEqual([100, 100]);
  });
});
