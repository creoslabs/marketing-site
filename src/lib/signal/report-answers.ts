import type { Assessment, ExecSummary } from "@/app/signal/methodology";
import { displayName, technicalBasis, type Recommendation } from "@/app/signal/presentation";

// The three questions a report has to answer first, worked out from the stored assessment and the validated recommendations
// and from nothing else. Nothing here is written by a model: it restates results that are already on the other tabs, in the order
// a person asks about them.

export type ReportAnswers = {
  ready: { verdict: "blocked" | "not_ready" | "close" | "ready" | "provisional"; headline: string; detail: string[] };
  improve: { name: string; detail: string }[];
  change: null | { title: string; actions: { text: string; conditional: boolean }[]; timestamps: number[]; more: number };
};

export function reportAnswers(args: { exec: ExecSummary; assessment: Assessment; recs: Recommendation[] }): ReportAnswers {
  const { exec, assessment: a, recs } = args;
  const blockers = a.technical.filter((t) => t.status === "fail");
  const unverified = exec.unverified;
  const detail: string[] = [];

  // A confirmed technical failure is the only thing that can block a creative. A weak strategic area is something to improve.
  const basis = technicalBasis(a);
  if (blockers.length > 0) detail.push(`${blockers.length} confirmed technical requirement${blockers.length === 1 ? "" : "s"} not met: ${blockers.map((b) => displayName(b.name).toLowerCase()).join(", ")}.`);
  else if (basis.note) detail.push(basis.note);
  else detail.push(basis.line);
  // The technical note above already says what could not be verified; this counts the rest.
  if (unverified > 0 && !basis.note) detail.push(`${unverified} check${unverified === 1 ? "" : "s"} could not be verified and ${unverified === 1 ? "is" : "are"} not counted.`);
  if (exec.evidenceNote) detail.push(exec.evidenceNote);
  detail.push("Readiness rates the creative against best practice. It does not predict advertising results.");

  let verdict: ReportAnswers["ready"]["verdict"];
  let headline: string;
  if (blockers.length > 0) {
    verdict = "blocked";
    headline = "Not yet: it fails a platform requirement.";
  } else if (exec.provisional) {
    verdict = "provisional";
    headline = `${exec.tier}, but the score is provisional.`;
  } else if (exec.readiness >= 85) {
    verdict = "ready";
    headline = "Yes, it is ready for human review and testing.";
  } else if (exec.readiness >= 70) {
    verdict = "close";
    headline = "Nearly: minor improvements are recommended first.";
  } else {
    verdict = "not_ready";
    headline = exec.readiness >= 50 ? "Not yet: a revision is recommended." : "Not yet: a significant revision is recommended.";
  }

  const top = recs.find((r) => r.kind === "top") ?? recs[0];
  return {
    ready: { verdict, headline, detail },
    improve: exec.priorities.slice(0, 3),
    change: top ? { title: top.title, actions: top.actions.map((x) => ({ text: x.text, conditional: Boolean(x.conditional) })), timestamps: top.timestamps, more: Math.max(0, recs.length - 1) } : null,
  };
}
