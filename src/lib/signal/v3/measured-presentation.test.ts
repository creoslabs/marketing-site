import { describe, expect, it } from "vitest";
import { withCurrentMeasuredFindings } from "@/app/signal/live-data";
import type { FindingV3, V3Assessment } from "./types";

// SIG-033 / SIG-020 on stored reports: Signal's measured findings are presented by today's rules only when re-deriving the stored record
// gives the same scores; the score is always the stored one, and model findings stay as recorded.

const finding = (id: string, title: string, source: FindingV3["source"]): FindingV3 => ({ id, class: "execution", title, edit: title, problem: "", category: "pacing_duration", requirement: null, evidenceIds: [], evidence: [], timestamps: [], placements: [], impact: 1, priority: "medium", source });
const assessment = (readiness: number, findings: FindingV3[]): V3Assessment => ({ readiness, placements: [{ placement: "TikTok", readiness }], findings } as unknown as V3Assessment);

describe("measured findings on stored reports", () => {
  const stored = assessment(62, [finding("j-pace-0", "Trim the pause", "model"), finding("m-pacing_duration-duration", "Cut a version of 34 seconds or less", "measured")]);
  it("uses today's wording when the scores match", () => {
    const again = assessment(62, [finding("j-pace-0", "Model text re-derived", "model"), finding("m-pacing_duration-duration", "Cut a 15-second version for TikTok", "measured")]);
    const out = withCurrentMeasuredFindings(stored, again);
    expect(out.findings.map((f) => f.title)).toEqual(["Trim the pause", "Cut a 15-second version for TikTok"]);
    expect(out.readiness).toBe(62);
  });
  it("keeps the record when the re-derivation scores differently, or there is none", () => {
    const again = assessment(60, [finding("m-pacing_duration-duration", "Cut a 15-second version for TikTok", "measured")]);
    expect(withCurrentMeasuredFindings(stored, again)).toBe(stored);
    expect(withCurrentMeasuredFindings(stored, null)).toBe(stored);
  });
});
