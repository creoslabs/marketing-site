import type { ReactNode } from "react";
import styles from "./dashboard.module.css";

// Small, dependency-free charts for the operator dashboard. They take their colours from the app's tokens, so
// they follow whatever theme the app is in. Brand yellow carries the main series; a neutral tone carries
// context; the app's warning tone is used only for failures, always with a symbol and a label next to it.
// Every mark names itself to hover and to screen readers, and every chart has a table behind it.
//
// Each chart is drawn at three widths and the one that fits the card is shown (a container query decides), so
// axis text stays a readable size in a narrow phone card and in a wide desktop card alike.

export const COLORS = {
  primary: "var(--ws-accent)",
  failure: "var(--ws-warn)",
  neutral: "var(--ws-ink-45)",
  grid: "var(--ws-hairline)",
  text: "var(--ws-ink-60)",
  strong: "var(--ws-ink)",
  surface: "var(--ws-surface)",
  band: "var(--ws-surface-header)",
} as const;

export type DayStatus = "ok" | "unavailable" | "partial";
export type Point = { label: string; value: number; status?: DayStatus };
export type StackPoint = { label: string; a: number; b: number; status?: DayStatus };

export const fmtInt = (n: number) => Math.round(n).toLocaleString("en-AU");
export const fmtCompact = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 10_000 ? `${(n / 1000).toFixed(0)}K` : n >= 1000 ? `${(n / 1000).toFixed(1)}K` : fmtInt(n));
export const fmtUsd = (n: number) => `$${n < 1 ? n.toFixed(3) : n.toFixed(2)}`;
export const dayLabel = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });

// An axis that ends on a round number with up to four evenly spaced steps. With whole-number data every tick is a
// whole number, so a count axis never shows 2.5 or a rounded "3" that isn't 3.
export function niceScale(max: number, integer: boolean): { top: number; ticks: number[]; step: number } {
  const target = Math.max(max, integer ? 1 : 0);
  if (target <= 0) return { top: 1, ticks: [0, 1], step: 1 };
  const unit = integer ? 1 : 10 ** (Math.floor(Math.log10(target)) - 1);
  for (let exp = 0; exp < 12; exp++) {
    for (const m of [1, 2, 5]) {
      const step = m * 10 ** exp * unit;
      const n = Math.ceil(target / step);
      if (n <= 4) return { top: step * n, ticks: Array.from({ length: n + 1 }, (_, i) => +(i * step).toFixed(6)), step };
    }
  }
  return { top: target, ticks: [0, target], step: target };
}

const usdAxis = (step: number) => (n: number) => `$${n.toFixed(Math.max(2, Math.min(3, Math.ceil(-Math.log10(step)))))}`;

// ---- geometry: the same drawing at three widths ----
const WIDTHS = [360, 520, 720] as const;
const H = 150;
const L = 42;
const R = 8;
const T = 10;
const B = 22;
const plotH = H - T - B;
const plotWidth = (w: number) => w - L - R;

// Draws `build` at each width; CSS shows the one that fits the card. Hidden ones are out of the accessibility tree.
function Sized({ build }: { build: (w: number) => ReactNode }) {
  return (
    <>
      {WIDTHS.map((w) => (
        <div key={w} className={styles[`v${w}` as "v360" | "v520" | "v720"]}>
          {build(w)}
        </div>
      ))}
    </>
  );
}

type XLabel = { x: number; text: string; anchor: "start" | "middle" | "end" };

function Axes({ w, ticks, top, format, xLabels }: { w: number; ticks: number[]; top: number; format: (n: number) => string; xLabels: XLabel[] }) {
  return (
    <>
      {ticks.map((v) => {
        const y = T + plotH - (v / top) * plotH;
        return (
          <g key={v}>
            <line x1={L} x2={w - R} y1={y} y2={y} stroke={COLORS.grid} strokeWidth={1} />
            <text x={L - 6} y={y + 4} textAnchor="end" fontSize={11} fill={COLORS.text}>
              {format(v)}
            </text>
          </g>
        );
      })}
      {xLabels.map((l) => (
        <text key={`${l.text}-${l.x}`} x={l.x} y={H - 6} textAnchor={l.anchor} fontSize={11} fill={COLORS.text}>
          {l.text}
        </text>
      ))}
    </>
  );
}

// Shaded band over days that have no data (tracking hadn't started), so they can't be mistaken for zero.
function NoDataBand({ count, slot }: { count: number; slot: number }) {
  if (count <= 0) return null;
  const width = slot * count;
  return (
    <g>
      <rect x={L} y={T} width={width} height={plotH} fill={COLORS.band} opacity={0.8}>
        <title>No data: tracking hadn&apos;t started on these days</title>
      </rect>
      {width > 96 && (
        <text x={L + width / 2} y={T + plotH / 2 + 4} textAnchor="middle" fontSize={11} fill={COLORS.text}>
          No data yet
        </text>
      )}
    </g>
  );
}

const xLabelsFor = (labels: string[], xAt: (i: number) => number, firstAvail: number): XLabel[] => {
  if (labels.length === 0) return [];
  const last = labels.length - 1;
  const mid = Math.floor((firstAvail + last) / 2);
  const out: XLabel[] = [{ x: xAt(firstAvail), text: labels[firstAvail], anchor: "start" }];
  if (mid > firstAvail && mid < last) out.push({ x: xAt(mid), text: labels[mid], anchor: "middle" });
  if (last > firstAvail) out.push({ x: xAt(last), text: labels[last], anchor: "end" });
  return out;
};

const firstAvailable = (statuses: (DayStatus | undefined)[]) => Math.max(0, statuses.findIndex((s) => s !== "unavailable"));

// A long run of "no data" days at the start would waste most of the chart. Keep one shaded slot so the gap is still
// visible, and give the room to the days that have data. The table behind the chart still lists every day.
function trimLead<T extends { status?: DayStatus }>(data: T[]): T[] {
  const lead = data.findIndex((d) => d.status !== "unavailable");
  return lead > 2 ? data.slice(lead - 1) : data;
}

// Column chart: one series, bars at most 24px wide, rounded at the top only, square on the baseline.
export function ColumnChart({ data: all, format = fmtInt, integer = true, usd = false, name }: { data: Point[]; format?: (n: number) => string; integer?: boolean; usd?: boolean; name: string }) {
  const data = trimLead(all);
  const max = Math.max(0, ...data.map((d) => d.value));
  const { top, ticks, step } = niceScale(max, integer);
  const axisFormat = usd ? usdAxis(step) : integer ? fmtInt : format;
  const unavailable = data.filter((d) => d.status === "unavailable").length;
  const first = firstAvailable(data.map((d) => d.status));
  const peak = data.reduce((m, d, i) => (d.status !== "unavailable" && d.value > (data[m]?.value ?? -1) ? i : m), first);
  return (
    <Sized
      build={(w) => {
        const slot = plotWidth(w) / Math.max(1, data.length);
        const bw = Math.min(24, Math.max(2, slot - 2));
        const xOf = (i: number) => L + slot * i + (slot - bw) / 2;
        return (
          <svg viewBox={`0 0 ${w} ${H}`} role="img" aria-label={name} className={styles.svg}>
            <Axes w={w} ticks={ticks} top={top} format={axisFormat} xLabels={xLabelsFor(data.map((d) => d.label), (i) => xOf(i) + (i === data.length - 1 ? bw : 0), first)} />
            <NoDataBand count={unavailable} slot={slot} />
            {data.map((d, i) => {
              if (d.status === "unavailable") return null;
              const note = d.status === "partial" ? " (today, so far)" : "";
              const h = (d.value / top) * plotH;
              const x = xOf(i);
              if (h <= 0) {
                return (
                  <rect key={i} x={x} y={T + plotH - 1} width={bw} height={1.5} fill={COLORS.text}>
                    <title>{`${d.label}${note}: ${format(d.value)}`}</title>
                  </rect>
                );
              }
              const r = Math.min(4, bw / 2, h);
              const y = T + plotH - h;
              return (
                <path key={i} d={`M${x},${T + plotH} V${y + r} Q${x},${y} ${x + r},${y} H${x + bw - r} Q${x + bw},${y} ${x + bw},${y + r} V${T + plotH} Z`} fill={COLORS.primary} opacity={d.status === "partial" ? 0.55 : 1}>
                  <title>{`${d.label}${note}: ${format(d.value)}`}</title>
                </path>
              );
            })}
            {data[peak] && data[peak].value > 0 && (
              <text x={Math.min(Math.max(xOf(peak) + bw / 2, L + 16), w - R - 16)} y={Math.max(T + 10, T + plotH - (data[peak].value / top) * plotH - 5)} textAnchor="middle" fontSize={11} fill={COLORS.strong} stroke={COLORS.surface} strokeWidth={3} paintOrder="stroke">
                {format(data[peak].value)}
              </text>
            )}
          </svg>
        );
      }}
    />
  );
}

// Two measures stacked in each column: the main series on the baseline (yellow), the other above it (the failure
// tone), a 2px gap between them. The legend and the table say which is which, so colour is never the only cue.
export function StackedColumnChart({ data: all, aName, bName, name }: { data: StackPoint[]; aName: string; bName: string; name: string }) {
  const data = trimLead(all);
  const max = Math.max(0, ...data.map((d) => d.a + d.b));
  const { top, ticks } = niceScale(max, true);
  const unavailable = data.filter((d) => d.status === "unavailable").length;
  const first = firstAvailable(data.map((d) => d.status));
  const scale = (v: number) => (v / top) * plotH;
  return (
    <Sized
      build={(w) => {
        const slot = plotWidth(w) / Math.max(1, data.length);
        const bw = Math.min(24, Math.max(2, slot - 2));
        const xOf = (i: number) => L + slot * i + (slot - bw) / 2;
        return (
          <svg viewBox={`0 0 ${w} ${H}`} role="img" aria-label={name} className={styles.svg}>
            <Axes w={w} ticks={ticks} top={top} format={fmtInt} xLabels={xLabelsFor(data.map((d) => d.label), (i) => xOf(i) + (i === data.length - 1 ? bw : 0), first)} />
            <NoDataBand count={unavailable} slot={slot} />
            {data.map((d, i) => {
              if (d.status === "unavailable") return null;
              const note = d.status === "partial" ? " (today, so far)" : "";
              const x = xOf(i);
              const ha = scale(d.a);
              const hb = scale(d.b);
              const tip = `${d.label}${note}: ${fmtInt(d.a)} ${aName.toLowerCase()}, ${fmtInt(d.b)} ${bName.toLowerCase()}`;
              if (ha <= 0 && hb <= 0) {
                return (
                  <rect key={i} x={x} y={T + plotH - 1} width={bw} height={1.5} fill={COLORS.text}>
                    <title>{tip}</title>
                  </rect>
                );
              }
              const topOfA = T + plotH - ha;
              const gap = ha > 0 && hb > 0 ? 2 : 0;
              const topOfB = topOfA - gap - hb;
              const r = (h: number) => Math.min(4, bw / 2, h);
              const roundTop = (y: number, h: number) => `M${x},${y + h} V${y + r(h)} Q${x},${y} ${x + r(h)},${y} H${x + bw - r(h)} Q${x + bw},${y} ${x + bw},${y + r(h)} V${y + h} Z`;
              return (
                <g key={i} opacity={d.status === "partial" ? 0.55 : 1}>
                  {ha > 0 && (hb > 0 ? <rect x={x} y={topOfA} width={bw} height={ha} fill={COLORS.primary} /> : <path d={roundTop(topOfA, ha)} fill={COLORS.primary} />)}
                  {hb > 0 && <path d={roundTop(topOfB, hb)} fill={COLORS.failure} />}
                  <title>{tip}</title>
                </g>
              );
            })}
          </svg>
        );
      }}
    />
  );
}

// Line chart for one series over time: 2px line, a faint wash under it, an end dot with a surface ring. The current
// day is drawn hollow so it reads as unfinished. Days with no data are shaded, not drawn as zero.
export function LineChart({ data: all, format = fmtInt, name }: { data: Point[]; format?: (n: number) => string; name: string }) {
  const data = trimLead(all);
  const max = Math.max(0, ...data.map((d) => d.value));
  const { top, ticks } = niceScale(max, true);
  const first = firstAvailable(data.map((d) => d.status));
  const last = data.length - 1;
  return (
    <Sized
      build={(w) => {
        const step = data.length > 1 ? plotWidth(w) / (data.length - 1) : 0;
        const xAt = (i: number) => L + step * i;
        const pts = data.map((d, i) => ({ d, i })).filter(({ d }) => d.status !== "unavailable").map(({ d, i }) => [xAt(i), T + plotH - (d.value / top) * plotH, i] as const);
        const line = pts.map(([x, y], k) => `${k ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
        return (
          <svg viewBox={`0 0 ${w} ${H}`} role="img" aria-label={name} className={styles.svg}>
            <Axes w={w} ticks={ticks} top={top} format={fmtInt} xLabels={xLabelsFor(data.map((d) => d.label), xAt, first)} />
            <NoDataBand count={first} slot={step} />
            {pts.length > 1 && <path d={`${line} L${pts[pts.length - 1][0]},${T + plotH} L${pts[0][0]},${T + plotH} Z`} fill={COLORS.primary} opacity={0.1} />}
            {pts.length > 1 && <path d={line} fill="none" stroke={COLORS.primary} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />}
            {pts.map(([x, y, i]) => {
              const partial = data[i].status === "partial";
              return (
                <circle key={i} cx={x} cy={y} r={i === last ? 5 : 8} fill={i === last ? (partial ? COLORS.surface : COLORS.primary) : "transparent"} stroke={i === last ? (partial ? COLORS.primary : COLORS.surface) : "none"} strokeWidth={2}>
                  <title>{`${data[i].label}${partial ? " (today, so far)" : ""}: ${format(data[i].value)}`}</title>
                </circle>
              );
            })}
          </svg>
        );
      }}
    />
  );
}

// Ranked horizontal bars, largest first, one hue, the value at the tip of each bar.
export function RankedBars({ rows, format = fmtInt, name }: { rows: { label: ReactNode; value: number; note?: string }[]; format?: (n: number) => string; name: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul aria-label={name} className={styles.ranked}>
      {rows.map((r, i) => (
        <li key={i}>
          <span className={styles.rankedLabel} title={typeof r.label === "string" ? r.label : undefined}>
            {r.label}
          </span>
          <span className={styles.rankedTrack} aria-hidden="true">
            <span className={styles.rankedFill} style={{ width: `${Math.max(2, (r.value / max) * 100)}%` }} />
          </span>
          <span className={styles.rankedValue}>
            {format(r.value)}
            {r.note && <span className={styles.rankedNote}>{r.note}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

// One legend style everywhere: a swatch, then the name. A faded swatch explains today's lighter mark.
export function Legend({ items }: { items: { label: string; color: string; faded?: boolean; symbol?: string }[] }) {
  return (
    <ul className={styles.legend} aria-label="Legend">
      {items.map((it) => (
        <li key={it.label}>
          <span aria-hidden="true" className={styles.swatch} style={{ background: it.color, opacity: it.faded ? 0.55 : 1 }} />
          {it.symbol && <span aria-hidden="true">{it.symbol}</span>}
          {it.label}
        </li>
      ))}
    </ul>
  );
}

// The numbers behind a chart. On a narrow screen each row becomes a small stacked block (the label comes from
// the column heading), so a table is readable without sideways scrolling.
export function DataTable({ columns, rows, align }: { columns: string[]; rows: ReactNode[][]; align?: ("left" | "right")[] }) {
  const side = (i: number) => (align ? align[i] : i === 0 ? "left" : "right");
  return (
    <div className={styles.tableWrap} tabIndex={0} role="region" aria-label="Table data">
      <table className={`${styles.table} ${styles.stack}`}>
        <thead>
          <tr>
            {columns.map((c, i) => (
              <th key={c} scope="col" className={side(i) === "right" ? styles.num : undefined}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) =>
                j === 0 ? (
                  <th key={j} scope="row" data-label={columns[j]}>
                    {c}
                  </th>
                ) : (
                  <td key={j} data-label={columns[j]} className={side(j) === "right" ? styles.num : undefined}>
                    {c}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
