"use client";

import { useState, type ReactNode } from "react";
import { PLATFORM_LABEL, type Platform } from "../../data";
import { readinessTier, type Assessment } from "../../methodology";
import { readinessTone, timestampLabel, type Recommendation } from "../../presentation";
import { Segmented } from "@/components/app/controls";
import { appStyles as s } from "@/components/app/ui";
import type { VersionStep } from "../../live-data";
import { revisionLine } from "./revision-line";
import { Icon } from "@/components/app/icons";
import { placementState } from "@/lib/signal/placement-state";
import { strategicHeadline } from "@/lib/signal/headline";
import type { TabId } from "./report-tab-content";
import { TYPE } from "./report-type";

const TONE: Record<"good" | "amber" | "bad", string> = { good: "var(--ws-success)", amber: "var(--ws-amber)", bad: "var(--ws-error)" };
// Priority is a word whose weight and colour step down with it, so High reads as more urgent than Low without colour doing the work.
const PRIORITY_STYLE: Record<string, { color: string; fontWeight: number }> = {
  high: { color: "var(--ws-amber)", fontWeight: 700 },
  medium: { color: "var(--ws-ink-60)", fontWeight: 600 },
  low: { color: "var(--ws-ink-45)", fontWeight: 500 },
};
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
  recStatus,
  onOpenTab,
  onOpenRecommendation,
  onViewEvidence,
  revisions,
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
  // Where each recommendation stands. Resolved and dismissed ones are not outstanding priorities.
  recStatus: Record<string, string>;
  onOpenTab: (t: TabId) => void;
  // Opens the Recommendations view at that exact recommendation.
  onOpenRecommendation: (id: string) => void;
  // Goes to the evidence for a timestamp (the frame in a video, the checks for a static ad). Omitted where there is none to go to.
  onViewEvidence?: (at: number) => void;
  // The creative's versions and how to open the revision history. The line is only drawn when there is more than one version.
  revisions?: { steps: VersionStep[]; onOpen: () => void };
}) {
  const primary = assessments[0];
  const shown = (!stale && assessments.find((a) => a.platform === selectedPlatform)) || primary;
  const state = placementState(shown);
  const primaryState = placementState(primary);
  const isPrimary = shown.platform === primary.platform;
  const tone = readinessTone(state.readiness);
  // The assessment is the strategic headline on its own; the tally and the next action are not repeated beneath it.
  const { headline } = strategicHeadline(state, null);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const outstanding = recs.filter((r) => recStatus[r.id] !== "resolved" && recStatus[r.id] !== "dismissed");
  const top = outstanding.find((r) => r.kind === "top") ?? outstanding[0] ?? null;
  const three = top ? [top, ...outstanding.filter((r) => r !== top).slice(0, 2)] : [];
  const toggle = (id: string) => setOpen((prev) => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const revisionText = revisionLine(revisions?.steps ?? []);
  // A short qualification, only when the technical checks could not all be verified.
  const caveat = state.technical.status !== "verified" ? (state.technical.basis.note ?? null) : null;

  return (
    <section aria-label="Result" className={s.ovContain}>
      <div className={s.ovGrid}>
        {/* The score, and the one sentence that says what it means. */}
        <div className={s.ovResult} style={{ display: "flex", flexDirection: "column", gap: 8, maxWidth: 680 }}>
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
            {assessments.length > 3 ? (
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
            ) : assessments.length > 1 ? (
              <Segmented label="Placement the score is for" value={shown.platform} onChange={onSelectPlatform} options={assessments.map((a) => ({ value: a.platform, label: PLATFORM_LABEL[a.platform] }))} />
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

          <h2 style={{ ...TYPE.view, marginTop: 8 }}>{headline}</h2>
          {caveat && (
            <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5, color: "var(--ws-ink-60)" }}>
              {caveat}{" "}
              <button type="button" onClick={() => onOpenTab("assessment")} style={{ ...link, fontSize: 14, minHeight: 24 }}>
                See the checks
              </button>
            </p>
          )}
          {revisionText && (
            <p style={{ margin: "4px 0 0", fontSize: 14, lineHeight: 1.5, color: "var(--ws-ink-60)" }}>
              {revisionText}.{" "}
              <button type="button" onClick={revisions?.onOpen} style={{ ...link, fontSize: 14, minHeight: 24 }}>
                See every version
              </button>
            </p>
          )}
        </div>

        {/* The creative: the largest thing on the page, on the left where there is room, and always after the score and before the worklist. */}
        <div className={s.ovViewer} style={{ "--ov-max": `${viewerWidth + 80}px` } as React.CSSProperties}>
          {viewer}
        </div>

        {/* What to do first: up to three, in priority order. Each row opens that exact recommendation. */}
        <section className={s.ovWork} aria-label="What to improve next" style={{ display: "flex", flexDirection: "column", gap: 6, maxWidth: 760 }}>
          <h3 style={TYPE.section}>What to improve next</h3>
          {three.length === 0 ? (
            <p style={{ margin: 0, fontSize: 15, color: "var(--ws-ink-60)" }}>{recs.length === 0 ? "No changes recommended. This creative meets every check it was assessed against." : "Every recommendation has been resolved or dismissed. Upload a revision to check the result."}</p>
          ) : (
            <ol style={{ margin: 0, padding: 0, listStyle: "none" }}>
              {three.map((r) => {
                const isOpen = open.has(r.id);
                // The recommended change itself: the numbered actions when there are several, otherwise the single instruction.
                const change = r.actions.length > 1 ? null : r.edit || r.actions[0]?.text || null;
                return (
                  <li key={r.id} style={{ borderTop: "1px solid var(--ws-hairline)" }}>
                    <button type="button" aria-expanded={isOpen} aria-controls={`ov-rec-${r.id}`} onClick={() => toggle(r.id)} style={{ all: "unset", boxSizing: "border-box", cursor: "pointer", width: "100%", display: "grid", gridTemplateColumns: "28px minmax(0, 1fr) 72px 16px", gap: "0 12px", alignItems: "start", padding: "16px 8px" }}>
                      <span style={{ ...TYPE.meta, fontVariantNumeric: "tabular-nums", paddingTop: 2 }}>{String(recs.indexOf(r) + 1).padStart(2, "0")}</span>
                      <span style={{ ...TYPE.sub, fontSize: 16, lineHeight: "24px", fontWeight: 600 }}>{r.title}</span>
                      <span style={{ ...TYPE.meta, ...PRIORITY_STYLE[r.priority], paddingTop: 2 }}>
                        {r.priority[0].toUpperCase()}
                        {r.priority.slice(1)}
                      </span>
                      <Icon name="chevronRight" size={14} style={{ color: "var(--ws-ink-45)", marginTop: 5, transform: isOpen ? "rotate(90deg)" : "none", transition: "transform 0.2s cubic-bezier(0.22, 1, 0.36, 1)" }} />
                    </button>
                    {isOpen && (
                      <div id={`ov-rec-${r.id}`} style={{ padding: "0 8px 16px 48px", display: "flex", flexDirection: "column", gap: 10, maxWidth: 640 }}>
                        <div style={TYPE.body}>
                          <b>What to change.</b>
                          {r.actions.length > 1 ? (
                            <ol style={{ margin: "6px 0 0", paddingLeft: 20, display: "flex", flexDirection: "column", gap: 4 }}>
                              {r.actions.map((a) => (
                                <li key={a.id}>{a.text}</li>
                              ))}
                            </ol>
                          ) : (
                            <> {change ?? r.issue}</>
                          )}
                        </div>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 20px" }}>
                          {onViewEvidence && r.timestamps.length > 0 && (
                            <button type="button" onClick={() => onViewEvidence(r.timestamps[0])} style={{ ...link, fontSize: 14, minHeight: 28 }}>
                              {r.timestamps.length <= 2 ? `View evidence at ${timestampLabel(r.timestamps)}` : "View evidence"}
                            </button>
                          )}
                          <button type="button" onClick={() => onOpenRecommendation(r.id)} style={{ ...link, fontSize: 14, minHeight: 28 }}>
                            Open the full recommendation
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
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
    </section>
  );
}
