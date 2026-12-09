import { describe, expect, it } from "vitest";
import { findingOutcome } from "./finding-outcome";
import type { Assessment } from "../../methodology";

const a = (strategic: [string, string][], technical: [string, string][] = []) =>
  ({ strategic: strategic.map(([name, status]) => ({ name, status })), technical: technical.map(([name, status]) => ({ name, status })) }) as unknown as Assessment;

describe("finding outcome", () => {
  const assessment = a(
    [["Strong check", "strong"], ["Weak check", "weak"], ["Opportunity check", "opportunity"], ["Set aside", "na"], ["Unverified", "unverified"]],
    [["Aspect ratio", "pass"], ["Resolution", "fail"]]
  );
  it("a flagged finding on a weak or opportunity check is a problem", () => {
    expect(findingOutcome("Weak check", true, assessment)).toEqual({ failure: true, note: false });
    expect(findingOutcome("Opportunity check", true, assessment)).toEqual({ failure: true, note: false });
    expect(findingOutcome("Resolution", true, assessment)).toEqual({ failure: true, note: false });
  });
  it("an unflagged finding on a Strong or Pass check is a strength", () => {
    expect(findingOutcome("Strong check", false, assessment)).toEqual({ failure: false, note: false });
    expect(findingOutcome("Aspect ratio", false, assessment)).toEqual({ failure: false, note: false });
  });
  it("a flagged finding on a Strong check is no longer a problem, and is kept as a strength", () => {
    expect(findingOutcome("Strong check", true, assessment)).toEqual({ failure: false, note: false });
  });
  it("a finding on a check that was set aside or could not be verified is an observation, never a strength", () => {
    expect(findingOutcome("Set aside", true, assessment)).toEqual({ failure: false, note: true });
    expect(findingOutcome("Set aside", false, assessment)).toEqual({ failure: false, note: true });
    expect(findingOutcome("Unverified", true, assessment)).toEqual({ failure: false, note: true });
  });
  it("an unflagged finding on a weak check is an observation, not a strength", () => {
    expect(findingOutcome("Weak check", false, assessment)).toEqual({ failure: false, note: true });
  });
  it("a finding that names no assessed check keeps the label it was given", () => {
    expect(findingOutcome("Something else", false, assessment)).toEqual({ failure: false, note: false });
    expect(findingOutcome("Something else", true, assessment)).toEqual({ failure: true, note: false });
  });
});
