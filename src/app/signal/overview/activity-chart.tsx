"use client";

import { useMemo, useState } from "react";
import type { Bucket } from "@/lib/signal/portfolio";
import s from "./overview.module.css";

const METRICS = [
  { key: "analysed", label: "Creatives analysed", unit: "analysed" },
  { key: "revise", label: "Needing revision", unit: "needing revision" },
  { key: "revisions", label: "Revisions analysed", unit: "revisions analysed" },
  { key: "reviews", label: "Reviews completed", unit: "reviews completed" },
] as const;
type MetricKey = (typeof METRICS)[number]["key"];

const W = 560;
const H = 160;
const PAD = { l: 30, r: 8, t: 10, b: 22 };

// Bars, not a smoothed line: each is a real count for its own day or week. A bucket with no data on record (before the first analysis,
// or before review decisions were recorded) is drawn as a dashed baseline mark and read out as "not recorded", never as zero.
export function ActivityChart({ series, stepLabel, truthNote }: { series: Bucket[]; stepLabel: string; truthNote: string }) {
  const [metric, setMetric] = useState<MetricKey>("analysed");
  const [tip, setTip] = useState<number | null>(null);
  const def = METRICS.find((m) => m.key === metric)!;

  const values = series.map((b) => b[metric]);
  const max = Math.max(1, ...values.map((v) => v ?? 0));
  // Whole-number ticks only: a count of creatives is never fractional.
  const top = max <= 4 ? max : Math.ceil(max / 4) * 4;
  const plotW = W - PAD.l - PAD.r;
  const plotH = H - PAD.t - PAD.b;
  const slot = plotW / Math.max(1, series.length);
  const barW = Math.max(2, Math.min(28, slot * 0.72));
  const y = (v: number) => PAD.t + plotH - (v / top) * plotH;

  const total = useMemo(() => values.reduce<number>((n, v) => n + (v ?? 0), 0), [values]);
  const recorded = values.filter((v) => v !== null).length;
  const ticks = top <= 4 ? Array.from({ length: top + 1 }, (_, i) => i) : [0, top / 4, top / 2, (top * 3) / 4, top];
  const xLabels = [0, Math.floor((series.length - 1) / 2), series.length - 1].filter((v, i, a) => a.indexOf(v) === i);
  const tipText = tip === null ? `${total} ${def.unit} in this period${recorded < series.length ? ` · ${series.length - recorded} ${stepLabel}${series.length - recorded === 1 ? "" : "s"} not recorded` : ""}` : `${series[tip].label}: ${values[tip] === null ? "not recorded" : `${values[tip]} ${def.unit}`}`;

  return (
    <div className={s.chartBox} style={{ position: "relative" }}>
      <div className={s.metricTabs} role="group" aria-label="Metric">
        {METRICS.map((m) => (
          <button key={m.key} type="button" className={s.segBtn} style={{ border: "1px solid var(--ws-hairline-strong)", borderRadius: 999, padding: "5px 12px", minHeight: 30, fontSize: 12 }} aria-pressed={metric === m.key} onClick={() => { setMetric(m.key); setTip(null); }}>
            {m.label}
          </button>
        ))}
      </div>
      <div className={s.tip} role="status" aria-live="polite">
        {tipText}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`${def.label} per ${stepLabel}. ${total} in total.`} style={{ display: "block", maxHeight: 190 }} onMouseLeave={() => setTip(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke="var(--ws-hairline)" strokeWidth={1} />
            <text x={PAD.l - 6} y={y(t) + 4} textAnchor="end" fontSize={10} fill="var(--ws-ink-45)">
              {t}
            </text>
          </g>
        ))}
        {series.map((b, i) => {
          const v = b[metric];
          const x = PAD.l + slot * i + (slot - barW) / 2;
          return (
            <g key={b.start}>
              {/* A wide invisible target so a thin bar is still easy to hover or focus. */}
              <rect x={PAD.l + slot * i} y={PAD.t} width={slot} height={plotH} fill="transparent" tabIndex={0} aria-label={`${b.label}: ${v === null ? "not recorded" : `${v} ${def.unit}`}`} onMouseEnter={() => setTip(i)} onFocus={() => setTip(i)} onBlur={() => setTip(null)} style={{ outline: "none" }} />
              {v === null ? (
                <line x1={x} x2={x + barW} y1={y(0) - 1} y2={y(0) - 1} stroke="var(--ws-ink-45)" strokeWidth={1.5} strokeDasharray="2 2" pointerEvents="none" />
              ) : v === 0 ? (
                <rect x={x} y={y(0) - 1.5} width={barW} height={1.5} fill="var(--ws-ink-45)" pointerEvents="none" />
              ) : (
                <rect x={x} y={y(v)} width={barW} height={y(0) - y(v)} rx={1.5} fill={tip === i ? "var(--ws-ink)" : "var(--ws-ink-60)"} pointerEvents="none" />
              )}
            </g>
          );
        })}
        {xLabels.map((i) => (
          <text key={i} x={PAD.l + slot * i + slot / 2} y={H - 6} textAnchor={i === 0 ? "start" : i === series.length - 1 ? "end" : "middle"} fontSize={10} fill="var(--ws-ink-45)">
            {series[i].label.replace("Week of ", "")}
          </text>
        ))}
      </svg>
      <span className={s.sectionNote}>{truthNote}</span>
      <table className={s.sr}>
        <caption>
          {def.label} per {stepLabel}
        </caption>
        <thead>
          <tr>
            <th>Period</th>
            <th>{def.label}</th>
          </tr>
        </thead>
        <tbody>
          {series.map((b) => (
            <tr key={b.start}>
              <td>{b.label}</td>
              <td>{b[metric] === null ? "Not recorded" : b[metric]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
