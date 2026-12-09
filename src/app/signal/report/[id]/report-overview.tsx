"use client";

import { useState, type ReactNode } from "react";
import { PLATFORM_LABEL, type Platform } from "../../data";
import { readinessTier, type Assessment } from "../../methodology";
import { readinessTone, timestampLabel, type Recommendation } from "../../presentation";
import { Segmented } from "@/components/app/controls";
import { appStyles as s, cx } from "@/components/app/ui";
import type { VersionStep } from "../../live-data";
import { revisionLine } from "./revision-line";
import { Icon } from "@/components/app/icons";
import { placementState } from "@/lib/signal/placement-state";
import { headlineParts, strategicHeadline } from "@/lib/signal/headline";
import type { TabId } from "./report-tab-content";
import { TYPE } from "./report-type";

const TONE: Record<"good" | "amber" | "bad", string> = { good: "var(--ws-success)", amber: "var(--ws-amber)", bad: "var(--ws-error)" };

// Three things, in the order a person looks at them:
//   1. the creative
//   2. the readiness score, which placement it is for, and what is strongest and weakest about it
//   3. up to three things to do, each opening its exact recommendation, and one link to all of them
// Everything else (the category scores, the other placements' scores, how the score is weighted, the technical requirements) is in Analysis,
// with the full evidence. Everything shown is read from the selected placement's saved assessment: the same assessment, recommendations and
// technical verification every other view and the shared report read. Nothing is computed again or written by a model.
export function ReportOverview({
  viewer,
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
  const tier = readinessTier(state.readiness);
  // The strongest result and the main gap, and the one-line headline they make, which stands in when there is too little to separate them.
  const parts = headlineParts(state);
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
        {/* The score, the placement it is for, and what is strongest and weakest. The number is the largest thing on the screen. */}
        <div className={s.ovScore}>
          <div className={s.ovScoreHead}>
            <h2 className={s.ovEyebrow}>Readiness score</h2>
            {assessments.length > 1 ? (
              <>
                {/* A segmented control where there is room for the names; a dropdown where there is not. Both change the same state. */}
                {assessments.length <= 3 && (
                  <span className={s.ovPickWide}>
                    <Segmented label="Placement the score is for" value={shown.platform} onChange={onSelectPlatform} options={assessments.map((a) => ({ value: a.platform, label: PLATFORM_LABEL[a.platform] }))} />
                  </span>
                )}
                <select
                  aria-label={assessments.length <= 3 ? "Placement the score is for (compact)" : "Placement the score is for"}
                  className={assessments.length <= 3 ? s.ovPickNarrow : s.ovPick}
                  value={shown.platform}
                  onChange={(e) => onSelectPlatform(e.target.value as Platform)}
                >
                  {assessments.map((a, i) => (
                    <option key={a.platform} value={a.platform}>
                      {PLATFORM_LABEL[a.platform]}
                      {i === 0 ? " (primary)" : ""}
                    </option>
                  ))}
                </select>
              </>
            ) : (
              <span style={{ ...TYPE.meta, color: "var(--ws-ink)", fontWeight: 600 }}>{PLATFORM_LABEL[shown.platform]}</span>
            )}
          </div>

          <div>
            <div className={s.ovNumber} aria-label={`Readiness ${state.readiness} out of 100, ${tier}`}>
              <span id="report-score" className={s.ovNumberValue}>
                {state.readiness}
              </span>
              <span className={s.ovNumberMax}>/100</span>
            </div>
            <div className={s.ovMeter} aria-hidden="true">
              <span className={s.ovMeterFill} style={{ width: `${Math.max(2, Math.min(100, state.readiness))}%`, background: TONE[tone] }} />
            </div>
          </div>

          <div className={s.ovAssess}>
            {parts ? (
              <>
                {parts.strength && (
                  <div className={s.ovPoint}>
                    <span className={s.ovPointLabel}>Strongest</span>
                    <p className={s.ovPointText}>{parts.strength}</p>
                  </div>
                )}
                {parts.gap ? (
                  <div className={cx(s.ovPoint, s.ovPointGap)}>
                    <span className={s.ovPointLabel}>Main weakness</span>
                    <p className={s.ovPointText}>{parts.gap}</p>
                  </div>
                ) : (
                  <p className={s.ovNote}>Nothing flagged to change.</p>
                )}
              </>
            ) : (
              <p className={s.ovPointText}>{headline}</p>
            )}
          </div>

          {!isPrimary && (
            <p className={s.ovNote}>
              The headline score, on {PLATFORM_LABEL[primary.platform]}, is {primaryState.readiness}.
            </p>
          )}
          {stale && <p className={s.ovNote} style={{ color: "var(--ws-warn)" }}>{stale}</p>}
          {caveat && (
            <p className={s.ovNote}>
              {caveat}{" "}
              <button type="button" onClick={() => onOpenTab("assessment")} className={s.ovLink} style={{ fontSize: 13, minHeight: 24 }}>
                See the checks
              </button>
            </p>
          )}
          {revisionText && (
            <p className={s.ovNote}>
              {revisionText}.{" "}
              <button type="button" onClick={revisions?.onOpen} className={s.ovLink} style={{ fontSize: 13, minHeight: 24 }}>
                See every version
              </button>
            </p>
          )}
        </div>

        {/* The creative, on its own stage. */}
        <div className={s.ovViewer}>{viewer}</div>

        {/* What to do first: up to three, in priority order. Each row opens inline to the full instructions. */}
        <section className={s.ovWork} aria-label="Top improvements">
          <div className={s.ovWorkHead}>
            <h3 style={TYPE.section}>Top improvements</h3>
            {recs.length > 0 && (
              <button type="button" onClick={() => onOpenTab("recommendations")} className={s.ovLink}>
                View all {recs.length} recommendation{recs.length === 1 ? "" : "s"}
                <Icon name="chevronRight" size={12} />
              </button>
            )}
          </div>
          {three.length === 0 ? (
            <p style={{ ...TYPE.body, color: "var(--ws-ink-60)" }}>{recs.length === 0 ? "No changes recommended. This creative meets every check it was assessed against." : "Every recommendation has been resolved or dismissed. Upload a revision to check the result."}</p>
          ) : (
            <ol className={s.ovList}>
              {three.map((r, i) => {
                const isOpen = open.has(r.id);
                // The recommended change itself: the numbered actions when there are several, otherwise the single instruction.
                const change = r.actions.length > 1 ? null : r.edit || r.actions[0]?.text || null;
                const at = timestampLabel(r.timestamps);
                return (
                  <li key={r.id} className={cx(s.ovItem, isOpen && s.ovItemOpen)}>
                    <button type="button" aria-expanded={isOpen} aria-controls={`ov-rec-${r.id}`} onClick={() => toggle(r.id)} className={s.ovItemBtn}>
                      <span className={cx(s.ovRank, i === 0 && s.ovRankFirst)} aria-hidden="true">{i + 1}</span>
                      <span className={s.ovItemTitle}>{r.title}</span>
                      <span className={s.ovItemAt}>{at}</span>
                      <Icon name="chevronRight" size={14} className={cx(s.ovChev, isOpen && s.ovChevOpen)} />
                    </button>
                    {isOpen && (
                      <div id={`ov-rec-${r.id}`} className={s.ovItemBody}>
                        <div style={{ ...TYPE.body, display: "flex", flexDirection: "column", gap: 6, maxWidth: 680 }}>
                          <span className={s.ovItemLabel}>What to change</span>
                          {r.actions.length > 1 ? (
                            <ol style={{ margin: 0, paddingLeft: 20, display: "flex", flexDirection: "column", gap: 6 }}>
                              {r.actions.map((a) => (
                                <li key={a.id}>{a.text}</li>
                              ))}
                            </ol>
                          ) : (
                            <span>{change ?? r.issue}</span>
                          )}
                        </div>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 20px" }}>
                          {onViewEvidence && r.timestamps.length > 0 && (
                            <button type="button" onClick={() => onViewEvidence(r.timestamps[0])} className={s.ovLink}>
                              {r.timestamps.length <= 2 ? `View evidence at ${timestampLabel(r.timestamps)}` : "View evidence"}
                            </button>
                          )}
                          <button type="button" onClick={() => onOpenRecommendation(r.id)} className={s.ovLink}>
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
        </section>
      </div>
    </section>
  );
}
