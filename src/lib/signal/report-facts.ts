import type { Assessment } from "@/app/signal/methodology";
import { reportCounts, type Recommendation, type ReportCounts, recCountText, recCounts } from "@/app/signal/presentation";
import { placementState, type PlacementState } from "./placement-state";
import { PLATFORM_LABEL, type Platform } from "@/app/signal/data";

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
    // Recommended changes only, optional refinements beside them (presentation.ts recCounts): the same count as every other surface.
    changesText: recCountText(recCounts(recommendations.filter((r) => { const s = status[r.id] ?? "outstanding"; return s === "outstanding" || s === "in_progress"; }))),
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

// ---------------------------------------------------------------------
// Several placements: the overall readiness, and findings shared or not
// ---------------------------------------------------------------------

// The headline readiness, with how it was made. From 2.3.0 an analysis of several placements stores their average (each counts
// equally); earlier ones, and any single placement, show the first placement's own score. `stored` is the score saved with the analysis.
export function overallReadiness(assessments: Assessment[], stored: number, basis: "average" | "primary" = "primary"): { readiness: number; basis: "average" | "primary"; note: string | null } {
  const readiness = Math.round(stored);
  if (basis !== "average" || assessments.length < 2) return { readiness, basis: "primary", note: null };
  return { readiness, basis: "average", note: `Average of ${assessments.length} placements: ${assessments.map((a) => `${PLATFORM_LABEL[a.platform]} ${Math.round(a.readiness)}`).join(", ")}` };
}

// A check that needs attention, as one placement's assessment states it.
type Issue = { name: string; kind: "technical" | "strategic"; status: string; evidence: string };
const issuesOf = (a: Assessment): Issue[] => [
  ...a.technical.filter((t) => t.status === "fail").map((t) => ({ name: t.name, kind: "technical" as const, status: t.status, evidence: t.evidence })),
  ...a.strategic.filter((r) => r.status === "weak" || r.status === "opportunity").map((r) => ({ name: r.name, kind: "strategic" as const, status: r.status, evidence: r.evidence })),
];

// Findings across the assessed placements: what every placement shares (said once), and what differs (kept per placement, so a
// difference is never hidden by the consolidation). Only assessed placements are read; nothing is said about one that was not chosen.
export type PlacementDifference = { name: string; kind: "technical" | "strategic"; byPlacement: { platform: Platform; status: string; evidence: string | null }[] };
export function consolidateFindings(assessments: Assessment[]): { shared: Issue[]; differing: PlacementDifference[] } {
  if (assessments.length === 0) return { shared: [], differing: [] };
  const per = assessments.map((a) => ({ a, issues: issuesOf(a) }));
  const names = [...new Set(per.flatMap((p) => p.issues.map((i) => `${i.kind}:${i.name}`)))];
  const shared: Issue[] = [];
  const differing: PlacementDifference[] = [];
  for (const key of names) {
    const [kind, ...rest] = key.split(":");
    const name = rest.join(":");
    const found = per.map(({ a, issues }) => ({ a, i: issues.find((x) => `${x.kind}:${x.name}` === key) ?? null }));
    const statusOf = (a: Assessment) => (kind === "technical" ? a.technical.find((t) => t.name === name)?.status : a.strategic.find((r) => r.name === name)?.status) ?? "na";
    const statuses = found.map(({ a, i }) => i?.status ?? statusOf(a));
    if (found.every((f) => f.i) && statuses.every((x) => x === statuses[0])) shared.push(found[0].i!);
    else differing.push({ name, kind: kind as Issue["kind"], byPlacement: found.map(({ a, i }) => ({ platform: a.platform, status: i?.status ?? statusOf(a), evidence: i?.evidence ?? null })) });
  }
  return { shared, differing };
}

// "12 findings to address. No confirmed technical issues." The overview card's own one-line summary, from the same counts as everything else
// (never the model's sentence, which can use numbers of its own).
export function overviewSummary(c: ReturnType<typeof headlineCounts>): string {
  if (c.findings === 0 && c.technicalFailed === 0) return c.unverified > 0 ? `Every check that could be made is met. ${c.unverified} could not be verified.` : "Every check this creative was assessed against is met.";
  const findings = c.findings > 0 ? `${c.findings} ${c.findings === 1 ? "finding" : "findings"} to address.` : "No assessment findings.";
  const technical = c.technicalFailed > 0 ? `${c.technicalText}.` : "No confirmed technical issues.";
  const unverified = c.unverified > 0 ? ` ${c.unverified} could not be verified.` : "";
  return `${findings} ${technical}${unverified}`;
}

// 1st, 2nd, 3rd, 4th, 11th, 12th, 13th, 21st, 112th.
export function ordinal(n: number): string {
  const v = Math.round(n);
  const last = v % 100;
  if (last >= 11 && last <= 13) return `${v}th`;
  return `${v}${({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[v % 10] ?? "th"}`;
}

// SIG-007: what an empty list of placement-specific edits means. "Nothing to improve" is said only when nothing is outstanding; a list
// that is empty because the work is shared by every placement, or because a technical requirement or a review is still open, says so.
// One function, so the report, the shared page and the PDF give the same answer for the same state.
export type PlacementListState = "not_assessed" | "technical_open" | "shared_changes" | "creative_open" | "nothing_outstanding";
export function placementListState(input: { assessed: boolean; placementSpecific: number; sharedChanges: number; technicalOpen: number; placementsNeedingReview: number; placements: number }): { state: PlacementListState; text: string } | null {
  if (input.placementSpecific > 0) return null;
  const these = input.placements === 1 ? "this placement" : "these placements";
  if (!input.assessed) return { state: "not_assessed", text: `Signal could not fully assess ${these}.` };
  if (input.technicalOpen > 0) return { state: "technical_open", text: input.technicalOpen === 1 ? "No placement-specific changes. Resolve the outstanding technical requirement before publishing." : `No placement-specific changes. Resolve the ${input.technicalOpen} outstanding technical requirements before publishing.` };
  if (input.sharedChanges > 0) return { state: "shared_changes", text: `No placement-specific changes. Resolve the ${input.sharedChanges === 1 ? "shared creative improvement" : `${input.sharedChanges} shared creative improvements`} in Overview.` };
  if (input.placementsNeedingReview > 0) return { state: "creative_open", text: "Technical requirements met. Creative improvements are still recommended." };
  return { state: "nothing_outstanding", text: `No further changes recommended for ${these}.` };
}

// SIG-008: where a creative stands among the comparable analyses in its workspace (same client, scoring method, objective, placements
// and format; live-data.ts comparablePeers). A small group is described by position and size ("3rd of 5 comparable videos"), never by a
// percentage: "Top 100%" and "readier than 0%" were both true of the lowest of five and said nothing useful. A percentage is added only
// from MIN_PERCENTILE_GROUP creatives up, where one place is a few points rather than twenty. Ties share the higher place (standard
// competition ranking: two creatives tied for 2nd are both 2nd, and the next is 4th) and are named. Always "in this workspace": an
// internal comparison, never an industry benchmark.
export const MIN_RANKED_GROUP = 4;
export const MIN_PERCENTILE_GROUP = 20;
export type Benchmark = { rank: number | null; of: number; tied: number; percentile: number | null; short: string | null; text: string };
const FORMAT_NOUN: Record<string, [string, string]> = { video: ["video", "videos"], static: ["static creative", "static creatives"], carousel: ["carousel", "carousels"] };
export function benchmarkOf(score: number, group: number[], format: string): Benchmark {
  const [, many] = FORMAT_NOUN[format] ?? ["creative", "creatives"];
  const of = group.length;
  const others = Math.max(0, of - 1);
  if (of < MIN_RANKED_GROUP) {
    return { rank: null, of, tied: 0, percentile: null, short: null, text: others === 0 ? `No other comparable ${many} in this workspace yet, so there is no ranking` : `Not ranked: ${others} other comparable ${others === 1 ? many.replace(/s$/, "") : many} in this workspace, fewer than the ${MIN_RANKED_GROUP - 1} a ranking needs` };
  }
  const rank = 1 + group.filter((s) => s > score).length;
  const tied = Math.max(0, group.filter((s) => s === score).length - 1);
  const below = group.filter((s) => s < score).length;
  const percentile = of >= MIN_PERCENTILE_GROUP ? Math.round((below / others) * 100) : null;
  const tie = tied > 0 ? `, tied with ${tied} other${tied === 1 ? "" : "s"}` : "";
  const pct = percentile !== null && percentile > 0 && percentile < 100 ? `; readier than ${percentile}% of them` : "";
  return { rank, of, tied, percentile, short: `${ordinal(rank)} of ${of}`, text: `${ordinal(rank)} of ${of} comparable ${many} in this workspace${tie}${pct}` };
}
