import { displayName } from "@/app/signal/labels";
import { criterionDef } from "./criterion-registry";

// The organisation-wide view for accounts with several client workspaces. Pure, so every number can be tested against fixtures and
// reproduced from the rows it came from. It never averages readiness across clients: their creative, placements and objectives
// differ, so a portfolio average would say nothing true. It counts creatives, never failed checks, and never adds a creative twice
// because it has several placements.
//
// Each metric is either a PERIOD metric (it changes with the selected date range) or a CURRENT metric (where things stand now,
// whatever the range). The two are labelled as such wherever they are shown; they are never combined.
//
// Definitions (the same ones the library uses, so a count here matches the view it links to):
//   Analysed            creatives (finished, not archived) whose analysis was made inside the period.
//   Needs attention     CURRENT. Finished, unarchived creatives whose readiness rounds to under 70 ("Revision recommended"), the
//                       library's own `readiness=revise` filter.
//   Awaiting review     CURRENT. Review status "Ready for human review", the library's `review=ready_for_review` filter.
//   Tasks in progress   CURRENT. Revision tasks a person has marked "in progress". Tasks nobody has marked are not counted: the
//                       list of tasks is derived from the analysis when a report is opened and is not stored, so the number of
//                       unmarked ones cannot be read without rebuilding every report.
//   Revisions           a creative that is linked to an original (revision_of) and was analysed inside the period.
//   Reviews completed   a person's decision on a creative: an approval, or a move from "Ready for human review" to
//                       "Revision required".
//   Inactive            a workspace that has had creative before but no activity for QUIET_AFTER_DAYS days, whatever the range.
//   Not started         a workspace with no creative yet.

export type RangeKey = "7d" | "30d" | "90d" | "custom";
export type Range = { key: RangeKey; from: Date; to: Date; days: number; prevFrom: Date; prevTo: Date; label: string };

const DAY = 24 * 60 * 60 * 1000;
export const DEFAULT_RANGE: RangeKey = "30d";
export const MAX_CUSTOM_DAYS = 366;
// Nothing happening for this long, in a workspace that has been used before.
export const QUIET_AFTER_DAYS = 30;
// Readiness under this is "Revision recommended" everywhere in Signal.
export const REVISE_BELOW = 70;
// A weakness is only worth ranking when it shows on at least this many creatives.
const MIN_RECURRING = 2;

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const startOfUtcDay = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
const fmtDay = (d: Date) => d.toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

// The period the person chose. Anything unreadable falls back to the last 30 days rather than to an empty or unbounded query.
export function resolveRange(input: { range?: string | null; from?: string | null; to?: string | null }, now = new Date()): Range {
  const end = new Date(startOfUtcDay(now).getTime() + DAY); // up to and including today
  const build = (key: RangeKey, from: Date, to: Date, label: string): Range => {
    const days = Math.max(1, Math.round((to.getTime() - from.getTime()) / DAY));
    return { key, from, to, days, prevFrom: new Date(from.getTime() - days * DAY), prevTo: from, label };
  };
  if (input.range === "custom" && input.from && input.to && ISO_DAY.test(input.from) && ISO_DAY.test(input.to)) {
    const from = new Date(`${input.from}T00:00:00Z`);
    const last = new Date(`${input.to}T00:00:00Z`);
    if (!Number.isNaN(from.getTime()) && !Number.isNaN(last.getTime()) && last >= from) {
      const to = new Date(Math.min(last.getTime() + DAY, end.getTime()));
      const days = Math.round((to.getTime() - from.getTime()) / DAY);
      if (days >= 1 && days <= MAX_CUSTOM_DAYS) return build("custom", from, to, `${fmtDay(from)} to ${fmtDay(new Date(to.getTime() - DAY))}`);
    }
  }
  const n = input.range === "7d" ? 7 : input.range === "90d" ? 90 : 30;
  const key: RangeKey = n === 7 ? "7d" : n === 90 ? "90d" : "30d";
  return build(key, new Date(end.getTime() - n * DAY), end, `Last ${n} days`);
}

export type PClient = { id: string; name: string; createdAt: string; logoUrl: string | null };
export type PAsset = {
  id: string;
  clientId: string | null;
  title: string;
  createdAt: string;
  score: number | null;
  reviewStatus: string;
  archivedAt: string | null;
  revisionOf: string | null;
  recStatus: Record<string, string>;
  methodologyVersion: string | null;
  objective: string | null;
  platforms: string[];
  uploadedBy: string | null;
};
export type PCriterion = { assetId: string; name: string; verdict: string };
export type PReviewEvent = { assetId: string; actorId: string | null; kind: string; from: string | null; to: string | null; createdAt: string };
export type PShare = { assetId: string; createdBy: string | null; createdAt: string };

export type PortfolioInput = {
  clients: PClient[];
  assets: PAsset[];
  criteria: PCriterion[];
  // Criteria for the originals and revisions behind the revision pairs (kept apart because they are read for a different set of creatives).
  pairCriteria?: PCriterion[];
  reviewEvents: PReviewEvent[];
  shares: PShare[];
  // When review decisions started being recorded for this organisation (its earliest review event). Before it the chart says "not
  // recorded"; after it, a day with no decisions is a real zero.
  reviewsRecordedSince?: string | null;
  // Who each recorded actor is, where known.
  people: Record<string, string>;
  range: Range;
  now?: Date;
};

const revise = (a: PAsset) => a.score != null && Math.round(a.score) < REVISE_BELOW;
const inRange = (iso: string, from: Date, to: Date) => {
  const t = new Date(iso).getTime();
  return t >= from.getTime() && t < to.getTime();
};
const status = (a: PAsset) => a.reviewStatus || "assessment_complete";

export type Delta = { value: number; previous: number };
export type ClientRow = {
  id: string;
  name: string;
  logoUrl: string | null;
  // Period
  analysed: number;
  revisions: number;
  // Current
  needsAttention: number;
  tasksInProgress: number;
  awaitingReview: number;
  total: number;
  lastActivityAt: string | null;
  state: "active" | "inactive" | "not_started";
};

export type AttentionItem = {
  clientId: string;
  clientName: string;
  logoUrl: string | null;
  kind: "revision" | "review" | "inactive" | "not_started";
  count: number;
  priority: "high" | "normal";
  text: string;
  actionLabel: string;
  // The library filter this opens, so the count shown is the count found.
  query: Record<string, string>;
};

export type WeaknessRow = {
  name: string;
  label: string;
  affected: number;
  applicable: number;
  clients: { id: string; name: string; affected: number; applicable: number }[];
  creatives: { id: string; title: string; clientId: string }[];
};

export type Bucket = { start: string; label: string; analysed: number | null; revise: number | null; revisions: number | null; reviews: number | null };

export type RevisionInsight = {
  pairs: number;
  improved: number;
  unchanged: number;
  declined: number;
  medianChange: number | null;
  medianOriginal: number | null;
  medianRevised: number | null;
  resolved: number;
  persistent: number;
  introduced: number;
  excluded: number;
};

export type FeedEvent = {
  id: string;
  at: string;
  kind: "analysed" | "revision" | "review" | "shared" | "workspace";
  text: string;
  clientId: string | null;
  clientName: string | null;
  assetId: string | null;
  actor: string | null;
};

export type Portfolio = {
  range: Range;
  kpis: {
    activeWorkspaces: Delta;
    analysed: Delta;
    revisions: Delta;
    needsAttention: number;
    awaitingReview: number;
    tasksInProgress: number;
    totalAnalysed: number;
  };
  clients: ClientRow[];
  attention: AttentionItem[];
  weaknesses: { rows: WeaknessRow[]; basis: number; earlierMethod: number };
  series: Bucket[];
  revisionInsight: RevisionInsight;
  feed: FeedEvent[];
};

// Whole days for a short range, whole weeks for a long one, so a bar is never thinner than a few pixels or a month of noise.
export function bucketsFor(range: Range): { start: Date; end: Date; label: string }[] {
  const step = range.days <= 35 ? 1 : 7;
  const out: { start: Date; end: Date; label: string }[] = [];
  for (let t = range.from.getTime(); t < range.to.getTime(); t += step * DAY) {
    const start = new Date(t);
    const end = new Date(Math.min(t + step * DAY, range.to.getTime()));
    const lab = start.toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });
    out.push({ start, end, label: step === 1 ? lab : `Week of ${lab}` });
  }
  return out;
}

export const isCompleteReview = (e: PReviewEvent) =>
  e.kind === "approval" || (e.kind === "status" && e.from === "ready_for_review" && e.to === "revision_required") || (e.kind === "status" && e.to === "approved_for_testing");

function median(xs: number[]): number | null {
  if (xs.length === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
}

export function summarisePortfolio(input: PortfolioInput): Portfolio {
  const { range } = input;
  const now = (input.now ?? new Date()).getTime();
  const known = new Map(input.clients.map((c) => [c.id, c]));

  // Only creative that belongs to a listed workspace counts, so an unassigned asset never inflates the portfolio's numbers.
  const mine = input.assets.filter((a) => a.clientId && known.has(a.clientId));
  const live = mine.filter((a) => !a.archivedAt);
  const byId = new Map(mine.map((a) => [a.id, a]));
  const clientOfAsset = (id: string) => byId.get(id)?.clientId ?? null;

  const analysedIn = (from: Date, to: Date) => live.filter((a) => inRange(a.createdAt, from, to));
  const revisionOf = (a: PAsset) => Boolean(a.revisionOf && byId.has(a.revisionOf));
  const activeClients = (from: Date, to: Date) => new Set(analysedIn(from, to).map((a) => a.clientId)).size;

  // Last activity per workspace: an analysis, a review decision or a share on its creative.
  const last = new Map<string, number>();
  const touch = (clientId: string | null, iso: string) => {
    if (!clientId) return;
    const t = new Date(iso).getTime();
    if (t > (last.get(clientId) ?? 0)) last.set(clientId, t);
  };
  for (const a of live) touch(a.clientId, a.createdAt);
  for (const e of input.reviewEvents) touch(clientOfAsset(e.assetId), e.createdAt);
  for (const s of input.shares) touch(clientOfAsset(s.assetId), s.createdAt);

  const clients: ClientRow[] = input.clients.map((c) => {
    const own = live.filter((a) => a.clientId === c.id);
    const lastAt = last.get(c.id) ?? null;
    const state: ClientRow["state"] = own.length === 0 ? "not_started" : lastAt !== null && now - lastAt > QUIET_AFTER_DAYS * DAY ? "inactive" : "active";
    return {
      id: c.id,
      name: c.name,
      logoUrl: c.logoUrl,
      analysed: analysedIn(range.from, range.to).filter((a) => a.clientId === c.id).length,
      revisions: analysedIn(range.from, range.to).filter((a) => a.clientId === c.id && revisionOf(a)).length,
      needsAttention: own.filter(revise).length,
      tasksInProgress: own.reduce((n, a) => n + Object.values(a.recStatus ?? {}).filter((v) => v === "in_progress").length, 0),
      awaitingReview: own.filter((a) => status(a) === "ready_for_review").length,
      total: own.length,
      lastActivityAt: lastAt === null ? null : new Date(lastAt).toISOString(),
      state,
    };
  });

  // ---- Attention: one grouped line per workspace and kind, never the same creative announced twice for the same reason.
  const attention: AttentionItem[] = [];
  const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  for (const c of clients) {
    const base = { clientId: c.id, clientName: c.name, logoUrl: c.logoUrl };
    if (c.needsAttention > 0) {
      attention.push({ ...base, kind: "revision", count: c.needsAttention, priority: c.needsAttention >= 3 && c.needsAttention * 2 >= c.total ? "high" : "normal", text: `${plural(c.needsAttention, "creative")} ${c.needsAttention === 1 ? "needs" : "need"} revision.`, actionLabel: "View creatives", query: { client: c.id, readiness: "revise" } });
    }
    if (c.awaitingReview > 0) {
      attention.push({ ...base, kind: "review", count: c.awaitingReview, priority: "normal", text: `${plural(c.awaitingReview, "creative")} ${c.awaitingReview === 1 ? "is" : "are"} ready for human review.`, actionLabel: "Review creatives", query: { client: c.id, review: "ready_for_review" } });
    }
    if (c.state === "inactive") {
      attention.push({ ...base, kind: "inactive", count: 1, priority: "normal", text: `No activity for over ${QUIET_AFTER_DAYS} days.`, actionLabel: "Open workspace", query: { client: c.id } });
    }
    if (c.state === "not_started") {
      attention.push({ ...base, kind: "not_started", count: 1, priority: "normal", text: "No creative analysed yet.", actionLabel: "Analyse a creative", query: { client: c.id } });
    }
  }
  const weight = (i: AttentionItem) => (i.priority === "high" ? 0 : 1) * 1000 + (i.kind === "revision" ? 0 : i.kind === "review" ? 1 : i.kind === "inactive" ? 2 : 3) * 100 - Math.min(99, i.count);
  attention.sort((a, b) => weight(a) - weight(b) || a.clientName.localeCompare(b.clientName));

  // ---- Recurring weaknesses: creatives affected out of creatives the criterion applied to, inside the period.
  const periodAssets = analysedIn(range.from, range.to);
  const periodIds = new Set(periodAssets.map((a) => a.id));
  type Acc = { applicable: Set<string>; affected: Set<string> };
  const byName = new Map<string, Acc>();
  for (const c of input.criteria) {
    if (!periodIds.has(c.assetId)) continue;
    // Technical requirements and the legacy ratio/resolution criteria are facts about the file, not creative weaknesses.
    if (criterionDef(c.name)?.kind === "technical" || c.name === "Aspect ratio" || c.name === "Resolution") continue;
    const acc = byName.get(c.name) ?? { applicable: new Set<string>(), affected: new Set<string>() };
    acc.applicable.add(c.assetId);
    if (c.verdict === "fail") acc.affected.add(c.assetId);
    byName.set(c.name, acc);
  }
  const weaknessRows: WeaknessRow[] = [...byName.entries()]
    .filter(([, v]) => v.affected.size >= MIN_RECURRING)
    .map(([name, v]) => {
      const perClient = new Map<string, { applicable: number; affected: number }>();
      for (const id of v.applicable) {
        const cid = clientOfAsset(id);
        if (!cid) continue;
        const e = perClient.get(cid) ?? { applicable: 0, affected: 0 };
        e.applicable += 1;
        if (v.affected.has(id)) e.affected += 1;
        perClient.set(cid, e);
      }
      return {
        name,
        label: displayName(name),
        affected: v.affected.size,
        applicable: v.applicable.size,
        clients: [...perClient.entries()]
          .filter(([, e]) => e.affected > 0)
          .map(([id, e]) => ({ id, name: known.get(id)?.name ?? "Workspace", ...e }))
          .sort((a, b) => b.affected - a.affected || a.name.localeCompare(b.name)),
        creatives: [...v.affected]
          .map((id) => byId.get(id))
          .filter((a): a is PAsset => Boolean(a))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .slice(0, 6)
          .map((a) => ({ id: a.id, title: a.title, clientId: a.clientId as string })),
      };
    })
    .sort((a, b) => b.affected / b.applicable - a.affected / a.applicable || b.affected - a.affected || a.label.localeCompare(b.label))
    .slice(0, 8);
  const criteriaAssets = new Set(input.criteria.map((c) => c.assetId));
  const basisAssets = periodAssets.filter((a) => criteriaAssets.has(a.id));
  const earlierMethod = basisAssets.filter((a) => (a.methodologyVersion ?? "1.0.0").split(".")[0] !== "2").length;

  // ---- Series. Before the organisation's first record a bucket is unknown, not zero.
  const firstAsset = live.reduce<number | null>((m, a) => (m === null || new Date(a.createdAt).getTime() < m ? new Date(a.createdAt).getTime() : m), null);
  const completed = input.reviewEvents.filter(isCompleteReview);
  const firstReview = [...completed.map((e) => e.createdAt), ...(input.reviewsRecordedSince ? [input.reviewsRecordedSince] : [])].reduce<number | null>((m, iso) => (m === null || new Date(iso).getTime() < m ? new Date(iso).getTime() : m), null);
  const series: Bucket[] = bucketsFor(range).map((b) => {
    const inB = live.filter((a) => inRange(a.createdAt, b.start, b.end));
    const known0 = firstAsset !== null && b.end.getTime() > firstAsset;
    const knownR = firstReview !== null && b.end.getTime() > firstReview;
    return {
      start: b.start.toISOString(),
      label: b.label,
      analysed: known0 ? inB.length : null,
      revise: known0 ? inB.filter(revise).length : null,
      revisions: known0 ? inB.filter(revisionOf).length : null,
      reviews: knownR ? completed.filter((e) => known.has(clientOfAsset(e.assetId) ?? "") && inRange(e.createdAt, b.start, b.end)).length : null,
    };
  });

  // ---- Revision effectiveness: only pairs that can honestly be compared (same scoring method, objective and placements).
  const pairCrit = new Map<string, Set<string>>();
  const hasCriteria = new Set((input.pairCriteria ?? []).map((c) => c.assetId));
  for (const c of input.pairCriteria ?? []) {
    if (c.verdict !== "fail" || criterionDef(c.name)?.kind === "technical") continue;
    const s = pairCrit.get(c.assetId) ?? new Set<string>();
    s.add(c.name);
    pairCrit.set(c.assetId, s);
  }
  let excluded = 0;
  const deltas: number[] = [];
  const originals: number[] = [];
  const revised: number[] = [];
  let resolved = 0, persistent = 0, introduced = 0, pairs = 0;
  for (const rev of periodAssets.filter(revisionOf)) {
    const orig = byId.get(rev.revisionOf as string);
    if (!orig || orig.archivedAt || rev.score == null || orig.score == null) { excluded++; continue; }
    const comparable =
      orig.methodologyVersion === rev.methodologyVersion && orig.objective === rev.objective && [...orig.platforms].sort().join() === [...rev.platforms].sort().join() && hasCriteria.has(orig.id) && hasCriteria.has(rev.id);
    if (!comparable) { excluded++; continue; }
    pairs++;
    deltas.push(Math.round(rev.score) - Math.round(orig.score));
    originals.push(Math.round(orig.score));
    revised.push(Math.round(rev.score));
    const before = pairCrit.get(orig.id) ?? new Set<string>();
    const after = pairCrit.get(rev.id) ?? new Set<string>();
    for (const n of before) {
      if (after.has(n)) persistent++;
      else resolved++;
    }
    for (const n of after) if (!before.has(n)) introduced++;
  }
  const revisionInsight: RevisionInsight = {
    pairs,
    improved: deltas.filter((d) => d > 0).length,
    unchanged: deltas.filter((d) => d === 0).length,
    declined: deltas.filter((d) => d < 0).length,
    medianChange: median(deltas),
    medianOriginal: median(originals),
    medianRevised: median(revised),
    resolved,
    persistent,
    introduced,
    excluded,
  };

  // ---- Feed: operational events only, most recent first.
  const feed: FeedEvent[] = [];
  const name = (id: string | null) => (id ? input.people[id] ?? null : null);
  const cname = (id: string | null) => (id ? known.get(id)?.name ?? null : null);
  for (const a of live.filter((x) => inRange(x.createdAt, range.from, range.to))) {
    feed.push({ id: `a:${a.id}`, at: a.createdAt, kind: revisionOf(a) ? "revision" : "analysed", text: `${revisionOf(a) ? "Revised creative analysed" : "Creative analysed"}: ${a.title}`, clientId: a.clientId, clientName: cname(a.clientId), assetId: a.id, actor: name(a.uploadedBy) });
  }
  for (const e of completed.filter((x) => inRange(x.createdAt, range.from, range.to))) {
    const a = byId.get(e.assetId);
    if (!a) continue;
    feed.push({ id: `r:${e.assetId}:${e.createdAt}`, at: e.createdAt, kind: "review", text: `${e.to === "revision_required" ? "Sent back for revision" : "Approved for testing"}: ${a.title}`, clientId: a.clientId, clientName: cname(a.clientId), assetId: a.id, actor: name(e.actorId) });
  }
  for (const s of input.shares.filter((x) => inRange(x.createdAt, range.from, range.to))) {
    const a = byId.get(s.assetId);
    if (!a) continue;
    feed.push({ id: `s:${s.assetId}:${s.createdAt}`, at: s.createdAt, kind: "shared", text: `Report shared: ${a.title}`, clientId: a.clientId, clientName: cname(a.clientId), assetId: a.id, actor: name(s.createdBy) });
  }
  for (const c of input.clients.filter((x) => inRange(x.createdAt, range.from, range.to))) {
    feed.push({ id: `w:${c.id}`, at: c.createdAt, kind: "workspace", text: `Workspace created: ${c.name}`, clientId: c.id, clientName: c.name, assetId: null, actor: null });
  }
  feed.sort((a, b) => b.at.localeCompare(a.at));

  return {
    range,
    kpis: {
      activeWorkspaces: { value: activeClients(range.from, range.to), previous: activeClients(range.prevFrom, range.prevTo) },
      analysed: { value: periodAssets.length, previous: analysedIn(range.prevFrom, range.prevTo).length },
      revisions: { value: periodAssets.filter(revisionOf).length, previous: analysedIn(range.prevFrom, range.prevTo).filter(revisionOf).length },
      needsAttention: live.filter(revise).length,
      awaitingReview: live.filter((a) => status(a) === "ready_for_review").length,
      tasksInProgress: clients.reduce((n, c) => n + c.tasksInProgress, 0),
      totalAnalysed: live.length,
    },
    clients,
    attention,
    weaknesses: { rows: weaknessRows, basis: basisAssets.length, earlierMethod },
    series,
    revisionInsight,
    feed: feed.slice(0, 12),
  };
}
