// The Creative library's search, sort and filters, as one value that lives in the URL. Every link into the library (the dashboard's
// "View these", Insights' recurring weaknesses, Opportunities' "View the unclassified creative") is just a filtered URL, and the
// library reads it back with the same code, so a count shown elsewhere and the creatives the link opens are the same set.
//
// Pure: no I/O. Works on library rows.

import { isScoredItem } from "./completeness";
import { isPlatform, PLATFORM_LABEL, type Asset, type AssetFormat, type Platform } from "@/app/signal/data";

// One placement, however it was stored. Historical analyses used identifiers that name the same placement as today's ("Meta", from
// before placements were chosen one by one, is Meta Reels; "Facebook & Instagram Reels" is too): filtering and the filter's options use
// the placement's name, and each analysis keeps its stored identifier (and the rules of its own version) untouched. Placements with
// different names, such as Facebook Reels and the combined Meta Reels, stay apart because their requirements differ.
export const placementName = (p: Platform): string => PLATFORM_LABEL[p] ?? p;
export function placementOptions(platforms: Platform[]): Platform[] {
  const byName = new Map<string, Platform>();
  for (const p of platforms) {
    const name = placementName(p);
    // The current identifier represents the name when both are present.
    if (!byName.has(name) || p.startsWith("Facebook & Instagram")) byName.set(name, p);
  }
  return [...byName.values()].sort((a, b) => placementName(a).localeCompare(placementName(b)));
}
import { isObjective, readinessTier, type Objective } from "@/app/signal/methodology";

export type Sort = "newest" | "oldest" | "highest" | "lowest";
export type Band = "ready" | "minor" | "revise" | "major" | "needs_revision" | "incomplete";
// "needs_revision" is the dashboard's "Need revision": Revise and Major revision together (below 70).
export const BAND_LABEL: Record<Band, string> = { ready: "Ready", minor: "Minor fixes", revise: "Revise", major: "Major revision", needs_revision: "Needs revision", incomplete: "Analysis incomplete" };
export const SORT_LABEL: Record<Sort, string> = { newest: "Newest first", oldest: "Oldest first", highest: "Highest readiness", lowest: "Lowest readiness" };

export type LibraryFilter = {
  q: string;
  sort: Sort;
  group: string; // platform group chip ("all", "Meta", ...)
  band: Band | null;
  objective: Objective | null;
  placement: Platform | null;
  format: AssetFormat | null;
  type: string | null; // classification: visual format value
  issue: string | null; // a weakness, by its label
  // Classification completeness (classificationState): full, partial, none, or "incomplete" (partial or none: missing the angle or the
  // format an insight needs). "yes" and "no" from older links read as full and none.
  classified: "full" | "partial" | "none" | "incomplete" | null;
  review: string | null;
};

export const EMPTY_FILTER: LibraryFilter = { q: "", sort: "newest", group: "all", band: null, objective: null, placement: null, format: null, type: null, issue: null, classified: null, review: null };

const one = (v: string | string[] | undefined | null) => (Array.isArray(v) ? v[0] : (v ?? undefined));
const clean = (v: string | undefined, max = 80) => (v && v.trim().length > 0 && v.length <= max ? v.trim() : null);

export function bandOfScore(score: number): Exclude<Band, "needs_revision"> {
  const t = readinessTier(Math.round(score));
  return t === "Ready for review" ? "ready" : t === "Minor improvements recommended" ? "minor" : t === "Revision recommended" ? "revise" : "major";
}

// Reads the URL. Unknown values are ignored rather than trusted. `readiness=revise` (older dashboard links) means "needs revision":
// anything below Ready that is not ready for review.
export function parseLibraryFilter(sp: Record<string, string | string[] | undefined> | URLSearchParams): LibraryFilter {
  const get = (k: string) => (sp instanceof URLSearchParams ? (sp.get(k) ?? undefined) : one(sp[k]));
  const sort = get("sort");
  const rawBand = get("band") ?? get("readiness");
  // Older dashboard links: ?readiness=revise meant "needs revision".
  const band = get("band") == null && rawBand === "revise" ? "needs_revision" : rawBand;
  const format = get("format");
  const classified = get("classified");
  const objective = get("objective");
  const placement = get("placement");
  return {
    q: clean(get("q"), 120) ?? "",
    sort: sort === "oldest" || sort === "highest" || sort === "lowest" ? sort : "newest",
    group: clean(get("group"), 20) ?? "all",
    band: band === "ready" || band === "minor" || band === "revise" || band === "major" || band === "needs_revision" || band === "incomplete" ? band : null,
    objective: isObjective(objective) ? objective : null,
    placement: isPlatform(placement) ? placement : null,
    format: format === "video" || format === "static" || format === "carousel" ? format : null,
    type: clean(get("type"), 40),
    issue: clean(get("issue")),
    classified: classified === "full" || classified === "partial" || classified === "none" || classified === "incomplete" ? classified : classified === "yes" ? "full" : classified === "no" ? "none" : null,
    review: clean(get("review"), 40),
  };
}

// Writes the URL: only what differs from the default, so a plain library link stays plain.
export function filterToQuery(f: LibraryFilter, keep: Record<string, string | null | undefined> = {}): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(keep)) if (v) p.set(k, v);
  if (f.q) p.set("q", f.q);
  if (f.sort !== "newest") p.set("sort", f.sort);
  if (f.group !== "all") p.set("group", f.group);
  if (f.band) p.set("band", f.band);
  if (f.objective) p.set("objective", f.objective);
  if (f.placement) p.set("placement", f.placement);
  if (f.format) p.set("format", f.format);
  if (f.type) p.set("type", f.type);
  if (f.issue) p.set("issue", f.issue);
  if (f.classified) p.set("classified", f.classified);
  if (f.review) p.set("review", f.review);
  const s = p.toString();
  return s ? `?${s}` : "";
}

// One decision (lib/signal/completeness.ts): the data layer leaves the score null for an analysis that does not carry one.
export const isScored = (a: Pick<Asset, "completeness" | "score">) => isScoredItem(a);
const scoreOf = (a: Pick<Asset, "score">) => a.score ?? -1;

// How completely a creative is classified, one definition everywhere (library, dashboard, opportunity map): fully means it has both a
// messaging angle and a visual format (what the opportunity map and Insights need); partially means some labels but not both; none
// means no label. A person's correction counts exactly as an inferred label does.
export type ClassificationState = "full" | "partial" | "none";
export function classificationState(a: Pick<Asset, "classification">): ClassificationState {
  const c = a.classification ?? {};
  if (c.messagingAngle?.value && c.visualFormat?.value) return "full";
  return Object.keys(c).length > 0 ? "partial" : "none";
}
export const CLASSIFICATION_LABEL: Record<ClassificationState | "incomplete", string> = { full: "Fully classified", partial: "Partially classified", none: "Not classified", incomplete: "Missing angle or format" };
export const isClassified = (a: Pick<Asset, "classification">) => classificationState(a) !== "none";

// `issueIds`: the creatives where the chosen weakness was found (from the weakness index). `groupOf`: a placement's platform group.
export function applyLibraryFilter(assets: Asset[], f: LibraryFilter, ctx: { issueIds?: Set<string> | null; groupOf?: (p: Platform) => string; nameOf?: (a: Asset) => string; clientName?: (a: Asset) => string } = {}): Asset[] {
  const q = f.q.toLowerCase();
  const out = assets
    .filter((a) => !a.archivedAt)
    .filter((a) => f.group === "all" || !ctx.groupOf || a.platforms.some((p) => ctx.groupOf!(p) === f.group))
    .filter((a) => !q || `${a.filename} ${ctx.nameOf ? ctx.nameOf(a) : ""} ${ctx.clientName ? ctx.clientName(a) : ""}`.toLowerCase().includes(q))
    // A band is a readiness band: only analyses that carry a score are in one; "incomplete" finds the ones that do not.
    .filter((a) => !f.band || (f.band === "incomplete" ? !isScored(a) : isScoredItem(a) && (f.band === "needs_revision" ? Math.round(a.score) < 70 && a.reviewStatus !== "analysis_complete" : bandOfScore(a.score) === f.band)))
    .filter((a) => !f.objective || (a.objective ?? "general") === f.objective)
    .filter((a) => !f.placement || a.platforms.some((p) => placementName(p) === placementName(f.placement!)))
    .filter((a) => !f.format || a.format === f.format)
    .filter((a) => !f.type || a.classification?.visualFormat?.value === f.type)
    .filter((a) => !f.issue || (ctx.issueIds ? ctx.issueIds.has(a.id) : false))
    .filter((a) => !f.classified || (f.classified === "incomplete" ? classificationState(a) !== "full" : classificationState(a) === f.classified))
    .filter((a) => !f.review || a.reviewStatus === f.review);
  const t = (a: Asset) => new Date(a.createdAtIso).getTime();
  const by: Record<Sort, (x: Asset, y: Asset) => number> = {
    newest: (x, y) => t(y) - t(x),
    oldest: (x, y) => t(x) - t(y),
    // Unscored analyses sort after every scored one, whichever way readiness is sorted.
    highest: (x, y) => Number(isScored(y)) - Number(isScored(x)) || scoreOf(y) - scoreOf(x) || t(y) - t(x),
    lowest: (x, y) => Number(isScored(y)) - Number(isScored(x)) || scoreOf(x) - scoreOf(y) || t(y) - t(x),
  };
  return out.sort(by[f.sort]);
}

// The filters a person has set, in words, each with what clears it (for the chips above the results).
export function activeFilters(f: LibraryFilter, labels: { placement?: (p: Platform) => string; objective?: (o: Objective) => string; type?: (t: string) => string; review?: (r: string) => string } = {}): { key: keyof LibraryFilter; label: string }[] {
  const out: { key: keyof LibraryFilter; label: string }[] = [];
  if (f.issue) out.push({ key: "issue", label: `Weakness: ${f.issue}` });
  if (f.band) out.push({ key: "band", label: `Readiness: ${BAND_LABEL[f.band]}` });
  if (f.objective) out.push({ key: "objective", label: `Objective: ${labels.objective ? labels.objective(f.objective) : f.objective}` });
  if (f.placement) out.push({ key: "placement", label: `Placement: ${labels.placement ? labels.placement(f.placement) : f.placement}` });
  if (f.format) out.push({ key: "format", label: `Format: ${f.format === "static" ? "Static image" : f.format === "video" ? "Video" : "Carousel"}` });
  if (f.type) out.push({ key: "type", label: `Creative type: ${labels.type ? labels.type(f.type) : f.type}` });
  if (f.classified) out.push({ key: "classified", label: CLASSIFICATION_LABEL[f.classified] });
  if (f.review) out.push({ key: "review", label: `Review: ${labels.review ? labels.review(f.review) : f.review}` });
  return out;
}

// SIG-010: why a creative is not fully classified, so the explanation is true of it. A creative analysed under 3.0.0 or later had its
// labels made with the analysis: if they are missing, that is not because it predates the feature. Only an analysis made before 3.0.0
// is "earlier creative". A creative with some labels but no angle or format is partly classified; asking again returns the same labels
// (classify-run.ts answers "already"), so its explanation points to setting them by hand instead.
// earlier: analysed before Signal saved labels. missing: recent, but no labels were saved. partial: some labels but no messaging angle or
// visual format, and Signal has not yet looked at the kept frames for them. partial_checked: it has, and they still could not be told.
export type ClassificationGap = "earlier" | "missing" | "partial" | "partial_checked";
export function classificationGap(a: Pick<Asset, "classification" | "methodologyVersion" | "classificationChecked">, isCurrentMethod: (v: string | null | undefined) => boolean): ClassificationGap | null {
  const state = classificationState(a);
  if (state === "full") return null;
  if (state === "partial") return a.classificationChecked ? "partial_checked" : "partial";
  return isCurrentMethod(a.methodologyVersion) ? "missing" : "earlier";
}
export function classificationGapText(gaps: ClassificationGap[], limit: number): string {
  const n = (g: ClassificationGap) => gaps.filter((x) => x === g).length;
  const it = (k: number, one: string, many: string) => (k === 1 ? one : many);
  const parts: string[] = [];
  if (n("earlier")) parts.push(`${n("earlier")} ${it(n("earlier"), "was", "were")} analysed before Signal described creative this way.`);
  if (n("missing")) parts.push(`${n("missing")} ${it(n("missing"), "was", "were")} analysed recently, but no labels were saved with the analysis.`);
  if (n("partial")) parts.push(`${n("partial")} ${it(n("partial"), "has", "have")} some labels but no messaging angle or visual format. Signal can look at the frames it kept once more for the missing labels; the labels already there stay as they are.`);
  if (n("partial_checked")) parts.push(`${n("partial_checked")} still ${it(n("partial_checked"), "has", "have")} no messaging angle or visual format after Signal looked again: set ${it(n("partial_checked"), "it", "them")} on the creative's report, under Creative labels.`);
  const classifiable = n("earlier") + n("missing") + n("partial");
  if (classifiable) parts.push(`Signal can classify ${classifiable === gaps.length ? (gaps.length === 1 ? "it" : "them") : `the other ${classifiable}`} from the frames it already kept; where none were kept, the creative has to be analysed again. Each uses one AI request, only when you ask, not counted against your monthly analyses, up to ${limit} a day per organisation.`);
  parts.push("Labels are Signal’s inference; you can change any on the creative’s report, under Creative labels. The analyses themselves are not changed.");
  // One creative: "It was analysed …", not "1 was analysed …".
  return gaps.length === 1 ? parts.join(" ").replace(/^1 (was|has|still has)/, (_m, v: string) => `It ${v}`) : parts.join(" ");
}
