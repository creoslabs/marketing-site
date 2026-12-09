"use client";

import type { ReactNode } from "react";
import { PLATFORM_LABEL, type Platform } from "../../data";
import { readinessTier, type Assessment } from "../../methodology";
import { readinessTone, RECOMMENDATION_TYPE_LABEL, type Recommendation } from "../../presentation";
import { placementState } from "@/lib/signal/placement-state";
import { strategicHeadline } from "@/lib/signal/headline";
import type { TabId } from "./report-tab-content";

const TONE: Record<"good" | "amber" | "bad", string> = { good: "var(--ws-success)", amber: "var(--ws-amber)", bad: "var(--ws-error)" };
const link = { all: "unset", cursor: "pointer", display: "inline-flex", alignItems: "center", minHeight: 28, fontSize: 15, fontWeight: 600, textDecoration: "underline", textUnderlineOffset: 3 } as const;

// The answer first, the action second, the reasoning on request.
//   - a restrained preview of the creative
//   - the readiness score, which placement it is for, and one plain assessment
//   - up to three things to do, each opening its exact recommendation, and one link to all of them
// Everything that used to sit here (the category scores, strengths and weaknesses by name, the other placements' scores, how the score is weighted and
// the technical requirements) is in Analysis, with the full evidence. Everything shown is read from the selected placement's saved assessment: the same
// assessment, recommendations and technical verification every other view and the shared report read. Nothing is computed again or written by a model.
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
}: {
  viewer: ReactNode;
  // The width the creative is shown at (its shape decides it), which the preview never exceeds.
  viewerWidth: number;
  assessments: Assessment[];
  selectedPlatform: Platform;
  onSelectPlatform: (p: Platform) => void;
  // Set when the chosen placement hasn't been scored with the current criteria: the primary placement is shown instead.
  stale: string | null;
  recs: Recommendation[];
  onOpenTab: (t: TabId) => void;
  // Opens the Recommendations view at that exact recommendation.
  onOpenRecommendation: (id: string) => void;
}) {
  const primary = assessments[0];
  const shown = (!stale && assessments.find((a) => a.platform === selectedPlatform)) || primary;
  const state = placementState(shown);
  const primaryState = placementState(primary);
  const isPrimary = shown.platform === primary.platform;
  const tone = readinessTone(state.readiness);
  // The assessment is the strategic headline on its own; the tally and the next action are not repeated beneath it.
  const { headline } = strategicHeadline(state, null);
  const top = recs.find((r) => r.kind === "top") ?? recs[0] ?? null;
  const three = top ? [top, ...recs.filter((r) => r !== top).slice(0, 2)] : [];
  // A short qualification, only when the technical checks could not all be verified.
  const caveat = state.technical.status !== "verified" ? (state.technical.basis.note ?? null) : null;

  return (
    <section aria-label="Result" style={{ display: "flex", flexDirection: "row-reverse", justifyContent: "flex-end", flexWrap: "wrap", gap: "28px 48px", alignItems: "flex-start" }}>
      <div style={{ flex: "1 1 460px", minWidth: 0, display: "flex", flexDirection: "column", gap: 32 }}>
        {/* The score, and the one sentence that says what it means. */}
        <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 680 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 12, flexWrap: "wrap" }}>
            <span id="report-score" style={{ fontSize: 88, lineHeight: 0.92, fontWeight: 800, letterSpacing: "-0.045em", fontVariantNumeric: "tabular-nums" }} aria-label={`Readiness ${state.readiness} out of 100`}>
              {state.readiness}
            </span>
            <span style={{ fontSize: 18, color: "var(--ws-ink-45)" }}>/100</span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 17, fontWeight: 700, color: TONE[tone] }}>
              <span aria-hidden="true">{tone === "good" ? "✓" : tone === "amber" ? "!" : "✕"}</span>
              {readinessTier(state.readiness)}
            </span>
          </div>

          {/* One compact selector for which placement the score is for; the others' scores are in Analysis. */}
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 15, color: "var(--ws-ink-60)" }}>
            <span>Readiness on</span>
            {assessments.length > 1 ? (
              <select
                aria-label="Placement the score is for"
                value={shown.platform}
                onChange={(e) => onSelectPlatform(e.target.value as Platform)}
                style={{ font: "inherit", fontSize: 15, fontWeight: 600, color: "var(--ws-ink)", background: "var(--ws-surface)", border: "1px solid var(--ws-hairline-strong)", borderRadius: 8, padding: "4px 10px", minHeight: 36 }}
              >
                {assessments.map((a, i) => (
                  <option key={a.platform} value={a.platform}>
                    {PLATFORM_LABEL[a.platform]}
                    {i === 0 ? " (primary)" : ""}
                  </option>
                ))}
              </select>
            ) : (
              <b style={{ color: "var(--ws-ink)" }}>{PLATFORM_LABEL[shown.platform]}</b>
            )}
            {!isPrimary && (
              <span style={{ fontSize: 14 }}>
                The headline score, on {PLATFORM_LABEL[primary.platform]}, is {primaryState.readiness}.
              </span>
            )}
          </div>
          {stale && <span style={{ fontSize: 14, color: "var(--ws-warn)" }}>{stale}</span>}

          <h2 style={{ margin: "6px 0 0", fontSize: 26, lineHeight: 1.25, letterSpacing: "-0.02em", fontWeight: 700 }}>{headline}</h2>
          {caveat && (
            <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5, color: "var(--ws-ink-60)" }}>
              {caveat}{" "}
              <button type="button" onClick={() => onOpenTab("assessment")} style={{ ...link, fontSize: 14, minHeight: 24 }}>
                See the checks
              </button>
            </p>
          )}
        </div>

        {/* What to do first: up to three, in priority order. Each row opens that exact recommendation. */}
        <section aria-label="What to improve next" style={{ display: "flex", flexDirection: "column", gap: 6, maxWidth: 760 }}>
          <h3 style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>What to improve next</h3>
          {three.length === 0 ? (
            <p style={{ margin: 0, fontSize: 15, color: "var(--ws-ink-60)" }}>No changes recommended. This creative meets every check it was assessed against.</p>
          ) : (
            <ol style={{ margin: 0, padding: 0, listStyle: "none" }}>
              {three.map((r) => (
                <li key={r.id} style={{ borderTop: "1px solid var(--ws-hairline)" }}>
                  <button type="button" onClick={() => onOpenRecommendation(r.id)} style={{ all: "unset", boxSizing: "border-box", cursor: "pointer", width: "100%", display: "grid", gridTemplateColumns: "auto minmax(0, 1fr) auto", gap: "2px 14px", alignItems: "baseline", padding: "14px 4px" }}>
                    <span style={{ fontSize: 13, color: "var(--ws-ink-45)", fontVariantNumeric: "tabular-nums" }}>{String(recs.indexOf(r) + 1).padStart(2, "0")}</span>
                    <span style={{ display: "flex", flexDirection: "column", gap: 3, minWidth: 0 }}>
                      <span style={{ fontSize: 17, fontWeight: 600, lineHeight: 1.4 }}>{r.title}</span>
                      {r.issue && <span style={{ fontSize: 14, color: "var(--ws-ink-60)", lineHeight: 1.45, display: "-webkit-box", WebkitLineClamp: 1, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{r.issue}</span>}
                    </span>
                    <span style={{ fontSize: 13, color: "var(--ws-ink-60)", whiteSpace: "nowrap" }}>
                      {r.priority[0].toUpperCase()}
                      {r.priority.slice(1)} · {RECOMMENDATION_TYPE_LABEL[r.type]}
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          )}
          {recs.length > 0 && (
            <div style={{ borderTop: "1px solid var(--ws-hairline)", paddingTop: 12 }}>
              <button type="button" onClick={() => onOpenTab("recommendations")} style={link}>
                View all {recs.length} recommendation{recs.length === 1 ? "" : "s"}
              </button>
            </div>
          )}
        </section>
      </div>
      <div style={{ flex: "0 1 28%", minWidth: 240, maxWidth: viewerWidth }}>{viewer}</div>
    </section>
  );
}
