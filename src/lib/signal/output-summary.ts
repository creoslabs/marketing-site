import type { Platform } from "@/app/signal/data";
import { PLATFORM_LABEL } from "@/app/signal/data";
import type { Assessment } from "@/app/signal/methodology";
import type { Recommendation } from "@/app/signal/presentation";
import type { CreativeContext } from "./applicability";
import { adaptationNote, contextRows, setAsideCriteria, type ContextRow, type SetAside } from "./context-summary";
import { strategicHeadline } from "./headline";
import { placementState, TECH_STATUS_LABEL, type PlacementState } from "./placement-state";

// The single description of an analysis that every output reads: the internal report, the client report, the PDF, and anything
// else that shows a score or a count. It is built only from the saved assessments and the validated recommendations, so two
// outputs of the same analysis cannot disagree. An output decides how to present it and what to leave out; it does not recompute it.
export type OutputSummary = {
  methodologyVersion: string;
  // The headline: the primary placement's stored score.
  primary: { platform: Platform; label: string; score: number };
  placements: {
    platform: Platform;
    label: string;
    isPrimary: boolean;
    readiness: number;
    technical: { status: PlacementState["technical"]["status"]; label: string; line: string; verified: number; applicable: number };
    strategic: PlacementState["strategic"];
    weighting: PlacementState["weighting"]["effective"];
    weightingReason: string | null;
  }[];
  // The conclusion written from the primary placement's findings, the same in every output.
  headline: { headline: string; summary: string };
  recommendations: { total: number; scored: number; refinement: number };
  context: { rows: ContextRow[]; note: string | null; confidence: "high" | "medium" | "low" | null } | null;
  setAside: SetAside[];
  testIdeas: string[];
};

export function outputSummary(d: {
  storedScore: number;
  assessments: Assessment[];
  recommendations: Recommendation[];
  creativeContext: CreativeContext | null;
  objective: string | null;
  testIdeas: string[];
}): OutputSummary {
  const primary = d.assessments[0];
  const states = d.assessments.map(placementState);
  const ctx = contextRows(d.creativeContext, d.objective);
  return {
    methodologyVersion: primary.methodologyVersion,
    // The stored score is the headline: with several placements it is their average, so it is not labelled as the first placement's.
    primary: { platform: primary.platform, label: d.assessments.length > 1 ? `Average of ${d.assessments.length} placements` : PLATFORM_LABEL[primary.platform], score: d.storedScore },
    placements: states.map((s, i) => ({
      platform: s.platform,
      label: PLATFORM_LABEL[s.platform],
      isPrimary: i === 0,
      readiness: s.readiness,
      technical: { status: s.technical.status, label: TECH_STATUS_LABEL[s.technical.status], line: s.technical.basis.line, verified: s.technical.verified, applicable: s.technical.applicable },
      strategic: s.strategic,
      weighting: s.weighting.effective,
      weightingReason: s.weighting.reason,
    })),
    headline: strategicHeadline(states[0], d.recommendations.find((r) => !r.optional)?.title ?? null),
    recommendations: { total: d.recommendations.length, scored: d.recommendations.filter((r) => r.type === "scored" && !r.optional).length, refinement: d.recommendations.filter((r) => r.type === "refinement" || r.optional).length },
    context: ctx.rows.length > 0 ? { rows: ctx.rows, note: adaptationNote(primary.strategic), confidence: ctx.confidence } : null,
    setAside: setAsideCriteria(primary.strategic),
    testIdeas: d.testIdeas,
  };
}
