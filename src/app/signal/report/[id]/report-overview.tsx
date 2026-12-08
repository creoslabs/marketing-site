"use client";

import type { ReactNode } from "react";
import { Button } from "@/components/app/ui";
import { PLATFORM_LABEL, type Platform } from "../../data";
import { readinessTier, type Assessment } from "../../methodology";
import { categoryScores, displayName, readinessTone, RECOMMENDATION_TYPE_LABEL, STRAT_WORD, timestampLabel, type Recommendation } from "../../presentation";
import type { CreativeContext } from "@/lib/signal/applicability";
import type { StoredCorrection } from "@/lib/signal/context-correction";
import { placementState } from "@/lib/signal/placement-state";
import { strategicHeadline } from "@/lib/signal/headline";
import { CreativeContextCard } from "./report-context";
import type { TabId } from "./report-tab-content";

const TONE: Record<"good" | "amber" | "bad", string> = { good: "var(--ws-success)", amber: "var(--ws-amber)", bad: "var(--ws-error)" };
const link = { all: "unset", cursor: "pointer", display: "inline-flex", alignItems: "center", minHeight: 24, fontSize: 13, fontWeight: 600, textDecoration: "underline", textUnderlineOffset: 3 } as const;
const disclosure = { borderTop: "1px solid var(--ws-hairline)", padding: "12px 0" } as const;
const summaryStyle = { cursor: "pointer", fontSize: 15, fontWeight: 600, listStyle: "none", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, minHeight: 28 } as const;

// The first screen of a report, in four levels of weight.
//   1. The decision: the creative beside one score, what it means, and the next action. Nothing else competes with it.
//   2. What to do about it: the next two priority recommendations, and which placement the score is for.
//   3. What is working and what is not, by name.
//   4. Depth, closed until asked for: category scores and how the creative was read.
// Everything on the right is read from the selected placement's own saved assessment; the same assessment, recommendations and
// technical verification every other tab and the shared report read. Nothing here is computed again or written by a model.
export function ReportOverview({
  viewer,
  viewerWidth,
  assessments,
  selectedPlatform,
  onSelectPlatform,
  stale,
  recs,
  creativeContext,
  contextCorrection = null,
  assetId,
  canEdit = false,
  objective,
  onOpenTab,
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
  creativeContext: CreativeContext | null;
  contextCorrection?: StoredCorrection | null;
  assetId?: string;
  canEdit?: boolean;
  objective: string | null;
  onOpenTab: (t: TabId) => void;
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
  const topAt = top && top.primaryTimestamps.length > 0 ? top.primaryTimestamps : top?.timestamps ?? [];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 36 }}>
      {/* 1. The creative and the decision, as one composition. When the screen is too narrow for both, the result wraps above the creative. */}
      <section aria-label="Result" style={{ display: "flex", flexDirection: "row-reverse", justifyContent: "flex-end", flexWrap: "wrap", gap: "24px 48px", alignItems: "flex-start" }}>
        <div style={{ flex: "1 1 360px", minWidth: 0, display: "flex", flexDirection: "column", gap: 14, maxWidth: 600 }}>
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

          {top && (
            <div style={{ display: "flex", flexDirection: "column", gap: 10, paddingTop: 4 }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                <span style={{ fontSize: 13, color: "var(--ws-ink-60)" }}>
                  Do this first · {top.priority} priority · {RECOMMENDATION_TYPE_LABEL[top.type].toLowerCase()}
                </span>
                <span style={{ fontSize: 17, fontWeight: 700, lineHeight: 1.35 }}>{top.title}</span>
              </div>
              <div style={{ display: "flex", gap: 14, flexWrap: "wrap", alignItems: "center" }}>
                <Button variant="primary" onClick={() => onOpenTab("recommendations")}>
                  View action plan
                </Button>
                {topAt.length > 0 && (
                  <button type="button" onClick={() => onViewEvidence(topAt[0])} style={link}>
                    View at {timestampLabel(topAt)}
                  </button>
                )}
              </div>
            </div>
          )}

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
        <div style={{ flex: `0 1 ${viewerWidth}px`, width: viewerWidth, minWidth: 0, maxWidth: "100%" }}>{viewer}</div>
      </section>

      {/* 2. What else to do, after the first thing. The full brief, with every other recommendation, is the action plan. */}
      {next.length > 0 && (
        <section aria-label="Priority recommendations" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12, flexWrap: "wrap" }}>
            <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Next up</h3>
            <button type="button" onClick={() => onOpenTab("recommendations")} style={link}>
              View all {recs.length} recommendations
            </button>
          </div>
          <ol style={{ margin: 0, padding: 0, listStyle: "none" }}>
            {next.map((r) => {
              const at = r.primaryTimestamps.length > 0 ? r.primaryTimestamps : r.timestamps;
              return (
                <li key={r.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 16, flexWrap: "wrap", padding: "11px 0", borderTop: "1px solid var(--ws-hairline)" }}>
                  <span style={{ flex: "1 1 320px", minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
                    <span style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.4 }}>{r.title}</span>
                    <span style={{ fontSize: 13, color: "var(--ws-ink-60)" }}>
                      {[`${r.priority[0].toUpperCase()}${r.priority.slice(1)} priority`, RECOMMENDATION_TYPE_LABEL[r.type], at.length > 0 ? timestampLabel(at) : null].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <span style={{ display: "flex", gap: 14 }}>
                    {at.length > 0 && (
                      <button type="button" onClick={() => onViewEvidence(at[0])} style={link}>
                        View evidence
                      </button>
                    )}
                    <button type="button" onClick={() => onOpenTab("recommendations")} style={link}>
                      Open
                    </button>
                  </span>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {/* 3. What is working and what is not, by name: the evidence behind each is in the score breakdown. */}
      {(state.strengths.length > 0 || state.improvements.length > 0) && (
        <section aria-label="Strengths and improvements" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "20px 48px" }}>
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
          <div style={{ gridColumn: "1 / -1" }}>
            <button type="button" onClick={() => onOpenTab("assessment")} style={{ ...link, color: "var(--ws-ink-60)" }}>
              Every check, with its evidence, is in the score breakdown
            </button>
          </div>
        </section>
      )}

      {/* 4. Depth, closed until asked for. */}
      <section aria-label="More detail" style={{ display: "flex", flexDirection: "column" }}>
        {cats.length > 0 && (
          <details style={disclosure}>
            <summary style={summaryStyle}>
              <span>Category performance · {PLATFORM_LABEL[shown.platform]}</span>
              <span style={{ fontWeight: 400, color: "var(--ws-ink-45)", fontSize: 13 }}>{cats.length} categories</span>
            </summary>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "10px 40px", marginTop: 14 }}>
              {cats.map((c) => (
                <div key={c.category} style={{ display: "flex", flexDirection: "column", gap: 4 }} aria-label={`${c.label}: ${c.score} out of 100, ${c.strong} of ${c.total} checks strong`}>
                  <span style={{ display: "flex", justifyContent: "space-between", fontSize: 14 }}>
                    <span style={{ fontWeight: 600 }}>{c.label}</span>
                    <span style={{ fontVariantNumeric: "tabular-nums" }}>
                      {c.score} <span style={{ color: "var(--ws-ink-45)", fontSize: 12 }}>· {c.strong} of {c.total} strong</span>
                    </span>
                  </span>
                  <span style={{ height: 5, borderRadius: 3, background: "var(--ws-surface-header)", overflow: "hidden" }} aria-hidden="true">
                    <span style={{ display: "block", width: `${c.score}%`, height: "100%", borderRadius: 3, background: "var(--ws-ink-60)" }} />
                  </span>
                </div>
              ))}
            </div>
          </details>
        )}
        <details style={disclosure}>
          <summary style={summaryStyle}>
            <span>How Signal read this creative</span>
            <span style={{ fontWeight: 400, color: "var(--ws-ink-45)", fontSize: 13 }}>{creativeContext ? "Creative-wide" : "Not recorded"}</span>
          </summary>
          <div style={{ marginTop: 14 }}>
            <CreativeContextCard context={creativeContext} objective={objective} strategic={shown.strategic} assetId={assetId} canEdit={canEdit} correction={contextCorrection} />
          </div>
        </details>
      </section>
    </div>
  );
}
