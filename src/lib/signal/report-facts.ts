import type { Assessment } from "@/app/signal/methodology";
import { reportCounts, type Recommendation, type ReportCounts } from "@/app/signal/presentation";
import { placementState, type PlacementState } from "./placement-state";

// The words and numbers a report uses for "how is this placement doing" and "how much is there to do", in one place. The report, the client's
// shared page and the PDF all read these, so the same analysis cannot say "Ready" in one and "Review" in another, or "3 opportunities" in one
// and "4 findings" in another. Built only from the saved assessment and the validated recommendations.
//
// What each word means (and so what it may be used for):
//   assessment finding   a strategic check that is Weak or an Opportunity (what the executive summary counts)
//   recommended change   one open item in the revision brief; one change can address several findings, so the two numbers differ on purpose
//   confirmed technical issue   a requirement that was checked and not met
//   unable to verify     a requirement or check that could not be checked (never a failure)

export type PlacementWord = "Ready" | "Review" | "Not verified" | "Not met";
export type PlacementTone = "good" | "review" | "info" | "risk";

// The bar for "Ready" is the same 85 the readiness tier uses ("Ready for review").
export const READY_AT = 85;

// The state of one placement, strictest first:
//   Not met        a requirement was checked and not met
//   Review         the score is under the bar, so there is work to do
//   Not verified   the score is high but no requirement of this placement could be checked at all, so it cannot be called Ready
//   Ready          the score is high and nothing checked was failed. Requirements that could not be checked are not failures; the note beside the
//                  word says how many (a platform that publishes no minimum cannot have it checked), so Ready never hides them.
// The same bar as the readiness tier ("Ready for review"), so the headline and its placements agree.
export function placementStatus(a: Assessment): { word: PlacementWord; tone: PlacementTone; reason: string } {
  const s = placementState(a);
  const t = s.technical;
  if (t.status === "failed") return { word: "Not met", tone: "risk", reason: `${t.failed} requirement${t.failed === 1 ? "" : "s"} not met` };
  if (a.readiness < READY_AT) return { word: "Review", tone: "review", reason: "Readiness is under 85" };
  if (t.status === "incomplete") return { word: "Not verified", tone: "info", reason: "No requirement could be verified" };
  if (t.status === "none") return { word: "Ready", tone: "good", reason: "No requirement applies" };
  const left = t.unverified > 0 ? `; ${t.unverified} could not be verified` : "";
  return { word: "Ready", tone: "good", reason: `${t.met} of ${t.applicable} requirements met${left}` };
}

export const readyCount = (assessments: Assessment[]) => assessments.filter((a) => placementStatus(a).word === "Ready").length;

// "2 of 3 ready", with what the rest are: "1 not verified".
export function readySummary(assessments: Assessment[]): string {
  const words = assessments.map((a) => placementStatus(a).word);
  const ready = words.filter((w) => w === "Ready").length;
  const rest = (["Review", "Not verified", "Not met"] as const)
    .map((w) => [w, words.filter((x) => x === w).length] as const)
    .filter(([, n]) => n > 0)
    .map(([w, n]) => `${n} ${w.toLowerCase()}`);
  return `${ready} of ${words.length} ready${rest.length ? ` · ${rest.join(", ")}` : ""}`;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

// The counts for the primary placement and the revision brief, in the words above.
export function headlineCounts(primary: Assessment, recommendations: Recommendation[], status: Record<string, string> = {}): ReportCounts & { findingsText: string; changesText: string; technicalText: string | null } {
  const c = reportCounts(primary, recommendations, status);
  return {
    ...c,
    findingsText: plural(c.findings, "assessment finding", "assessment findings"),
    changesText: plural(c.openTasks, "recommended change", "recommended changes"),
    technicalText: c.technicalFailed > 0 ? plural(c.technicalFailed, "confirmed technical issue", "confirmed technical issues") : null,
  };
}

// The two scores a creative is made of. The ones stored with the analysis are what the library, the dashboard and the table show, so they are what a
// report shows; an analysis made before they were kept is read from its assessment instead.
export function subScores(stored: { strategic?: number | null; technical?: number | null }, state: PlacementState): { strategic: number; technical: number | null } {
  if (typeof stored.strategic === "number" && Number.isFinite(stored.strategic)) {
    return { strategic: stored.strategic, technical: typeof stored.technical === "number" && Number.isFinite(stored.technical) ? stored.technical : null };
  }
  return { strategic: state.strategicScore, technical: state.technicalScore };
}
