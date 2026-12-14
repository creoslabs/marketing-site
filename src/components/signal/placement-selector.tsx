"use client";

import { useRef, type KeyboardEvent } from "react";
import NextImage from "next/image";
import { Pill, type PillTone } from "./signal-ui";
import p from "./placement-selector.module.css";
import { FAMILIES, inPlacementOrder, placementDef, placementsOf, suitabilityOf, SUITABILITY_LABEL, type CreativeSpecs, type PlacementFamily, type Suitability, type SuitabilityLevel } from "@/app/signal/placements";
import type { Platform } from "@/app/signal/data";

// Placements on New analysis: a row of platform tiles (tabs) over the placements of the platform being looked at. Placements may be
// chosen on several platforms; a tile is highlighted, with a count, while any of its placements is chosen. Each placement says, in a
// word and a dot, how well the waiting files suit it, and why when they may not. Only the chosen placements are assessed.
//
// A placement no waiting file can run gets no row: the reason is said once, under the list (platformNote), not under every row.
//
// `files` are the waiting files' own facts (read in the browser). With several files a placement's state is the strictest across
// them.

export type FileSpecs = CreativeSpecs & { name: string };
export type PlatformTab = { id: PlacementFamily; name: string; mark: string; markW: number; markH: number };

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

const list = (xs: string[]) => (xs.length <= 1 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
const familyName = (f: PlacementFamily) => FAMILIES.find((x) => x.id === f)?.name ?? f;

// The placements to pre-select for these files on these platforms: the ones every file suits, in the selector's order.
export function suggestedPlacements(platforms: PlacementFamily[], files: FileSpecs[]): Platform[] {
  if (files.length === 0) return [];
  return FAMILIES.filter((f) => platforms.includes(f.id))
    .flatMap((f) => placementsOf(f.id))
    .filter((d) => files.every((f) => suitabilityOf(d.id, f).level === "recommended"))
    .map((d) => d.id);
}

function whatFilesAre(files: FileSpecs[]): string {
  return files.every((f) => f.format === "carousel") ? "carousels" : files.every((f) => f.format === "static") ? "still images" : files.every((f) => f.format === "video") ? "video" : "these files";
}

// "No placement Signal assesses can run still images. Add a video." when no placement on any platform can run the files, else null.
export function noPlacementRuns(files: FileSpecs[]): string | null {
  if (files.length === 0) return null;
  if (!FAMILIES.flatMap((f) => placementsOf(f.id)).every((d) => placementSuitability(d.id, files).level === "unsupported")) return null;
  return `No placement Signal assesses can run ${whatFilesAre(files)}.`;
}

// Why some of one platform's placements are not listed, in one sentence, or null when every one is.
export function platformNote(family: PlacementFamily, files: FileSpecs[]): string | null {
  if (files.length === 0) return null;
  const all = placementsOf(family);
  const off = all.filter((d) => placementSuitability(d.id, files).level === "unsupported");
  if (off.length === 0) return null;
  const reasons = [...new Set(off.map((d) => placementSuitability(d.id, files).reasons[0]))];
  // One reason shared by every missing placement (a carousel's) is said as it is.
  if (reasons.length === 1 && whatFilesAre(files) === "carousels") return reasons[0];
  if (whatFilesAre(files) === "still images") return off.length === all.length ? `${familyName(family)} runs video only.` : `${list(off.map((d) => d.label))} run video only.`;
  return reasons.join(" ");
}

// "Meta Stories and Reels; TikTok For You feed (In-Feed)": the chosen placements by platform, for the line under the list.
export function chosenSummary(selected: Platform[]): string {
  return FAMILIES.map((f) => ({ f, labels: inPlacementOrder(selected).filter((x) => placementDef(x)?.family === f.id).map((x) => placementDef(x)!.label) }))
    .filter((x) => x.labels.length > 0)
    .map((x) => `${x.f.name} ${list(x.labels)}`)
    .join("; ");
}

// TikTok's mark drawn inline so its white stroke takes the ink colour: white on dark, near-black on light, as TikTok's own guidance has
// it on a light background (the file's /brand/signal/platforms/tiktok.svg is white only and fades on the light theme's tiles).
const TT_RED = "#FF004F"; // sg-literal: TikTok's brand red
const TT_CYAN = "#00F2EA"; // sg-literal: TikTok's brand cyan
function TikTokMark({ width, height }: { width: number; height: number }) {
  return (
    <svg width={width} height={height} viewBox="0 0 13.2414 15" fill="none" aria-hidden="true">
      <path d="M9.8131 5.40109C10.7792 6.09135 11.9628 6.49748 13.241 6.49748V4.03903C12.9991 4.03913 12.7578 4.01389 12.5211 3.96372V5.89888C11.243 5.89888 10.0596 5.49279 9.09326 4.80259V9.81962C9.09326 12.3294 7.0576 14.3638 4.54671 14.3638C3.60983 14.3638 2.739 14.0808 2.01564 13.5952C2.84126 14.439 3.99264 14.9624 5.2664 14.9624C7.7775 14.9624 9.81321 12.928 9.81321 10.4181V5.40109H9.8131ZM10.7012 2.92081C10.2074 2.38169 9.88324 1.68497 9.8131 0.91469V0.5985H9.13091C9.30264 1.57748 9.88841 2.41386 10.7012 2.92081ZM3.60378 11.6693C3.3279 11.3079 3.17878 10.8656 3.17948 10.4109C3.17948 9.26302 4.11057 8.33229 5.25931 8.33229C5.47336 8.33218 5.68614 8.36503 5.89019 8.42969V5.91626C5.65174 5.88362 5.41112 5.86971 5.1706 5.87483V7.83114C4.96646 7.76646 4.75356 7.73363 4.53941 7.73379C3.39072 7.73379 2.45969 8.66441 2.45969 9.81243C2.45969 10.6242 2.92505 11.327 3.60378 11.6693Z" fill={TT_RED} />
      <path d="M9.09326 4.80253C10.0596 5.49274 11.2429 5.89883 12.5211 5.89883V3.96367C11.8076 3.81176 11.176 3.43914 10.7012 2.92081C9.88831 2.41381 9.30264 1.57743 9.13091 0.5985H7.33903V10.418C7.33495 11.5627 6.40547 12.4896 5.25921 12.4896C4.58379 12.4896 3.98369 12.1678 3.60367 11.6693C2.92505 11.327 2.45964 10.6241 2.45964 9.81248C2.45964 8.66457 3.39067 7.73384 4.53936 7.73384C4.75945 7.73384 4.97157 7.76809 5.17055 7.83119V5.87488C2.70372 5.92583 0.719845 7.94038 0.719845 10.418C0.719845 11.6548 1.21386 12.7761 2.01569 13.5953C2.73905 14.0808 3.60983 14.3639 4.54676 14.3639C7.05771 14.3639 9.09331 12.3294 9.09331 9.81962L9.09326 4.80253Z" fill="var(--ws-ink)" />
      <path d="M12.5211 3.96362V3.44048C11.8777 3.44142 11.247 3.26133 10.7012 2.92081C11.1844 3.44954 11.8206 3.81415 12.5211 3.96372M9.13086 0.598448C9.1145 0.504909 9.10194 0.410746 9.09321 0.31619V0H6.61903V9.81957C6.6151 10.9642 5.68562 11.8911 4.53931 11.8911C4.21434 11.8916 3.89381 11.8156 3.60362 11.6694C3.98364 12.1678 4.58374 12.4896 5.25916 12.4896C6.40536 12.4896 7.33495 11.5628 7.33898 10.418V0.5985L9.13086 0.598448ZM5.17066 5.87483V5.31781C4.96391 5.28958 4.75548 5.27545 4.54681 5.2755C2.0356 5.2755 0 7.31002 0 9.81957C0 11.393 0.800017 12.7796 2.01574 13.5952C1.21391 12.776 0.719897 11.6547 0.719897 10.418C0.719897 7.94038 2.70372 5.92578 5.17066 5.87483Z" fill={TT_CYAN} />
    </svg>
  );
}

export const panelId = "placement-panel";
const tabId = (f: PlacementFamily) => `placement-tab-${f}`;

// The platform tiles. A tile opens its platform's placements (one at a time, as tabs do: arrows, Home and End move between them); it
// is highlighted while any of its placements is chosen, and says how many in a count and in its name.
export function PlatformTabs({
  tabs,
  current,
  onSelect,
  selected,
  disabled,
  labelledBy,
}: {
  tabs: PlatformTab[];
  current: PlacementFamily;
  onSelect: (f: PlacementFamily) => void;
  selected: Platform[];
  disabled?: boolean;
  labelledBy: string;
}) {
  const refs = useRef<Partial<Record<PlacementFamily, HTMLButtonElement | null>>>({});
  const countOf = (f: PlacementFamily) => selected.filter((x) => placementDef(x)?.family === f).length;
  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const at = tabs.findIndex((t) => t.id === current);
    const to = e.key === "ArrowRight" ? (at + 1) % tabs.length : e.key === "ArrowLeft" ? (at - 1 + tabs.length) % tabs.length : e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : -1;
    if (to < 0) return;
    e.preventDefault();
    onSelect(tabs[to].id);
    refs.current[tabs[to].id]?.focus();
  }
  return (
    <div className={p.tabs} role="tablist" aria-labelledby={labelledBy} onKeyDown={onKeyDown}>
      {tabs.map((t) => {
        const on = t.id === current;
        const n = countOf(t.id);
        return (
          <button
            key={t.id}
            ref={(el) => {
              refs.current[t.id] = el;
            }}
            id={tabId(t.id)}
            type="button"
            role="tab"
            aria-selected={on}
            aria-controls={panelId}
            aria-label={n ? `${t.name}, ${n} ${n === 1 ? "placement" : "placements"} chosen` : t.name}
            tabIndex={on ? 0 : -1}
            disabled={disabled}
            className={p.tab}
            data-chosen={n > 0 || undefined}
            onClick={() => onSelect(t.id)}
          >
            {t.id === "tiktok" ? <TikTokMark width={t.markW * 1.25} height={t.markH * 1.25} /> : <NextImage src={t.mark} alt="" width={t.markW * 1.25} height={t.markH * 1.25} unoptimized />}
            {n > 0 && (
              <span className={p.count} aria-hidden="true">
                {n}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

// The placements of the platform being looked at, as a checklist. `selected` holds every chosen placement on every platform.
export function PlacementSelector({
  family,
  files,
  selected,
  onChange,
  disabled,
}: {
  family: PlacementFamily;
  files: FileSpecs[];
  selected: Platform[];
  onChange: (next: Platform[]) => void;
  disabled?: boolean;
}) {
  const known = files.length > 0;
  const toggle = (id: Platform, on: boolean) => onChange(inPlacementOrder(on ? [...selected.filter((x) => x !== id), id] : selected.filter((x) => x !== id)));
  // Only the placements that can run the files are listed; the rest are explained once, below.
  const items = placementsOf(family).filter((d) => !known || placementSuitability(d.id, files).level !== "unsupported");
  const note = platformNote(family, files);
  return (
    <div className={p.groups} id={panelId} role="tabpanel" aria-labelledby={tabId(family)}>
      {items.map((d) => {
        const s = placementSuitability(d.id, files);
        const checked = selected.includes(d.id);
        const hintId = `placement-hint-${d.id.replace(/\W+/g, "-")}`;
        return (
          <div key={d.id} className={p.item} data-level={known ? s.level : undefined}>
            <label className={p.row}>
              <input
                type="checkbox"
                className={p.box}
                checked={checked}
                disabled={disabled}
                onChange={(e) => toggle(d.id, e.target.checked)}
                aria-label={`${familyName(family)} ${d.label}`}
                aria-describedby={known ? [`${hintId}-state`, s.reasons.length ? hintId : null].filter(Boolean).join(" ") : undefined}
              />
              <span className={p.name}>{d.label}</span>
              {known && (
                <span id={`${hintId}-state`}>
                  <Pill tone={TONE[s.level]}>{SUITABILITY_LABEL[s.level]}</Pill>
                </span>
              )}
            </label>
            {/* The reason is shown once a placement that may need adapting is ticked; until then the word says enough, and screen
                readers still hear the reason. */}
            {known && s.reasons.length > 0 && (
              <p id={hintId} className={checked ? p.hint : p.srOnly}>
                {s.reasons.slice(0, 2).join(" ")}
              </p>
            )}
          </div>
        );
      })}
      {note && <p className={p.unavailable}>{note}</p>}
    </div>
  );
}
