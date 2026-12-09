"use client";

import { TYPE } from "./report-type";
import { PLATFORM_LABEL } from "../../data";
import type { Assessment } from "../../methodology";
import { categoryScores } from "../../presentation";

// The category scores for one placement, as a slim strip: the name, the score, and a bar. It used to sit on the Overview; it is the summary at the
// top of the Checks, where every check behind each category is listed. Same values as before, read from the same assessment.
export function CategoryStrip({ assessment }: { assessment: Assessment }) {
  const cats = categoryScores(assessment);
  if (cats.length === 0) return null;
  return (
    <section aria-label={`Category scores, ${PLATFORM_LABEL[assessment.platform]}`} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <h3 style={TYPE.section}>How it scores by category</h3>
      <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "14px 24px" }}>
        {cats.map((c) => (
          <li key={c.category} title={`${c.strong} of ${c.total} checks strong`} aria-label={`${c.label}: ${c.score} out of 100, ${c.strong} of ${c.total} checks strong`} style={{ display: "flex", flexDirection: "column", gap: 5 }}>
            <span style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 14 }}>
              <span style={{ color: "var(--ws-ink-60)" }}>{c.label}</span>
              <span style={{ fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{c.score}</span>
            </span>
            <span style={{ height: 4, borderRadius: 2, background: "var(--ws-surface-header)", overflow: "hidden" }} aria-hidden="true">
              <span style={{ display: "block", width: `${c.score}%`, height: "100%", borderRadius: 2, background: "var(--ws-ink-60)" }} />
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
