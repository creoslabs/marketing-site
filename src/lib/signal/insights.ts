import { LEGACY_METHODOLOGY_VERSION, MIN_PEERS_FOR_COMPARISON, PLACEMENTS_SINCE, objectiveLabel, versionAtLeast, type Objective } from "@/app/signal/methodology";
import { PLATFORM_LABEL, type Platform } from "@/app/signal/data";

// Benchmarks you can trust: scores are only compared with scores that mean the same
// thing. A readiness score depends on the format, the placement, the campaign
// objective and the scoring method, so a "cohort" is a group of analyses that share
// all four, and a median is shown only for a cohort with enough in it. Everything is
// pure, so it is tested against fixtures.

export type InsightAsset = {
  id: string;
  score: number;
  format: import("@/app/signal/data").AssetFormat;
  // The primary placement: the one the headline score belongs to.
  platform: Platform;
  // Every placement it was assessed for. From 2.3.0 the headline is their average, so the whole set is what it belongs to.
  placements?: Platform[];
  objective: Objective | null | undefined;
  methodologyVersion?: string | null;
  createdAtIso: string;
  revisionOf?: string | null;
};

export type Cohort = {
  key: string;
  label: string;
  n: number;
  // Present only when the cohort is big enough for a median to mean something.
  median: number | null;
  range: [number, number] | null;
  // Later analyses against earlier ones within the same cohort. Needs at least six.
  trend: number | null;
};

const medianOf = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return Math.round(s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2);
};

// The smallest cohort in which a trend within the cohort is shown.
export const MIN_FOR_TREND = 6;

// What a score belongs to: before 2.3.0 the first placement (its score was the headline); from 2.3.0 the set of chosen placements.
const placementsOf = (a: InsightAsset): Platform[] => (versionAtLeast(a.methodologyVersion ?? LEGACY_METHODOLOGY_VERSION, PLACEMENTS_SINCE) && a.placements?.length ? [...a.placements].sort() : [a.platform]);

export function buildCohorts(assets: InsightAsset[]): Cohort[] {
  const groups = new Map<string, InsightAsset[]>();
  for (const a of assets) {
    const method = a.methodologyVersion ?? LEGACY_METHODOLOGY_VERSION;
    const key = [a.format, placementsOf(a).join("+"), a.objective ?? "general", method].join("|");
    groups.set(key, [...(groups.get(key) ?? []), a]);
  }
  return [...groups.entries()]
    .map(([key, list]) => {
      const first = list[0];
      const method = first.methodologyVersion ?? LEGACY_METHODOLOGY_VERSION;
      const scores = list.map((x) => x.score);
      const enough = list.length >= MIN_PEERS_FOR_COMPARISON;
      const ordered = [...list].sort((a, b) => a.createdAtIso.localeCompare(b.createdAtIso));
      const half = Math.floor(ordered.length / 2);
      const trend = ordered.length >= MIN_FOR_TREND ? medianOf(ordered.slice(-half).map((x) => x.score)) - medianOf(ordered.slice(0, half).map((x) => x.score)) : null;
      return {
        key,
        label: `${first.format === "video" ? "Video" : first.format === "carousel" ? "Carousel" : "Static"} · ${placementsOf(first).map((p) => PLATFORM_LABEL[p]).join(" + ")} · ${objectiveLabel(first.objective)} · method v${method}`,
        n: list.length,
        median: enough ? medianOf(scores) : null,
        range: enough ? ([Math.min(...scores), Math.max(...scores)] as [number, number]) : null,
        trend,
      };
    })
    .sort((a, b) => b.n - a.n || a.label.localeCompare(b.label));
}

export type RevisionResult = { id: string; parentId: string; delta: number | null; reason: string | null };

// How each revision scored against the one it replaced. A change is shown only when
// the two were scored the same way (placement, objective and method); otherwise the
// reason it can't be compared is given instead of a number that would mislead.
export function revisionResults(assets: InsightAsset[]): RevisionResult[] {
  const byId = new Map(assets.map((a) => [a.id, a]));
  const out: RevisionResult[] = [];
  for (const a of assets) {
    if (!a.revisionOf) continue;
    const parent = byId.get(a.revisionOf);
    if (!parent) continue;
    const method = (x: InsightAsset) => x.methodologyVersion ?? LEGACY_METHODOLOGY_VERSION;
    const reason =
      placementsOf(parent).join("+") !== placementsOf(a).join("+")
        ? "Scored for different placements"
        : (parent.objective ?? "general") !== (a.objective ?? "general")
          ? "Scored against a different campaign objective"
          : method(parent) !== method(a)
            ? "Scored with a different method version"
            : parent.format !== a.format
              ? "A different format"
              : null;
    out.push({ id: a.id, parentId: parent.id, delta: reason ? null : Math.round(a.score) - Math.round(parent.score), reason });
  }
  return out;
}

// Analyses per week for the last `weeks` weeks, oldest first. Counts only.
export function weeklyActivity(assets: { createdAtIso: string }[], weeks = 8, now = new Date()): { weekStart: string; count: number }[] {
  const DAY = 86_400_000;
  // Weeks start on Monday (UTC), so the buckets are the same wherever the report is read.
  const monday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  const starts = Array.from({ length: weeks }, (_, i) => new Date(monday.getTime() - (weeks - 1 - i) * 7 * DAY));
  return starts.map((start) => ({
    weekStart: start.toISOString().slice(0, 10),
    count: assets.filter((a) => {
      const t = new Date(a.createdAtIso).getTime();
      return t >= start.getTime() && t < start.getTime() + 7 * DAY;
    }).length,
  }));
}
