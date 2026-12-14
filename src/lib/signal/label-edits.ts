import { DIMENSIONS, labelFor, type Resolved } from "./taxonomy";

// One creative's labels as the report reads them: what to show (resolved), what Signal inferred, and what the team set over it.
// `overrides[dimension]` is a value the team chose, or null for "not known"; a dimension absent from it follows Signal's inference.
export type CreativeLabels = {
  resolved: Partial<Record<string, Resolved>>;
  inferred: Record<string, string>;
  overrides: Record<string, string | null>;
};

// The choice that means "go back to what Signal inferred". Not a taxonomy value, so it can never be saved as one.
export const USE_INFERENCE = "__signal";

// What a dimension's list starts on: the team's choice when there is one, otherwise Signal's; "" is "Not known".
export function currentChoice(labels: CreativeLabels, dimension: string): string {
  if (dimension in labels.overrides) return labels.overrides[dimension] ?? "";
  return labels.inferred[dimension] ?? "";
}

// The fixed list for one dimension: "Not known", then the taxonomy's values. When the team has overridden it, a first option returns
// it to Signal's inference, named so the person sees what that is.
export function choicesFor(labels: CreativeLabels, dimension: string): { value: string; label: string }[] {
  const d = DIMENSIONS.find((x) => x.key === dimension);
  if (!d) return [];
  const back =
    dimension in labels.overrides
      ? [{ value: USE_INFERENCE, label: labels.inferred[dimension] ? `Signal’s inference (${labelFor(dimension, labels.inferred[dimension])})` : "Signal’s inference (not known)" }]
      : [];
  return [...back, { value: "", label: "Not known" }, ...d.values];
}

export type LabelEdit = { type: "classification"; dimension: string; value: string | null; reset: boolean };

// The requests a save makes: one per dimension whose choice changed. Choosing what Signal already inferred, with no override in place,
// changes nothing and sends nothing.
export function labelEdits(labels: CreativeLabels, chosen: Record<string, string>): LabelEdit[] {
  const out: LabelEdit[] = [];
  for (const d of DIMENSIONS) {
    const next = chosen[d.key];
    if (next === undefined || next === currentChoice(labels, d.key)) continue;
    if (next === USE_INFERENCE) {
      if (d.key in labels.overrides) out.push({ type: "classification", dimension: d.key, value: null, reset: true });
      continue;
    }
    out.push({ type: "classification", dimension: d.key, value: next || null, reset: false });
  }
  return out;
}
