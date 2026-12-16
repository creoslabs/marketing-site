// Recurring patterns in a workspace, turned into a short list of things worth acting on or testing.
//
// Each item says what was observed (a count of this workspace's own creatives), why it matters for the creative (not for results, which
// Signal does not measure), what could be tried next, and which creatives it rests on. Observed facts and hypotheses are kept apart: how
// often an approach is used says nothing about whether it works, and the wording never implies that it does. Below the minimum sample no
// pattern is called a pattern.
//
// Pure: no I/O.

import { DIMENSIONS } from "./taxonomy";
import type { Asset } from "@/app/signal/data";

export const MIN_FOR_PATTERN = 5;
const SHARE = 0.4; // a weakness in at least 40% of the creatives assessed on it
const CONCENTRATED = 0.7; // one approach in at least 70% of classified creatives

export type StrategicItem = {
  id: string;
  kind: "weakness" | "concentration";
  observed: string;
  why: string;
  next: string;
  // A test is a hypothesis; a fix is a correction to existing creative.
  nextKind: "fix" | "test";
  basis: number;
  href: string | null;
};

// Why a recurring weakness matters, by its label (the categories both methods share). Creative terms only.
const WHY: [RegExp, string][] = [
  [/safe zone|framing/i, "Text, products or logos that sit under the placement's interface can be covered by captions, buttons or the profile row when the ad runs."],
  [/product|brand/i, "If the product or brand is hard to identify, viewers who stop early may not know what was advertised."],
  [/hook|opening/i, "The opening seconds decide whether a viewer keeps watching; a weak opening limits everything after it."],
  [/message|clarity|value/i, "A message that takes too long to land, or competes with others, is easy to miss in a feed."],
  [/sound|caption|text/i, "Many people watch with the sound off; what the voiceover carries needs to be readable on screen too."],
  [/legib/i, "Text that is too small, low-contrast or brief cannot be read at feed speed."],
  [/pac|duration|length/i, "A pace or length that does not suit the placement makes the creative feel out of place there."],
  [/native|platform/i, "Creative that looks out of place on the platform is easier to scroll past."],
  [/call to action|cta/i, "Without a clear next step that suits the objective, an interested viewer has nowhere to go."],
];
const NEXT: [RegExp, string][] = [
  [/safe zone|framing/i, "Move captions, end cards and disclaimers inside the margins on the next edits, starting with the creatives that run on Stories and Reels."],
  [/product|brand/i, "Show the product, or name the brand, earlier on the next edits."],
  [/hook|opening/i, "Rework the first two seconds on the next edits so the hook lands before a viewer can scroll."],
  [/message|clarity|value/i, "State one primary message earlier and remove competing ones on the next edits."],
  [/sound|caption|text/i, "Add burned-in captions or key lines on screen on the next edits."],
  [/legib/i, "Increase text size, contrast and hold time on the next edits."],
  [/pac|duration|length/i, "Cut placement-specific versions at the length each placement suits."],
  [/native|platform/i, "Try a more native treatment for the placements where it read as out of place."],
  [/call to action|cta/i, "Add a clear call to action that suits the campaign objective on the next edits."],
];
const pick = (list: [RegExp, string][], label: string, fallback: string) => list.find(([re]) => re.test(label))?.[1] ?? fallback;
const labelOf = (dim: string, value: string) => DIMENSIONS.find((d) => d.key === dim)?.values.find((v) => v.value === value)?.label ?? value.replace(/_/g, " ");

export function strategicItems(args: { assets: Asset[]; weaknesses: { label: string; ids: string[]; applicable: number }[] }): { items: StrategicItem[]; withheld: string[] } {
  const items: StrategicItem[] = [];
  const withheld: string[] = [];
  const live = args.assets.filter((a) => !a.archivedAt);

  // 1. The most widespread weakness, when enough creatives were assessed on it.
  const top = args.weaknesses.filter((w) => w.applicable >= MIN_FOR_PATTERN).sort((a, b) => b.ids.length / b.applicable - a.ids.length / a.applicable)[0];
  if (top && top.ids.length / top.applicable >= SHARE && top.ids.length >= 2) {
    items.push({
      id: `weakness-${top.label}`,
      kind: "weakness",
      // "all 16", never "16 of the 16" (the same wording as the dashboard, lib/signal/dashboard.ts).
      observed: `${top.label} is weak in ${top.ids.length >= top.applicable ? `all ${top.applicable}` : `${top.ids.length} of the ${top.applicable}`} creatives assessed on it.`,
      why: pick(WHY, top.label, "It recurs across this workspace's creative, so a fix applies to most new edits."),
      next: pick(NEXT, top.label, "Address it on the next edits."),
      nextKind: "fix",
      basis: top.applicable,
      href: `/signal?issue=${encodeURIComponent(top.label)}`,
    });
  } else {
    withheld.push(`A recurring weakness is shown once at least ${MIN_FOR_PATTERN} creatives have been assessed on the same check.`);
  }

  // 2. Concentration: most classified creative uses one messaging angle or one visual format. Frequency is not effectiveness, so the
  // suggestion is a test that keeps everything else the same and changes one variable.
  for (const dim of ["messagingAngle", "visualFormat"] as const) {
    const classified = live.filter((a) => a.classification?.[dim]?.value);
    if (classified.length < MIN_FOR_PATTERN) {
      withheld.push(`Patterns in ${dim === "messagingAngle" ? "messaging angle" : "creative format"} are shown once at least ${MIN_FOR_PATTERN} creatives are classified.`);
      continue;
    }
    const counts = new Map<string, number>();
    for (const a of classified) counts.set(a.classification![dim]!.value, (counts.get(a.classification![dim]!.value) ?? 0) + 1);
    const [value, n] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    if (n / classified.length < CONCENTRATED) continue;
    const used = counts.size;
    const label = labelOf(dim, value);
    const other = dim === "messagingAngle" ? DIMENSIONS.find((d) => d.key === dim)?.values.find((v) => !counts.has(v.value) && v.value === "trust_credibility")?.label ?? DIMENSIONS.find((d) => d.key === dim)?.values.find((v) => !counts.has(v.value))?.label : null;
    items.push({
      id: `concentration-${dim}`,
      kind: "concentration",
      observed: `${n >= classified.length ? `All ${n}` : `${n} of ${classified.length}`} classified creatives use ${dim === "messagingAngle" ? `the ${label.toLowerCase()} angle` : `the ${label.toLowerCase()} format`}${used <= 2 ? `; only ${used} ${dim === "messagingAngle" ? "angles are" : "formats are"} represented` : ""}.`,
      why: "When almost every creative takes the same approach, the workspace has nothing to compare it with, so there is no way to tell from this creative whether another approach would read better. How often an approach is used says nothing about how well it works.",
      next: dim === "messagingAngle"
        ? `Test a ${other ? `${other.toLowerCase()}` : "different"}-led version in the same format, so the angle is the only thing that changes.`
        : `Test the strongest message in a different format, so the format is the only thing that changes.`,
      nextKind: "test",
      basis: classified.length,
      href: null,
    });
  }
  return { items: items.slice(0, 3), withheld };
}
