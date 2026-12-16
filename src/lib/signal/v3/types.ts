// Methodology 3.0.0: the canonical assessment. One object, saved with the analysis (analysis_meta.v3), that the report, dashboard,
// library, Compare, Insights, shared reports and the PDF all read through view.ts. Pure types.

import type { Objective, TechnicalResult } from "@/app/signal/methodology";
import type { Platform } from "@/app/signal/data";
import type { CategoryId, Component, FindingClass, Level } from "./config";
import type { MomentKey, Understanding } from "./evidence";

export type CategoryStatus = "assessed" | "not_applicable" | "unverified";

export type CheckResult = {
  id: string;
  label: string;
  status: CategoryStatus;
  level: Level | null;
  evidence: string;
  evidenceIds: string[];
  source: "measured" | "guideline" | "rubric";
};

export type CategoryResult = {
  id: CategoryId;
  label: string;
  component: Component;
  // Nominal share of its component, in percent (config), and the share it actually carried once excluded categories were set aside.
  weight: number;
  effectiveWeight: number;
  status: CategoryStatus;
  // 0-100, from the level(s). Null unless assessed.
  points: number | null;
  level: Level | null;
  checks: CheckResult[];
  // What was observed, and why that earns the level. Kept apart so an observation is never mistaken for a verdict.
  observation: string;
  rationale: string;
  evidenceIds: string[];
  // Why it was set aside or could not be verified.
  reason: string | null;
  source: "measured" | "rubric" | "mixed";
  // For a category that depends on context: whether that context was verified (an approved brand profile) or not available.
  contextBasis?: "verified" | "unavailable";
  // Notes the validator added (a level capped, an unsupported reason removed).
  adjustments: string[];
};

export type TechnicalStatus = "ready" | "not_ready" | "unverified";

export type PlacementResultV3 = {
  placement: Platform;
  technical: TechnicalResult[];
  technicalStatus: TechnicalStatus;
  platform: CategoryResult[];
  platformScore: number | null;
  readiness: number | null;
  coverage: number | null;
  provisional: boolean;
  reasons: string[];
};

export type FindingV3 = {
  id: string;
  class: FindingClass;
  title: string;
  // The model's own heading for the action, and what must stay as it is (SIG-030); checked before use (rec-heading.ts).
  modelHeading?: string;
  preserve?: string;
  // A length finding written per placement (duration-advice.ts): its title and edit are final.
  durationAdvice?: boolean;
  // The specific edit to make.
  edit: string;
  problem: string;
  category: CategoryId | null;
  // The technical requirement it fixes, for a mandatory issue.
  requirement: string | null;
  evidenceIds: string[];
  evidence: string[];
  timestamps: number[];
  placements: Platform[];
  // Readiness points at stake under this methodology if the category were fully met. An estimate from Signal's own scoring, never
  // a prediction of performance. Null for mandatory issues and alternative tests.
  impact: number | null;
  priority: "high" | "medium" | "low";
  source: "model" | "measured" | "requirement";
};

export type TimelineEntry = { key: MomentKey; label: string; at: number | null; basis: "speech" | "frames" | "none"; what: string };

export type V3Assessment = {
  methodologyVersion: string;
  objective: Objective;
  format: "video" | "static" | "carousel";
  placements: PlacementResultV3[];
  strategy: CategoryResult[];
  strategyScore: number | null;
  // Mean of the placements' platform suitability, and of their readiness (each placement counts equally).
  platformScore: number | null;
  readiness: number;
  range: { min: number; max: number; lowest: Platform; highest: Platform } | null;
  technical: { ready: Platform[]; notReady: Platform[]; unverified: Platform[] };
  coverage: number | null;
  provisional: boolean;
  reasons: string[];
  findings: FindingV3[];
  summary: string;
  understanding: Understanding | null;
  timeline: TimelineEntry[];
  brand: { profileVersion: number | null; audienceVerified: boolean };
  keys: { evidence: string; assessment: string };
};
