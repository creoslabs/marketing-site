"use client";

import { useState, type ReactNode } from "react";
import { InfoTip } from "./info-tip";
import styles from "./dashboard.module.css";

// One card for every chart: a title, an optional explanation, and the same Chart / Table switch in the same place.
// Both views are rendered, only one is shown, so the table is always the exact numbers behind the chart.
export function ChartCard({
  title,
  info,
  legend,
  chart,
  table,
  note,
  defaultView = "chart",
  tableOnly = false,
}: {
  title: string;
  info?: string;
  legend?: ReactNode;
  chart?: ReactNode;
  table: ReactNode;
  note?: ReactNode;
  defaultView?: "chart" | "table";
  tableOnly?: boolean;
}) {
  const hasChart = Boolean(chart) && !tableOnly;
  const [view, setView] = useState<"chart" | "table">(hasChart ? defaultView : "table");
  return (
    <section className={styles.card} aria-label={title}>
      <div className={styles.cardHead}>
        <h3 className={styles.cardTitle}>
          {title}
          {info && <InfoTip label={`About ${title}`}>{info}</InfoTip>}
        </h3>
        {hasChart && (
          <div className={styles.seg} role="group" aria-label={`${title}: view`}>
            <button type="button" className={styles.segBtn} aria-pressed={view === "chart"} onClick={() => setView("chart")}>
              Chart
            </button>
            <button type="button" className={styles.segBtn} aria-pressed={view === "table"} onClick={() => setView("table")}>
              Table
            </button>
          </div>
        )}
      </div>
      {hasChart && (
        <div className={styles.panelBody} hidden={view !== "chart"}>
          {chart}
        </div>
      )}
      <div className={styles.panelBody} hidden={view !== "table"}>
        {table}
      </div>
      {legend && view === "chart" && legend}
      {note && <p className={styles.muted} style={{ margin: 0 }}>{note}</p>}
    </section>
  );
}
