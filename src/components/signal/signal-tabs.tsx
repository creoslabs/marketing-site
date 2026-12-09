"use client";

import { useRef, type KeyboardEvent, type ReactNode } from "react";
import u from "./signal-ui.module.css";

// Underline tabs from the report. role=tablist with arrow-key movement; the parent owns the selected value and the panel it controls.
export function Tabs<T extends string>({ label, value, options, onChange, idPrefix = "tab" }: { label: string; value: T; options: Array<{ value: T; label: ReactNode; count?: number }>; onChange: (next: T) => void; idPrefix?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  function onKey(e: KeyboardEvent) {
    const i = options.findIndex((o) => o.value === value);
    const go = (n: number) => {
      e.preventDefault();
      const next = options[(n + options.length) % options.length];
      onChange(next.value);
      ref.current?.querySelectorAll<HTMLElement>('[role="tab"]')[(n + options.length) % options.length]?.focus();
    };
    if (e.key === "ArrowRight") go(i + 1);
    else if (e.key === "ArrowLeft") go(i - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(options.length - 1);
  }
  return (
    <div ref={ref} role="tablist" aria-label={label} className={u.tabs} onKeyDown={onKey}>
      {options.map((o) => (
        <button key={o.value} type="button" role="tab" id={`${idPrefix}-${o.value}`} aria-selected={value === o.value} aria-controls={`${idPrefix}-panel-${o.value}`} tabIndex={value === o.value ? 0 : -1} className={`${u.tab} ${value === o.value ? u.tabOn : ""}`} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
