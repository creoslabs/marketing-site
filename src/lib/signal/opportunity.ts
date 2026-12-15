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

// A short test brief for an angle and a format never made together. Deterministic and generic to the angle: it suggests a structure and
// names the one variable that changes, never a claim, a result or competitor activity. Examples are this workspace's own creatives that
// already use the format (with another angle) or the angle (in another format), highest readiness first.
export type TestBrief = { concept: string; hook: string; structure: string; variable: string; evidenceNeeded: string | null; sameFormat: string[]; sameAngle: string[] };

const ANGLE_BRIEF: Record<string, { hook: string; structure: string; evidence?: string }> = {
  price_value: { hook: "Open on what it costs against what you get.", structure: "Price or value point → what is included → proof it is worth it → call to action.", evidence: "Prices and comparisons must be current and accurate." },
  convenience: { hook: "Open on the effort it saves, shown rather than said.", structure: "The hassle → the product removing it → how easy it is → call to action." },
  social_proof: { hook: "Open on a real customer's words or rating.", structure: "Real customer voice → what changed for them → product → call to action.", evidence: "Reviews, ratings and customer counts must be real, attributable and permitted for use." },
  problem_solution: { hook: "Open on the problem as the viewer feels it.", structure: "Problem → product as the answer → demonstration → call to action." },
  product_benefits: { hook: "Open on the single biggest benefit, shown.", structure: "Benefit → how the product delivers it → proof → call to action." },
  product_features: { hook: "Open on the one feature that sets it apart.", structure: "Feature → what it does for the viewer → demonstration → call to action." },
  quality: { hook: "Open on a close-up that shows how it is made.", structure: "Detail of quality → why it matters → product in use → call to action.", evidence: "Quality claims (materials, testing, durability) need verified substantiation." },
  trust_credibility: { hook: "Open on who stands behind it and why they can be trusted.", structure: "Source of trust → what they say or checked → product → call to action.", evidence: "Credentials, endorsements, test results and partnerships must be verified, and any commercial relationship disclosed." },
  education: { hook: "Open on a question the viewer wants answered.", structure: "Question → clear explanation → where the product fits → call to action." },
  emotional_appeal: { hook: "Open on a moment the audience recognises.", structure: "Relatable moment → feeling → product's role → call to action." },
  lifestyle: { hook: "Open on the product in the life the audience wants.", structure: "Setting → product in natural use → payoff → call to action." },
  brand_differentiation: { hook: "Open on what this brand does that others do not.", structure: "Difference → why it matters → proof → call to action.", evidence: "Comparative claims need verified evidence." },
};

export function testBrief(angle: string, format: string, assets: Asset[]): TestBrief {
  const angleLabel = DIMENSIONS.find((d) => d.key === "messagingAngle")!.values.find((v) => v.value === angle)?.label ?? angle;
  const formatLabel = DIMENSIONS.find((d) => d.key === "visualFormat")!.values.find((v) => v.value === format)?.label ?? format;
  const b = ANGLE_BRIEF[angle] ?? { hook: "Open on the idea in its clearest form.", structure: "Hook → message → proof → call to action." };
  const live = uniqueCreatives(assets.filter((a) => !a.archivedAt));
  const top = (xs: Asset[]) => [...xs].sort((x, y) => y.score - x.score).slice(0, 2).map((a) => a.id);
  return {
    concept: `A ${formatLabel.toLowerCase()} creative led by ${angleLabel.toLowerCase()}.`,
    hook: b.hook,
    structure: b.structure,
    variable: `The messaging angle. Keep the ${formatLabel.toLowerCase()} format, length and placement the same as your existing ${formatLabel.toLowerCase()} creative, so the angle is the only thing that changes.`,
    evidenceNeeded: b.evidence ? `${b.evidence} Signal does not verify claims.` : null,
    sameFormat: top(live.filter((a) => a.classification?.visualFormat?.value === format && a.classification?.messagingAngle?.value !== angle)),
    sameAngle: top(live.filter((a) => a.classification?.messagingAngle?.value === angle && a.classification?.visualFormat?.value !== format)),
  };
}
