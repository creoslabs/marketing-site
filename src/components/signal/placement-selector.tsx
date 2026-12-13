"use client";

import { Pill, type PillTone } from "./signal-ui";
import p from "./placement-selector.module.css";
import { groupsOf, suitabilityOf, SUITABILITY_LABEL, type CreativeSpecs, type PlacementFamily, type Suitability, type SuitabilityLevel } from "@/app/signal/placements";
import type { Platform } from "@/app/signal/data";

// The placements of one platform as a compact checklist, under the platform cards on New analysis. Each placement says, in a word
// and a dot, how well the files waiting to be analysed suit it, and why when they may not. Only the chosen placements are assessed.
//
// `files` are the waiting files' own facts (read in the browser). With several files a placement's state is the strictest across
// them; a placement no file can run is not supported and cannot be chosen.

export type FileSpecs = CreativeSpecs & { name: string };

const TONE: Record<SuitabilityLevel, PillTone> = { recommended: "good", adapt: "amber", unsupported: "neutral" };

export function placementSuitability(p: Platform, files: FileSpecs[]): Suitability & { forFiles: number } {
  if (files.length === 0) return { level: "recommended", reasons: [], forFiles: 0 };
  const each = files.map((f) => ({ f, s: suitabilityOf(p, f) }));
  const runnable = each.filter((x) => x.s.level !== "unsupported");
  if (runnable.length === 0) return { level: "unsupported", reasons: [each[0].s.reasons[0]], forFiles: 0 };
  const adapt = runnable.filter((x) => x.s.level === "adapt");
  const prefix = (name: string) => (files.length > 1 ? `${name}: ` : "");
  const reasons = [
    ...runnable.flatMap((x) => x.s.reasons.map((r) => `${prefix(x.f.name)}${r}`)),
    ...(runnable.length < files.length ? [`Not for ${files.length - runnable.length} of the ${files.length} files: ${each.find((x) => x.s.level === "unsupported")!.s.reasons[0]}`] : []),
  ];
  return { level: adapt.length ? "adapt" : "recommended", reasons, forFiles: runnable.length };
}

// The placements to pre-select for these files: the ones every file suits.
export function suggestedPlacements(family: PlacementFamily, files: FileSpecs[]): Platform[] {
  if (files.length === 0) return [];
  return groupsOf(family)
    .flatMap((g) => g.items)
    .filter((d) => files.every((f) => suitabilityOf(d.id, f).level === "recommended"))
    .map((d) => d.id);
}

// "YouTube runs video only, so it can't assess still images." when no placement of the platform can run any of the files, else null.
export function noPlacementRuns(family: PlacementFamily, familyName: string, files: FileSpecs[]): string | null {
  if (files.length === 0) return null;
  const all = groupsOf(family).flatMap((g) => g.items);
  if (!all.every((d) => placementSuitability(d.id, files).level === "unsupported")) return null;
  const what = files.every((f) => f.format === "carousel") ? "carousels" : files.every((f) => f.format === "static") ? "still images" : files.every((f) => f.format === "video") ? "video" : "these files";
  return `${familyName} can’t run ${what} in the placements Signal assesses. Choose another platform${what === "still images" ? ", or add a video" : ""}.`;
}

export function PlacementSelector({
  family,
  files,
  selected,
  onChange,
  disabled,
  labelledBy,
}: {
  family: PlacementFamily;
  files: FileSpecs[];
  selected: Platform[];
  onChange: (next: Platform[]) => void;
  disabled?: boolean;
  labelledBy: string;
}) {
  const known = files.length > 0;
  // When the platform can run none of the files, the screen says so once (noPlacementRuns) rather than on every row.
  const allOff = known && groupsOf(family).every((g) => g.items.every((d) => placementSuitability(d.id, files).level === "unsupported"));
  const toggle = (id: Platform, on: boolean) => onChange(on ? [...selected.filter((x) => x !== id), id] : selected.filter((x) => x !== id));
  return (
    <div className={p.groups} role="group" aria-labelledby={labelledBy}>
      {groupsOf(family).map((g) => (
        <div key={g.name ?? "all"} className={p.group}>
          {g.name && <p className={p.groupName}>{g.name}</p>}
          {g.items.map((d) => {
            const s = placementSuitability(d.id, files);
            const off = s.level === "unsupported";
            const checked = selected.includes(d.id) && !off;
            const hintId = `placement-hint-${d.id.replace(/\W+/g, "-")}`;
            return (
              <div key={d.id} className={p.item} data-level={known ? s.level : undefined}>
                <label className={p.row}>
                  <input
                    type="checkbox"
                    className={p.box}
                    checked={checked}
                    disabled={disabled || off}
                    onChange={(e) => toggle(d.id, e.target.checked)}
                    aria-label={d.label}
                    aria-describedby={known ? [`${hintId}-state`, s.reasons.length ? hintId : null].filter(Boolean).join(" ") : undefined}
                  />
                  <span className={p.name}>{d.label}</span>
                  {known && (
                    <span id={`${hintId}-state`}>
                      <Pill tone={TONE[s.level]}>{SUITABILITY_LABEL[s.level]}</Pill>
                    </span>
                  )}
                </label>
                {/* The reason is shown once a placement that may need adapting is ticked (or when it cannot be chosen at all); until
                    then the word says enough, and screen readers still hear the reason. */}
                {known && s.reasons.length > 0 && (
                  <p id={hintId} className={(checked || off) && !allOff ? p.hint : p.srOnly}>
                    {s.reasons.slice(0, 2).join(" ")}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
