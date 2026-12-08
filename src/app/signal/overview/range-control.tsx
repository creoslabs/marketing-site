"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/app/ui";
import { useOutside } from "@/components/app/AppHeader";
import s from "./overview.module.css";

const PRESETS = [
  { key: "7d", label: "Last 7 days" },
  { key: "30d", label: "Last 30 days" },
  { key: "90d", label: "Last 90 days" },
] as const;

// The date range lives in the address (?range=7d|30d|90d or custom with ?from=&to=), so a refresh, a bookmark and back/forward keep it,
// and the server recomputes every period metric from it. Other filters in the address are kept.
export function RangeControl({ current, from, to, maxDate }: { current: "7d" | "30d" | "90d" | "custom"; from: string; to: string; maxDate: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [open, setOpen] = useState(false);
  const [start, setStart] = useState(from);
  const [end, setEnd] = useState(to);
  const ref = useRef<HTMLDivElement>(null);
  useOutside(ref, () => setOpen(false), open);

  const hrefFor = (next: Record<string, string | null>) => {
    const q = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(next)) {
      if (v === null) q.delete(k);
      else q.set(k, v);
    }
    q.delete("page");
    const qs = q.toString();
    return qs ? `${pathname}?${qs}` : pathname;
  };
  const invalid = !start || !end || end < start || end > maxDate || (new Date(end).getTime() - new Date(start).getTime()) / 86400000 > 365;

  return (
    <div ref={ref} style={{ position: "relative" }}>
      <div className={s.segment} role="group" aria-label="Date range">
        {PRESETS.map((p) => (
          <Link key={p.key} href={hrefFor({ range: p.key === "30d" ? null : p.key, from: null, to: null })} scroll={false} className={s.segBtn} aria-current={current === p.key ? "true" : undefined} data-active={current === p.key}>
            {p.label.replace("Last ", "")}
          </Link>
        ))}
        <button type="button" className={s.segBtn} aria-pressed={current === "custom"} aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen((v) => !v)}>
          Custom
        </button>
      </div>
      {open && (
        <div className={s.popover} role="dialog" aria-label="Custom date range">
          <label className={s.field}>
            From
            <input className={s.input} type="date" value={start} max={maxDate} onChange={(e) => setStart(e.target.value)} />
          </label>
          <label className={s.field}>
            To (inclusive)
            <input className={s.input} type="date" value={end} max={maxDate} onChange={(e) => setEnd(e.target.value)} />
          </label>
          {invalid && <span style={{ fontSize: 12, color: "var(--ws-warn-text)" }}>Choose a start on or before the end, no later than today, and no more than a year.</span>}
          <Button
            variant="primary"
            size="sm"
            disabled={invalid}
            onClick={() => {
              setOpen(false);
              router.push(hrefFor({ range: "custom", from: start, to: end }), { scroll: false });
            }}
          >
            Apply range
          </Button>
        </div>
      )}
    </div>
  );
}
