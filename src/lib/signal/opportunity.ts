import { DIMENSIONS } from "./taxonomy";
import { uniqueCreatives } from "./dashboard";
import type { Asset } from "@/app/signal/data";

// A map of messaging angles against creative formats across this workspace's own creative. It describes what has been made, nothing
// more: a combination nobody has made is a gap in the portfolio, not evidence of a market opportunity, and is offered only as a
// hypothesis to test. Below MIN_CLASSIFIED classified creatives no cell is called anything but "insufficient data".
// Competitor coverage is not part of this map because Signal does not collect competitor advertising.

export const MIN_CLASSIFIED = 10;

export type CellState = "frequent" | "infrequent" | "unobserved" | "insufficient";

export type Cell = { angle: string; format: string; count: number; state: CellState; assetIds: string[] };

export type OpportunityMap = {
  // Creatives that have both an angle and a format.
  sample: number;
  // Creatives with neither or only one of the two, left out of the grid and counted here.
  unclassified: number;
  angles: { value: string; label: string; total: number }[];
  formats: { value: string; label: string; total: number }[];
  cells: Cell[];
  // The count at which a cell is "frequent": at least three, and at least a tenth of the sample.
  frequentAt: number;
  // Combinations of an angle and a format that are each in use but never made together, the most-used pairs first. Empty until
  // there is enough labelled creative to call anything missing. Each is a hypothesis to test, not a finding.
  gaps: { angle: string; format: string }[];
  // Messaging angles in the taxonomy that no classified creative uses (only once there is enough labelled creative).
  unusedAngles: { value: string; label: string }[];
  enough: boolean;
};

const ANGLES = DIMENSIONS.find((d) => d.key === "messagingAngle")!.values;
const FORMATS = DIMENSIONS.find((d) => d.key === "visualFormat")!.values;

export function opportunityMap(all: Asset[], filter: { format?: "video" | "static" | "all"; sinceDays?: number | null } = {}, now = Date.now()): OpportunityMap {
  const pool = uniqueCreatives(all.filter((a) => !a.archivedAt)).filter((a) => (filter.format && filter.format !== "all" ? a.format === filter.format : true)).filter((a) => !filter.sinceDays || now - new Date(a.createdAtIso).getTime() <= filter.sinceDays * 86_400_000);
  const both = pool.filter((a) => a.classification?.messagingAngle && a.classification?.visualFormat);
  const enough = both.length >= MIN_CLASSIFIED;
  const count = new Map<string, Asset[]>();
  for (const a of both) {
    const key = `${a.classification!.messagingAngle!.value}|${a.classification!.visualFormat!.value}`;
    count.set(key, [...(count.get(key) ?? []), a]);
  }
  const angleTotals = ANGLES.map((x) => ({ value: x.value, label: x.label, total: both.filter((a) => a.classification!.messagingAngle!.value === x.value).length }));
  const formatTotals = FORMATS.map((x) => ({ value: x.value, label: x.label, total: both.filter((a) => a.classification!.visualFormat!.value === x.value).length }));
  // Only rows and columns that have been used, plus nothing invented. Unused rows and columns appear in the hypotheses, not the grid.
  const usedAngles = angleTotals.filter((x) => x.total > 0);
  const usedFormats = formatTotals.filter((x) => x.total > 0);
  // Frequent: at least three, and at least a tenth of the sample.
  const frequentAt = Math.max(3, Math.ceil(both.length / 10));
  const cells: Cell[] = [];
  for (const ang of usedAngles) {
    for (const fmt of usedFormats) {
      const assets = count.get(`${ang.value}|${fmt.value}`) ?? [];
      const n = assets.length;
      cells.push({ angle: ang.value, format: fmt.value, count: n, assetIds: assets.map((a) => a.id), state: !enough ? "insufficient" : n >= frequentAt ? "frequent" : n > 0 ? "infrequent" : "unobserved" });
    }
  }
  // Unobserved combinations of an angle and a format that are each in use elsewhere. Ordered by how much the angle and the format are
  // used on their own (a pair of familiar pieces never put together first), then by the grid's own order. Ordering only: nothing is scored.
  const totalOf = (list: { value: string; total: number }[], v: string) => list.find((x) => x.value === v)?.total ?? 0;
  const gaps = enough
    ? cells
        .filter((x) => x.state === "unobserved")
        .map((c, i) => ({ c, i, weight: totalOf(usedAngles, c.angle) + totalOf(usedFormats, c.format) }))
        .sort((a, b) => b.weight - a.weight || a.i - b.i)
        .map(({ c }) => ({ angle: c.angle, format: c.format }))
    : [];
  const unusedAngles = enough ? ANGLES.filter((x) => !usedAngles.some((u) => u.value === x.value)).map((x) => ({ value: x.value, label: x.label })) : [];
  return { sample: both.length, unclassified: pool.length - both.length, angles: usedAngles, formats: usedFormats, cells, frequentAt, gaps, unusedAngles, enough };
}
