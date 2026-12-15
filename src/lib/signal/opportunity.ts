import { scoredOnly } from "./completeness";
import { classificationState } from "./library-filter";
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
  // An analysis whose frames could not be read has labels nothing visual supports: it is not placed on the map (completeness.ts).
  const pool = uniqueCreatives(all.filter((a) => !a.archivedAt && a.completeness?.state !== "failed")).filter((a) => (filter.format && filter.format !== "all" ? a.format === filter.format : true)).filter((a) => !filter.sinceDays || now - new Date(a.createdAtIso).getTime() <= filter.sinceDays * 86_400_000);
  // The shared definition (library-filter.ts classificationState): only fully classified creatives are placed on the map.
  const both = pool.filter((a) => classificationState(a) === "full");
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

// A short test brief for an angle and a format never made together. Deterministic, from this workspace's own creative only: the concept,
// a hypothesis worded as one, a suggested opening and structure, the one variable that changes, what stays the same (taken from the
// existing creatives it builds on), the creatives to start from, the evidence it needs, and how a team might measure it. Never a claim,
// a result, a prediction or competitor activity.
export type TestBrief = {
  // A whole sentence describing the creative to make ("A UGC creative for whitening strips, led by trust and credibility.").
  concept: string;
  // The concept's name, specific to what this workspace sells where that is known.
  title: string;
  // Why test it: what this workspace's own creative shows (counts only, nothing inferred about audiences or results).
  pattern: string;
  hypothesis: string;
  hook: string;
  structure: string;
  variable: string;
  constant: string;
  evidenceNeeded: string | null;
  measure: string;
  sameFormat: string[];
  sameAngle: string[];
};

const ANGLE_BRIEF: Record<string, { title: string; tension: string; hook: string; structure: string; evidence?: string }> = {
  price_value: { title: "Worth what it costs", tension: "price hesitation", hook: "Open on what it costs against what you get.", structure: "Price or value point → what is included → proof it is worth it → call to action.", evidence: "Prices and comparisons must be current and accurate." },
  convenience: { title: "The effort it saves", tension: "the effort it takes", hook: "Open on the hassle, shown rather than said.", structure: "The hassle → the product removing it → how easy it is → call to action." },
  social_proof: { title: "People who already use it", tension: "doubt that it works for people like them", hook: "Open on a real customer's own words.", structure: "A real customer → what changed for them → the product → call to action.", evidence: "Reviews, ratings and customer counts must be real, attributable and permitted for use, with any commercial relationship disclosed." },
  problem_solution: { title: "The everyday problem, solved", tension: "the problem the viewer lives with", hook: "Open on the problem as the viewer feels it.", structure: "Problem → the product as the answer → demonstration → call to action." },
  product_benefits: { title: "The one benefit that matters", tension: "what the product does for the viewer", hook: "Open on the single biggest benefit, shown.", structure: "Benefit → how the product delivers it → proof → call to action." },
  product_features: { title: "The feature that sets it apart", tension: "how it differs", hook: "Open on the one feature that sets it apart.", structure: "Feature → what it does for the viewer → demonstration → call to action." },
  quality: { title: "How it is made", tension: "concern about quality", hook: "Open on a close-up that shows how it is made.", structure: "Detail of quality → why it matters → the product in use → call to action.", evidence: "Quality claims (materials, testing, durability) need verified substantiation." },
  trust_credibility: { title: "The sceptical first-time user", tension: "scepticism about whether it works", hook: "Open on someone questioning whether the product delivers what it promises.", structure: "Initial doubt → how it is used → an honestly documented result → a fair verdict → call to action.", evidence: "Use genuine demonstrations, verified claims and appropriate disclosures. No fabricated testimonials or results." },
  education: { title: "The question people ask", tension: "not understanding how it works", hook: "Open on a question the viewer wants answered.", structure: "Question → clear explanation → where the product fits → call to action." },
  emotional_appeal: { title: "A moment they recognise", tension: "how it feels", hook: "Open on a moment the audience recognises.", structure: "Relatable moment → feeling → the product's role → call to action." },
  lifestyle: { title: "The product in their life", tension: "whether it fits how they live", hook: "Open on the product in the life the audience wants.", structure: "Setting → the product in natural use → payoff → call to action." },
  brand_differentiation: { title: "What only this brand does", tension: "why this brand rather than another", hook: "Open on what this brand does that others do not.", structure: "Difference → why it matters → proof → call to action.", evidence: "Comparative claims need verified evidence." },
};

// A label in a sentence: lower case, except acronyms and names (UGC, CTA, TikTok).
const inSentence = (label: string) => label.split(" ").map((w) => (/^[A-Z]{2,}$/.test(w) || /[a-z][A-Z]/.test(w) ? w : w.toLowerCase())).join(" ");
const MEASURE: Record<string, string> = {
  awareness: "Run it beside the current creative with the same audience, placement and budget, and compare attention (hook rate, average watch time) and recall where you measure it.",
  engagement: "Run it beside the current creative with the same audience and placement, and compare engagement rate and watch time.",
  traffic: "Run it beside the current creative with the same audience and placement, and compare click-through rate and cost per click.",
  leads: "Run it beside the current creative with the same audience and placement, and compare lead rate and cost per lead.",
  sales: "Run it beside the current creative with the same audience and placement, and compare conversion rate and cost per acquisition.",
  retargeting: "Run it to the same retargeting audience beside the current creative, and compare conversion rate.",
  general: "Run it beside the current creative with the same audience, placement and budget, and compare the metric your campaign is judged on.",
};

// A concept's name, naming the product when this workspace's creative establishes it. Questions are the viewer's, never a claim.
// A product named in the plural ("whitening strips") takes plural verbs.
const isPlural = (p: string) => /[^s]s$/i.test(p.split(/\s+/).pop() ?? "");
const verb = (p: string, one: string, many: string) => (isPlural(p) ? many : one);
const CONCEPT_NAME: Record<string, (p: string) => string> = {
  price_value: (p) => `${verb(p, "Is", "Are")} ${p} worth what ${verb(p, "it costs", "they cost")}?`,
  convenience: (p) => `How much effort ${p} ${verb(p, "saves", "save")}`,
  social_proof: (p) => `What people who use ${p} say`,
  problem_solution: (p) => `The everyday problem ${p} ${verb(p, "solves", "solve")}`,
  product_benefits: (p) => `The one benefit of ${p} that matters`,
  product_features: (p) => `What sets ${p} apart`,
  quality: (p) => `How ${p} ${verb(p, "is", "are")} made`,
  trust_credibility: (p) => `${verb(p, "Does", "Do")} ${p} hold up to a sceptic?`,
  education: (p) => `The question people ask about ${p}`,
  emotional_appeal: (p) => `A moment people who use ${p} recognise`,
  lifestyle: (p) => `${p.charAt(0).toUpperCase()}${p.slice(1)} in everyday life`,
};
// Who or what opens the creative in each format; a person only where the format has one.
const FORMAT_LEAD: Record<string, { lead: string; person: boolean }> = {
  talking_head: { lead: "a presenter", person: true }, testimonial: { lead: "a customer", person: true }, ugc: { lead: "a creator", person: true },
  founder_led: { lead: "the founder", person: true }, expert_explainer: { lead: "an expert", person: true },
};
function hookFor(angle: string, format: string, product: string, fallback: string): string {
  const f = FORMAT_LEAD[format];
  const who = f ? `${f.lead.charAt(0).toUpperCase()}${f.lead.slice(1)}` : null;
  if (!who) return fallback;
  switch (angle) {
    case "trust_credibility": return `${who} questions whether ${product} really ${verb(product, "works", "work")}, before trying ${verb(product, "it", "them")} on camera.`;
    case "problem_solution": return `${who} shows the problem as they live with it, before ${product} appears.`;
    case "social_proof": return `${who} says, in their own words, why they use ${product}.`;
    case "price_value": return `${who} sets what ${product} costs against what it includes.`;
    case "convenience": return `${who} shows the hassle first, then how ${product} ${verb(product, "removes", "remove")} it.`;
    case "education": return `${who} asks the question people have about ${product}, then answers it.`;
    case "product_benefits": return `${who} shows the single benefit of ${product} that matters most.`;
    default: return fallback;
  }
}
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// A product as the analyses read it is lower case ("hismile v34 whitening strips"). Its leading word takes the capitals the workspace's
// own creative gives it ("Hismile – 1508…"); nothing else is changed.
function withNameCase(offering: string | null, assets: Asset[]): string | null {
  if (!offering) return offering;
  const cased = new Map<string, string>();
  for (const a of assets) for (const w of a.filename.match(/\b[A-Z][A-Za-z0-9]+\b/g) ?? []) if (!cased.has(w.toLowerCase())) cased.set(w.toLowerCase(), w);
  // Only the leading word, where a brand name sits ("hismile v34 whitening strips"); a model code ("v34") is written as one.
  return offering.replace(/^[a-z][a-z0-9]*\b/, (w) => cased.get(w) ?? w).replace(/\b(v\d+)\b/gi, (v) => v.toUpperCase());
}

export function testBrief(angle: string, format: string, assets: Asset[]): TestBrief {
  const angleLabel = DIMENSIONS.find((d) => d.key === "messagingAngle")!.values.find((v) => v.value === angle)?.label ?? angle;
  const formatLabel = DIMENSIONS.find((d) => d.key === "visualFormat")!.values.find((v) => v.value === format)?.label ?? format;
  const b = ANGLE_BRIEF[angle] ?? { title: `${angleLabel} in a new format`, tension: "what the creative is for", hook: "Open on the idea in its clearest form.", structure: "Hook → message → proof → call to action." };
  const live = uniqueCreatives(assets.filter((a) => !a.archivedAt && a.completeness?.state !== "failed"));
  const full = live.filter((a) => classificationState(a) === "full");
  const top = (xs: Asset[]) => scoredOnly(xs).sort((x, y) => y.score - x.score).slice(0, 2).map((a) => a.id);
  const sameFormatAssets = full.filter((a) => a.classification?.visualFormat?.value === format && a.classification?.messagingAngle?.value !== angle);
  // What this workspace mostly does now, so the hypothesis names the real comparison.
  const count = (vals: (string | undefined)[]) => [...vals.filter((v): v is string => !!v).reduce((m, v) => m.set(v, (m.get(v) ?? 0) + 1), new Map<string, number>())].sort((x, y) => y[1] - x[1])[0]?.[0] ?? null;
  const dominantAngle = count(full.map((a) => a.classification?.messagingAngle?.value));
  const dominantLabel = dominantAngle ? DIMENSIONS.find((d) => d.key === "messagingAngle")!.values.find((v) => v.value === dominantAngle)?.label ?? dominantAngle : null;
  const base = sameFormatAssets.length ? sameFormatAssets : full;
  const durations = base.map((a) => a.durationSeconds).filter((d): d is number => typeof d === "number" && d > 0).sort((x, y) => x - y);
  const median = durations.length ? durations[Math.floor(durations.length / 2)] : null;
  const placement = count(base.flatMap((a) => a.platforms.slice(0, 1)));
  const objective = count(base.map((a) => a.objective ?? undefined)) ?? "general";
  // The product, as this workspace's own analyses read it: the one most of the related creatives advertise.
  const offering = withNameCase(count(base.concat(full).map((a) => (a.offering ?? undefined)?.toLowerCase())), live);
  const product = offering ?? "the product";
  const withAngle = full.filter((a) => a.classification?.messagingAngle?.value === angle).length;
  const withFormat = full.filter((a) => a.classification?.visualFormat?.value === format).length;
  const dominantCount = dominantAngle ? full.filter((a) => a.classification?.messagingAngle?.value === dominantAngle).length : 0;
  const keptParts = [offering ? `the product (${offering})` : "the product", "any current offer", median ? `a length of about ${Math.round(median)} seconds` : null, placement ? `the ${placement.replace(/^Facebook & Instagram /, "Meta ")} placement` : null, "the closing call to action"].filter(Boolean) as string[];
  const kept = `${keptParts.slice(0, -1).join(", ")} and ${keptParts[keptParts.length - 1]}`;
  const article = /^[aeiou]/i.test(formatLabel) || /^UGC$/.test(formatLabel) ? (/^UGC$/.test(formatLabel) ? "A" : "An") : "A";
  return {
    concept: `${article} ${inSentence(formatLabel)} creative${offering ? ` for ${offering}` : ""}, led by ${inSentence(angleLabel)}.`,
    title: ANGLE_BRIEF[angle] && CONCEPT_NAME[angle] ? CONCEPT_NAME[angle](product) : b.title,
    pattern: `This workspace has ${plural(withAngle, `${inSentence(angleLabel)}-led creative`)} and ${plural(withFormat, `${inSentence(formatLabel)} creative`)}, but none that combines them.${dominantLabel && dominantAngle !== angle ? ` Most of its classified creative is led by ${inSentence(dominantLabel)} (${dominantCount} of ${full.length}).` : ""}`,
    hypothesis: `Leading ${/^[aeiou]/i.test(formatLabel) && !/^U[A-Z]/.test(formatLabel) ? "an" : "a"} ${inSentence(formatLabel)} creative with ${inSentence(angleLabel)} may answer ${b.tension} more directly than ${dominantLabel && dominantAngle !== angle ? `the workspace's current ${inSentence(dominantLabel)} creative` : "the current creative"}. A hypothesis to test, not a prediction.`,
    hook: hookFor(angle, format, product, b.hook),
    structure: b.structure,
    variable: `The messaging angle: a ${inSentence(angleLabel)}-led opening against ${dominantLabel && dominantAngle !== angle ? `the current ${inSentence(dominantLabel)}-led approach` : "the current approach"}, in the same ${inSentence(formatLabel)} format.`,
    constant: `Keep ${kept}, as in the creatives it builds on.`,
    evidenceNeeded: b.evidence ? `${b.evidence} Signal does not verify claims.` : null,
    measure: MEASURE[objective] ?? MEASURE.general,
    sameFormat: top(sameFormatAssets),
    sameAngle: top(full.filter((a) => a.classification?.messagingAngle?.value === angle && a.classification?.visualFormat?.value !== format)),
  };
}
