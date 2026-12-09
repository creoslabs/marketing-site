"use client";

import type { ReactNode } from "react";
import { Button } from "@/components/app/ui";
import { PLATFORM_LABEL, type Platform } from "../../data";
import { readinessTier, type Assessment } from "../../methodology";
import { categoryScores, displayName, readinessTone, RECOMMENDATION_TYPE_LABEL, STRAT_WORD, timestampLabel, type Recommendation } from "../../presentation";
import { placementState } from "@/lib/signal/placement-state";
import { strategicHeadline } from "@/lib/signal/headline";
import type { TabId } from "./report-tab-content";

const TONE: Record<"good" | "amber" | "bad", string> = { good: "var(--ws-success)", amber: "var(--ws-amber)", bad: "var(--ws-error)" };
const link = { all: "unset", cursor: "pointer", display: "inline-flex", alignItems: "center", minHeight: 24, fontSize: 13, fontWeight: 600, textDecoration: "underline", textUnderlineOffset: 3 } as const;

// The first screen of a report: one analysis surface beside a compact preview of the creative.
//   1. The assessment: one score, what it means, one plain sentence of what to do about it.
//   2. What to improve next: up to three recommendation rows, each leading to its full brief.
//   3. How it scores: the category scores as a slim strip.
//   4. Strengths and weaknesses by name, then entry points into the full analysis, and the one disclosure that is left.
// Everything is read from the selected placement's own saved assessment: the same assessment, recommendations and technical
// verification every other tab and the shared report read. Nothing here is computed again or written by a model.
export function ReportOverview({
  viewer,
  viewerWidth,
  assessments,
  selectedPlatform,
  onSelectPlatform,
  stale,
  recs,
  onOpenTab,
  onOpenRecommendation,
  onViewEvidence,
}: {
  viewer: ReactNode;
  // The width the creative is shown at (its shape decides it), so the result sits beside it instead of wrapping below.
  viewerWidth: number;
  assessments: Assessment[];
  selectedPlatform: Platform;
  onSelectPlatform: (p: Platform) => void;
  // Set when the chosen placement hasn't been scored with the current criteria: the primary placement is shown instead.
  stale: string | null;
  recs: Recommendation[];
  frames?: { t: number; url: string }[];
  onOpenTab: (t: TabId) => void;
  // Opens the Recommendations tab at that exact recommendation.
  onOpenRecommendation?: (id: string) => void;
  onViewEvidence: (t: number) => void;
}) {
  const primary = assessments[0];
  const shown = (!stale && assessments.find((a) => a.platform === selectedPlatform)) || primary;
  const state = placementState(shown);
  const primaryState = placementState(primary);
  const isPrimary = shown.platform === primary.platform;
  const tone = readinessTone(state.readiness);
  const top = recs.find((r) => r.kind === "top") ?? recs[0] ?? null;
  // The headline names the strongest result and the biggest gap; the tally is the same helper's summary without the action, which
  // is shown once, as the next action, not repeated in the sentence above it.
  const { headline, summary: tally } = strategicHeadline(state, null);
  const next = recs.filter((r) => r !== top).slice(0, 2);
  const cats = categoryScores(shown);
  const states = assessments.map(placementState);
  // The three to act on, the most important first.
  const three = top ? [top, ...next] : [];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 32 }}>
      {/* The creative takes about a quarter of the width; the analysis takes the rest. When the screen is too narrow for both, the analysis comes first and the creative follows. */}
      <section aria-label="Result" style={{ display: "flex", flexDirection: "row-reverse", justifyContent: "flex-end", flexWrap: "wrap", gap: "24px 40px", alignItems: "flex-start" }}>
        <div style={{ flex: "1 1 440px", minWidth: 0, display: "flex", flexDirection: "column", gap: 28 }}>
          {/* 1. The assessment. */}
          <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 680 }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
                <span id="report-score" style={{ fontSize: 68, lineHeight: 0.95, fontWeight: 800, letterSpacing: "-0.04em", fontVariantNumeric: "tabular-nums" }} aria-label={`Readiness ${state.readiness} out of 100`}>
                  {state.readiness}
                </span>
                <span style={{ fontSize: 16, color: "var(--ws-ink-45)" }}>/100</span>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 15, fontWeight: 700, color: TONE[tone] }}>
                  <span aria-hidden="true">{tone === "good" ? "✓" : tone === "amber" ? "!" : "✕"}</span>
                  {readinessTier(state.readiness)}
                </span>
              </div>
              <span style={{ fontSize: 14, color: "var(--ws-ink-60)" }}>
                Readiness on {PLATFORM_LABEL[shown.platform]}
                {isPrimary ? " (primary placement)" : `. The creative’s headline score, on ${PLATFORM_LABEL[primary.platform]}, is ${primaryState.readiness}.`}
              </span>
              {stale && <span style={{ fontSize: 13, color: "var(--ws-warn)" }}>{stale}</span>}
            </div>

            {/* Which placement the score is for: compact, and visibly subordinate to the score above. */}
            {states.length > 1 && (
              <div role="radiogroup" aria-label="Choose a placement" style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {states.map((p, i) => {
                  const on = p.platform === shown.platform;
                  return (
                    <button
                      key={p.platform}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => onSelectPlatform(p.platform)}
                      title={`${PLATFORM_LABEL[p.platform]}${i === 0 ? " (primary)" : ""}: ${p.readiness}, ${readinessTier(p.readiness).toLowerCase()}`}
                      style={{ all: "unset", boxSizing: "border-box", cursor: "pointer", display: "inline-flex", alignItems: "baseline", gap: 8, padding: "6px 12px", minHeight: 32, borderRadius: 999, fontSize: 13, border: `1px solid ${on ? "var(--ws-ink)" : "var(--ws-hairline-strong)"}`, color: on ? "var(--ws-ink)" : "var(--ws-ink-60)", fontWeight: on ? 700 : 500 }}
                    >
                      <span aria-hidden="true" style={{ width: 12 }}>{on ? "✓" : ""}</span>
                      <span>{PLATFORM_LABEL[p.platform]}</span>
                      <span style={{ fontVariantNumeric: "tabular-nums", fontWeight: 700 }}>{p.readiness}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <div style={{ display: "flex", flexDirection: "column", gap: 8, paddingTop: 4 }}>
              <h2 style={{ margin: 0, fontSize: 22, lineHeight: 1.25, letterSpacing: "-0.015em", fontWeight: 700 }}>{headline}</h2>
              <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55, color: "var(--ws-ink-60)" }}>{tally}</p>
            </div>

            {/* Technical uncertainty stays in plain sight, in one line; what the score is, and is not, is one click away. */}
            <div style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 13, color: "var(--ws-ink-60)", lineHeight: 1.5 }}>
              <span style={{ display: "flex", gap: 8 }}>
                <span aria-hidden="true" style={{ color: "var(--ws-ink-45)" }}>{state.technical.status === "verified" ? "✓" : "○"}</span>
                <span>{state.technical.basis.note ?? state.technical.basis.line}</span>
              </span>
              <details>
                <summary style={{ cursor: "pointer", color: "var(--ws-ink-45)", width: "fit-content", minHeight: 24, display: "flex", alignItems: "center" }}>About this score</summary>
                <p style={{ margin: "6px 0 0", color: "var(--ws-ink-60)" }}>
                  Readiness rates this creative against best practice for the placement: {state.weighting.effective.strategic}% strategic checks and {state.weighting.effective.technical}% technical
                  requirements. It is not a prediction of advertising results.
                </p>
              </details>
            </div>
          </div>

          {/* 2. What to improve next: up to three rows, in priority order. The full brief for every one is the Recommendations tab. */}
          <section aria-label="What to improve next" style={{ display: "flex", flexDirection: "column", gap: 8, maxWidth: 820 }}>
            <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>What to improve next</h3>
            {three.length === 0 ? (
              <p style={{ margin: 0, fontSize: 14, color: "var(--ws-ink-60)" }}>No changes recommended. This creative meets every check it was assessed against.</p>
            ) : (
              <ol style={{ margin: 0, padding: 0, listStyle: "none" }}>
                {three.map((r, i) => {
                  const at = r.primaryTimestamps.length > 0 ? r.primaryTimestamps : r.timestamps;
                  return (
                    <li key={r.id} style={{ display: "grid", gridTemplateColumns: "auto minmax(0, 1fr)", gap: "2px 14px", padding: "12px 0", borderTop: "1px solid var(--ws-hairline)" }}>
                      <span style={{ fontSize: 12, color: "var(--ws-ink-45)", paddingTop: 3, fontVariantNumeric: "tabular-nums" }}>{String(recs.indexOf(r) + 1).padStart(2, "0")}</span>
                      <span style={{ display: "flex", flexDirection: "column", gap: 3, minWidth: 0 }}>
                        <span style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.4 }}>{r.title}</span>
                        {r.issue && <span style={{ fontSize: 13, color: "var(--ws-ink-60)", lineHeight: 1.45, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{r.issue}</span>}
                        <span style={{ fontSize: 12, color: "var(--ws-ink-60)" }}>
                          {[i === 0 ? "Do this first" : null, `${r.priority[0].toUpperCase()}${r.priority.slice(1)} priority`, RECOMMENDATION_TYPE_LABEL[r.type], at.length > 0 ? timestampLabel(at) : null].filter(Boolean).join(" · ")}
                        </span>
                        <span style={{ display: "flex", gap: 16, flexWrap: "wrap", paddingTop: 2 }}>
                          <button type="button" onClick={() => (onOpenRecommendation ? onOpenRecommendation(r.id) : onOpenTab("recommendations"))} style={link}>
                            Open recommendation
                          </button>
                          {at.length > 0 && (
                            <button type="button" onClick={() => onViewEvidence(at[0])} style={link}>
                              View at {timestampLabel(at)}
                            </button>
                          )}
                        </span>
                      </span>
                    </li>
                  );
                })}
              </ol>
            )}
            {recs.length > 0 && (
              <div style={{ paddingTop: 6 }}>
                <Button variant="primary" onClick={() => onOpenTab("recommendations")}>
                  View all {recs.length} recommendation{recs.length === 1 ? "" : "s"}
                </Button>
              </div>
            )}
          </section>

          {/* 3. How it scores: the category scores as a slim strip, secondary to the score and the actions above. */}
          {cats.length > 0 && (
            <section aria-label={`Category scores, ${PLATFORM_LABEL[shown.platform]}`} style={{ display: "flex", flexDirection: "column", gap: 10, maxWidth: 820 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12, flexWrap: "wrap" }}>
                <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>How it scores</h3>
                <button type="button" onClick={() => onOpenTab("assessment")} style={link}>
                  See every check
                </button>
              </div>
              <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "14px 24px" }}>
                {cats.map((c) => (
                  <li key={c.category} title={`${c.strong} of ${c.total} checks strong`} aria-label={`${c.label}: ${c.score} out of 100, ${c.strong} of ${c.total} checks strong`} style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                    <span style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 13 }}>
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
          )}
        </div>
        <div style={{ flex: "0 1 28%", minWidth: 240, maxWidth: viewerWidth }}>{viewer}</div>
      </section>

      {/* 4. What is working and what is not, by name: the evidence behind each is in the score breakdown. */}
      {(state.strengths.length > 0 || state.improvements.length > 0) && (
        <section aria-label="Strengths and improvements" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "20px 48px", maxWidth: 1000 }}>
          {[
            { title: "Working well", rows: state.strengths, empty: "No verified strengths yet." },
            { title: "To improve", rows: state.improvements, empty: "Nothing flagged to improve." },
          ].map((col) => (
            <div key={col.title} style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 0 }}>
              <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>{col.title}</h3>
              {col.rows.length === 0 ? (
                <span style={{ fontSize: 14, color: "var(--ws-ink-60)" }}>{col.empty}</span>
              ) : (
                <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column" }}>
                  {col.rows.map((r) => (
                    <li key={r.name} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "8px 0", borderTop: "1px solid var(--ws-hairline)", fontSize: 14 }}>
                      <span style={{ fontWeight: 600 }}>{displayName(r.name)}</span>
                      <span style={{ color: r.status === "weak" ? "var(--ws-warn-text)" : "var(--ws-ink-60)", fontWeight: r.status === "weak" ? 700 : 500, whiteSpace: "nowrap" }}>{STRAT_WORD[r.status]}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </section>
      )}

      {/* Entry points into the full analysis. Nothing is repeated here; each leads to a tab that holds it all. */}
      <section aria-label="Explore the full analysis" style={{ display: "flex", flexDirection: "column", gap: 10, borderTop: "1px solid var(--ws-hairline)", paddingTop: 20 }}>
        <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Explore the full analysis</h3>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "12px 32px", maxWidth: 1000 }}>
          {([
            { tab: "recommendations", title: "Recommendations", body: "The full brief, task by task, with the reasoning behind each." },
            { tab: "strategy", title: "Strategy", body: "How Signal read the creative, its structure, placement fit and what to test." },
            { tab: "assessment", title: "Deep analysis", body: "Every check, its evidence, and how the score is weighted." },
            { tab: "timeline", title: "Findings and evidence", body: "Each finding with the frame it was seen in." },
          ] as { tab: TabId; title: string; body: string }[]).map((e) => (
            <div key={e.tab} style={{ display: "flex", flexDirection: "column", gap: 2 }}>
              <button type="button" onClick={() => onOpenTab(e.tab)} style={{ ...link, fontSize: 14 }}>
                {e.title}
              </button>
              <span style={{ fontSize: 13, color: "var(--ws-ink-60)", lineHeight: 1.45 }}>{e.body}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
