"use client";

import { useRef, useState } from "react";
import { OBJECTIVES } from "./methodology";
import { PLATFORM_LABEL, type Platform } from "./data";
import { useDismiss } from "./library-grid";
import { SelectInput } from "@/components/signal/signal-ui";
import { BAND_LABEL, CLASSIFICATION_LABEL, SORT_LABEL, type Band, type LibraryFilter, type Sort } from "@/lib/signal/library-filter";
import l from "./library-view.module.css";

// The library's secondary filters, behind one compact control so the toolbar stays a search box, a sort and the platform chips. Native
// selects inside: keyboard and screen-reader friendly. Each change is applied at once and written to the URL by the caller.

export type FilterOptions = {
  placements: Platform[];
  types: { value: string; label: string }[];
  weaknesses: { label: string; count: number }[];
  formats: ("video" | "static" | "carousel")[];
};

export function SortSelect({ value, onChange }: { value: Sort; onChange: (s: Sort) => void }) {
  return (
    <SelectInput className={l.sortSelect} value={value} aria-label="Sort" onChange={(e) => onChange(e.target.value as Sort)}>
      {(Object.keys(SORT_LABEL) as Sort[]).map((s) => (
        <option key={s} value={s}>
          {SORT_LABEL[s]}
        </option>
      ))}
    </SelectInput>
  );
}

export function FiltersButton({ filter, options, count, onChange }: { filter: LibraryFilter; options: FilterOptions; count: number; onChange: (patch: Partial<LibraryFilter>) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(ref, open, () => setOpen(false));
  const sel = (label: string, value: string, opts: { value: string; label: string }[], set: (v: string | null) => void) => (
    <label className={l.filterField}>
      <span>{label}</span>
      <SelectInput value={value} onChange={(e) => set(e.target.value || null)}>
        <option value="">Any</option>
        {opts.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </SelectInput>
    </label>
  );
  return (
    <div ref={ref} className={l.filterWrap}>
      <button type="button" className={`${l.chip} ${count > 0 ? l.chipOn : ""}`} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        Filters{count > 0 ? ` · ${count}` : ""}
      </button>
      {open && (
        <div className={l.filterPanel} role="dialog" aria-label="Filter creatives">
          {sel("Readiness", filter.band ?? "", (Object.keys(BAND_LABEL) as Band[]).map((b) => ({ value: b, label: BAND_LABEL[b] })), (v) => onChange({ band: v as Band | null }))}
          {options.weaknesses.length > 0 && sel("Weakness", filter.issue ?? "", options.weaknesses.map((w) => ({ value: w.label, label: `${w.label} (${w.count})` })), (v) => onChange({ issue: v }))}
          {sel("Campaign objective", filter.objective ?? "", OBJECTIVES.map((o) => ({ value: o.id, label: o.label })), (v) => onChange({ objective: v as LibraryFilter["objective"] }))}
          {options.placements.length > 1 && sel("Placement", filter.placement ?? "", options.placements.map((p) => ({ value: p, label: PLATFORM_LABEL[p] })), (v) => onChange({ placement: v as Platform | null }))}
          {options.formats.length > 1 && sel("Format", filter.format ?? "", options.formats.map((f) => ({ value: f, label: f === "static" ? "Static image" : f === "video" ? "Video" : "Carousel" })), (v) => onChange({ format: v as LibraryFilter["format"] }))}
          {options.types.length > 0 && sel("Creative type", filter.type ?? "", options.types, (v) => onChange({ type: v }))}
          {sel("Classification", filter.classified ?? "", (["full", "partial", "none", "incomplete"] as const).map((v) => ({ value: v, label: CLASSIFICATION_LABEL[v] })), (v) => onChange({ classified: v as LibraryFilter["classified"] }))}
        </div>
      )}
    </div>
  );
}
