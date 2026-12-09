import type { ReactNode } from "react";

// Small, dependency-free charts for the operator dashboard. One hue (the brand yellow), thin marks, hairline
// grid, text in text colours. Every chart has a table view, and every mark names itself to hover and to
// screen readers, so nothing depends on colour or on seeing the plot.

const MARK = "var(--ws-accent)";
const GRID = "var(--ws-hairline)";
const INK = "var(--ws-ink-60)";
const SURFACE = "var(--ws-surface)";

export type Point = { label: string; value: number };

export const fmtInt = (n: number) => Math.round(n).toLocaleString("en-AU");
export const fmtCompact = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 10_000 ? `${(n / 1000).toFixed(0)}K` : n >= 1000 ? `${(n / 1000).toFixed(1)}K` : fmtInt(n));
export const fmtUsd = (n: number) => `$${n < 1 ? n.toFixed(3) : n.toFixed(2)}`;
export const dayLabel = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });

// A round top for the y axis (1, 2, 4, 6, 8 or 10 times a power of ten), so the middle tick is also a clean number.
function niceMax(max: number): number {
  if (max <= 0) return 1;
  const pow = 10 ** Math.floor(Math.log10(max));
  const f = max / pow;
  return ([1, 2, 4, 6, 8, 10].find((s) => f <= s) ?? 10) * pow;
}

const W = 720;
const H = 200;
const L = 44;
const R = 12;
const T = 12;
const B = 26;
const plotW = W - L - R;
const plotH = H - T - B;

type XLabel = { x: number; text: string; anchor: "start" | "middle" | "end" };

function Axes({ top, format, xLabels }: { top: number; format: (n: number) => string; xLabels: XLabel[] }) {
  // A whole-number axis that only reaches 1 has no whole-number middle, so it gets two ticks instead of a rounded half.
  const fractions = format === fmtInt && top < 2 ? [0, 1] : [0, 0.5, 1];
  return (
    <>
      {fractions.map((f) => (
        <g key={f}>
          <line x1={L} x2={W - R} y1={T + plotH - f * plotH} y2={T + plotH - f * plotH} stroke={GRID} strokeWidth={1} />
          <text x={L - 8} y={T + plotH - f * plotH + 4} textAnchor="end" fontSize={11} fill={INK}>
            {format(top * f)}
          </text>
        </g>
      ))}
      {xLabels.map((l) => (
        <text key={`${l.text}-${l.x}`} x={l.x} y={H - 6} textAnchor={l.anchor} fontSize={11} fill={INK}>
          {l.text}
        </text>
      ))}
    </>
  );
}

// Column chart: one series, bars at most 24px wide, rounded at the top only, square on the baseline.
export function ColumnChart({ data, format = fmtInt, name }: { data: Point[]; format?: (n: number) => string; name: string }) {
  const top = niceMax(Math.max(0, ...data.map((d) => d.value)));
  const slot = plotW / Math.max(1, data.length);
  const bw = Math.min(24, Math.max(2, slot - 2)); // a 2px gap between neighbours
  const peak = data.reduce((m, d, i) => (d.value > data[m].value ? i : m), 0);
  const xOf = (i: number) => L + slot * i + (slot - bw) / 2;
  const last = data.length - 1;
  const xLabels: XLabel[] = data.length
    ? [
        { x: xOf(0), text: data[0].label, anchor: "start" },
        { x: L + plotW / 2, text: data[Math.floor(last / 2)].label, anchor: "middle" },
        { x: xOf(last) + bw, text: data[last].label, anchor: "end" },
      ]
    : [];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={name} style={{ width: "100%", height: "auto", display: "block" }}>
      <Axes top={top} format={format} xLabels={xLabels} />
      {data.map((d, i) => {
        const h = (d.value / top) * plotH;
        const x = xOf(i);
        if (h <= 0) {
          return (
            <rect key={i} x={x} y={T + plotH - 1} width={bw} height={1} fill={GRID}>
              <title>{`${d.label}: ${format(d.value)}`}</title>
            </rect>
          );
        }
        const r = Math.min(4, bw / 2, h);
        const y = T + plotH - h;
        return (
          <path key={i} d={`M${x},${T + plotH} V${y + r} Q${x},${y} ${x + r},${y} H${x + bw - r} Q${x + bw},${y} ${x + bw},${y + r} V${T + plotH} Z`} fill={MARK}>
            <title>{`${d.label}: ${format(d.value)}`}</title>
          </path>
        );
      })}
      {data[peak] && data[peak].value > 0 && (
        <text x={Math.min(Math.max(xOf(peak) + bw / 2, L + 12), W - R - 12)} y={Math.max(T + 10, T + plotH - (data[peak].value / top) * plotH - 6)} textAnchor="middle" fontSize={11} fill="var(--ws-ink)" stroke={SURFACE} strokeWidth={3} paintOrder="stroke">
          {format(data[peak].value)}
        </text>
      )}
    </svg>
  );
}

// Line chart for one series over time: 2px line, a faint wash under it, an end dot with a surface ring.
export function LineChart({ data, format = fmtInt, name }: { data: Point[]; format?: (n: number) => string; name: string }) {
  const top = niceMax(Math.max(0, ...data.map((d) => d.value)));
  const step = data.length > 1 ? plotW / (data.length - 1) : 0;
  const pts = data.map((d, i) => [L + step * i, T + plotH - (d.value / top) * plotH] as const);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const last = data.length - 1;
  const xLabels: XLabel[] = data.length
    ? [
        { x: L, text: data[0].label, anchor: "start" },
        { x: L + plotW / 2, text: data[Math.floor(last / 2)].label, anchor: "middle" },
        { x: W - R, text: data[last].label, anchor: "end" },
      ]
    : [];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={name} style={{ width: "100%", height: "auto", display: "block" }}>
      <Axes top={top} format={format} xLabels={xLabels} />
      {pts.length > 1 && <path d={`${line} L${pts[last][0]},${T + plotH} L${pts[0][0]},${T + plotH} Z`} fill={MARK} opacity={0.1} />}
      {pts.length > 1 && <path d={line} fill="none" stroke={MARK} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />}
      {pts.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i === last ? 5 : 8} fill={i === last ? MARK : "transparent"} stroke={i === last ? SURFACE : "none"} strokeWidth={2}>
          <title>{`${data[i].label}: ${format(data[i].value)}`}</title>
        </circle>
      ))}
    </svg>
  );
}

// Ranked horizontal bars, largest first, one hue, the value at the tip of each bar.
export function RankedBars({ rows, format = fmtInt, name }: { rows: { label: ReactNode; value: number; note?: string }[]; format?: (n: number) => string; name: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul aria-label={name} style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 10 }}>
      {rows.map((r, i) => (
        <li key={i} style={{ display: "grid", gridTemplateColumns: "minmax(110px, 200px) 1fr auto", gap: 12, alignItems: "center", fontSize: 14 }}>
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={typeof r.label === "string" ? r.label : undefined}>
            {r.label}
          </span>
          <span style={{ display: "block", height: 14 }} aria-hidden="true">
            <span style={{ display: "block", height: 14, width: `${Math.max(2, (r.value / max) * 100)}%`, background: MARK, borderRadius: "0 4px 4px 0" }} />
          </span>
          <span style={{ fontVariantNumeric: "tabular-nums" }}>
            {format(r.value)}
            {r.note && <span style={{ color: INK, fontSize: 12, marginLeft: 8 }}>{r.note}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

// The numbers behind a chart, for anyone who can't or would rather not read the plot.
export function TableView({ summary, columns, rows, open }: { summary: string; columns: string[]; rows: (string | number)[][]; open?: boolean }) {
  return (
    <details open={open} style={{ marginTop: 8 }}>
      <summary style={{ cursor: "pointer", fontSize: 13, color: INK, minHeight: 24 }}>{summary}</summary>
      <div style={{ overflowX: "auto", maxHeight: 280, marginTop: 8 }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr>
              {columns.map((c, i) => (
                <th key={c} scope="col" style={{ textAlign: i === 0 ? "left" : "right", padding: "4px 8px", color: INK, fontWeight: 500 }}>
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} style={{ borderTop: `1px solid ${GRID}` }}>
                {r.map((c, j) =>
                  j === 0 ? (
                    <th key={j} scope="row" style={{ textAlign: "left", padding: "4px 8px", fontWeight: 400 }}>
                      {c}
                    </th>
                  ) : (
                    <td key={j} style={{ textAlign: "right", padding: "4px 8px", fontVariantNumeric: "tabular-nums" }}>
                      {c}
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

export function Tile({ label, value, note }: { label: string; value: ReactNode; note?: ReactNode }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
      <span style={{ fontSize: 13, color: INK }}>{label}</span>
      <span style={{ fontSize: 30, fontWeight: 600, lineHeight: 1.1 }}>{value}</span>
      {note && <span style={{ fontSize: 13, color: INK }}>{note}</span>}
    </div>
  );
}
