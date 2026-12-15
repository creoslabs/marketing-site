// The Creative library's search, sort and filters, as one value that lives in the URL. Every link into the library (the dashboard's
// "View these", Insights' recurring weaknesses, Opportunities' "View the unclassified creative") is just a filtered URL, and the
// library reads it back with the same code, so a count shown elsewhere and the creatives the link opens are the same set.
//
// Pure: no I/O. Works on library rows.

import { isPlatform, type Asset, type AssetFormat, type Platform } from "@/app/signal/data";
import { isObjective, readinessTier, type Objective } from "@/app/signal/methodology";

export type Sort = "newest" | "oldest" | "highest" | "lowest";
export type Band = "ready" | "minor" | "revise" | "major" | "needs_revision";
// "needs_revision" is the dashboard's "Need revision": Revise and Major revision together (below 70).
export const BAND_LABEL: Record<Band, string> = { ready: "Ready", minor: "Minor fixes", revise: "Revise", major: "Major revision", needs_revision: "Needs revision" };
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
  classified: "yes" | "no" | null;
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
    band: band === "ready" || band === "minor" || band === "revise" || band === "major" || band === "needs_revision" ? band : null,
    objective: isObjective(objective) ? objective : null,
    placement: isPlatform(placement) ? placement : null,
    format: format === "video" || format === "static" || format === "carousel" ? format : null,
    type: clean(get("type"), 40),
    issue: clean(get("issue")),
    classified: classified === "no" || classified === "yes" ? classified : null,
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

export const isClassified = (a: Pick<Asset, "classification">) => !!a.classification && Object.keys(a.classification).length > 0;

// `issueIds`: the creatives where the chosen weakness was found (from the weakness index). `groupOf`: a placement's platform group.
export function applyLibraryFilter(assets: Asset[], f: LibraryFilter, ctx: { issueIds?: Set<string> | null; groupOf?: (p: Platform) => string; nameOf?: (a: Asset) => string; clientName?: (a: Asset) => string } = {}): Asset[] {
  const q = f.q.toLowerCase();
  const out = assets
    .filter((a) => !a.archivedAt)
    .filter((a) => f.group === "all" || !ctx.groupOf || a.platforms.some((p) => ctx.groupOf!(p) === f.group))
    .filter((a) => !q || `${a.filename} ${ctx.nameOf ? ctx.nameOf(a) : ""} ${ctx.clientName ? ctx.clientName(a) : ""}`.toLowerCase().includes(q))
    .filter((a) => !f.band || (f.band === "needs_revision" ? Math.round(a.score) < 70 && a.reviewStatus !== "analysis_complete" : bandOfScore(a.score) === f.band))
    .filter((a) => !f.objective || (a.objective ?? "general") === f.objective)
    .filter((a) => !f.placement || a.platforms.includes(f.placement))
    .filter((a) => !f.format || a.format === f.format)
    .filter((a) => !f.type || a.classification?.visualFormat?.value === f.type)
    .filter((a) => !f.issue || (ctx.issueIds ? ctx.issueIds.has(a.id) : false))
    .filter((a) => !f.classified || (f.classified === "no" ? !isClassified(a) : isClassified(a)))
    .filter((a) => !f.review || a.reviewStatus === f.review);
  const t = (a: Asset) => new Date(a.createdAtIso).getTime();
  const by: Record<Sort, (x: Asset, y: Asset) => number> = {
    newest: (x, y) => t(y) - t(x),
    oldest: (x, y) => t(x) - t(y),
    highest: (x, y) => y.score - x.score || t(y) - t(x),
    lowest: (x, y) => x.score - y.score || t(y) - t(x),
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
  if (f.classified) out.push({ key: "classified", label: f.classified === "no" ? "Not classified" : "Classified" });
  if (f.review) out.push({ key: "review", label: `Review: ${labels.review ? labels.review(f.review) : f.review}` });
  return out;
}
