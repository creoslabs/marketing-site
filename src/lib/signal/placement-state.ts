import { STRATEGIC_WEIGHT, TECHNICAL_WEIGHT, type Assessment, type StrategicResult } from "@/app/signal/methodology";
import { technicalBasis, type TechnicalBasis } from "@/app/signal/presentation";
import type { Platform } from "@/app/signal/data";

// The one description of a placement that every placement-scoped part of a report reads: the hero, the placement cards, the score
// breakdown, the sticky score. Built only from the saved assessment for that placement, so the counts, the score and the technical
// status cannot disagree with each other or with another placement's.

export type PlacementState = {
  platform: Platform;
  // The saved readiness for this placement (the stored score where one exists), and the two parts it blends.
  readiness: number;
  strategicScore: number;
  technicalScore: number | null;
  technical: {
    applicable: number;
    verified: number;
    met: number;
    failed: number;
    unverified: number;
    // "incomplete" = nothing could be verified; "partial" = some could.
    status: "verified" | "partial" | "incomplete" | "failed" | "none";
    basis: TechnicalBasis;
  };
  strategic: {
    // Checks that are scored (applicable and assessed).
    scored: number;
    strong: number;
    opportunity: number;
    weak: number;
    unverified: number;
    // Set aside, as not applicable or as an optional technique. Never scored, never a weakness.
    setAside: number;
  };
  // The weighting the methodology defaults to, and the weighting this assessment actually used.
  weighting: { default: { strategic: number; technical: number }; effective: { strategic: number; technical: number }; reason: string | null };
  // Up to three of each, for summaries. Strengths are verified; improvements are weak first, then opportunities. Neither includes
  // anything not applicable or unverified.
  strengths: StrategicResult[];
  improvements: StrategicResult[];
};

const byWeight = (a: StrategicResult, b: StrategicResult) => b.weight - a.weight;

export function placementState(a: Assessment): PlacementState {
  const applicable = a.technical.filter((t) => t.status !== "na");
  const met = applicable.filter((t) => t.status === "pass").length;
  const failed = applicable.filter((t) => t.status === "fail").length;
  const unverified = applicable.filter((t) => t.status === "unverified").length;
  const verified = met + failed;
  const basis = technicalBasis(a);
  const status: PlacementState["technical"]["status"] = applicable.length === 0 ? "none" : failed > 0 ? "failed" : verified === 0 ? "incomplete" : unverified > 0 ? "partial" : "verified";

  const count = (s: string) => a.strategic.filter((r) => r.status === s).length;
  const strong = a.strategic.filter((r) => r.status === "strong").sort(byWeight);
  const weak = a.strategic.filter((r) => r.status === "weak").sort(byWeight);
  const opp = a.strategic.filter((r) => r.status === "opportunity").sort(byWeight);

  const noTechnical = a.technicalPassRate === null;
  return {
    platform: a.platform,
    readiness: a.readiness,
    strategicScore: a.strategicScore,
    technicalScore: a.technicalPassRate,
    technical: { applicable: applicable.length, verified, met, failed, unverified, status, basis },
    strategic: { scored: strong.length + weak.length + opp.length, strong: strong.length, opportunity: opp.length, weak: weak.length, unverified: count("unverified"), setAside: count("na") },
    weighting: {
      default: { strategic: Math.round(STRATEGIC_WEIGHT * 100), technical: Math.round(TECHNICAL_WEIGHT * 100) },
      // With nothing verified the readiness is the strategic score alone (readinessOf), so that is what is reported: never an assumed split.
      effective: noTechnical ? { strategic: 100, technical: 0 } : { strategic: Math.round(STRATEGIC_WEIGHT * 100), technical: Math.round(TECHNICAL_WEIGHT * 100) },
      reason: noTechnical ? (applicable.length === 0 ? "No technical requirement applies to this placement." : "No applicable technical requirement could be verified, so the score rests on the strategic assessment alone.") : null,
    },
    strengths: strong.slice(0, 3),
    improvements: [...weak, ...opp].slice(0, 3),
  };
}

export const TECH_STATUS_LABEL: Record<PlacementState["technical"]["status"], string> = {
  verified: "Verified",
  partial: "Partly verified",
  incomplete: "Not verified",
  failed: "Requirement not met",
  none: "None apply",
};
