"use client";

import type { ReactNode } from "react";
import { Button, Card, Chip } from "@/components/app/ui";
import { PLATFORM_LABEL, type Platform } from "../../data";
import { readinessTier, type Assessment } from "../../methodology";
import { categoryScores, displayName, readinessTone, RECOMMENDATION_TYPE_LABEL, STRAT_WORD, timestampLabel, type Recommendation } from "../../presentation";
import type { CreativeContext } from "@/lib/signal/applicability";
import type { StoredCorrection } from "@/lib/signal/context-correction";
import { placementState, TECH_STATUS_LABEL } from "@/lib/signal/placement-state";
import { strategicHeadline } from "@/lib/signal/headline";
import { useCountUp } from "./score-reveal";
import { CreativeContextCard } from "./report-context";
import type { TabId } from "./report-tab-content";

const TONE: Record<"good" | "amber" | "bad", string> = { good: "var(--ws-success)", amber: "var(--ws-amber)", bad: "var(--ws-error)" };
const firstSentence = (t: string, max = 120) => {
  const m = t.trim().match(/^(.+?[.!?])(\s|$)/);
  return (m ? m[1] : t.trim()).slice(0, max);
};

// The first screen of a report. The creative and its result sit side by side so the answer is visible without scrolling: the
// creative on the left, then on the right the placement the number belongs to, the score, what it means, and the one thing to do
// next. Everything on the right is read from the selected placement's own saved assessment; anything about the creative as a
// whole says so.
export function ReportOverview({
  viewer,
  viewerWidth,
  assessments,
  selectedPlatform,
  onSelectPlatform,
  stale,
  recs,
  frames,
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
  const score = useCountUp(state.readiness);
  const tone = readinessTone(state.readiness);
  const top = recs.find((r) => r.kind === "top") ?? recs[0] ?? null;
  const { headline, summary } = strategicHeadline(state, top?.title ?? null);
  const topFrame = top && top.timestamps.length > 0 && frames && frames.length > 0 ? frames.reduce((c, f) => (Math.abs(f.t - top.timestamps[0]) < Math.abs(c.t - top.timestamps[0]) ? f : c)) : null;
  const cats = categoryScores(shown);
  const states = assessments.map(placementState);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
      {/* 1. Creative and result, side by side. */}
      {/* The result comes first in the page and sits to the right of the creative when there is room. When the screen is too narrow for both, row-reverse wrapping puts the result first, above the creative, so the score is never pushed below it. */}
      <section aria-label="Result" style={{ display: "flex", flexDirection: "row-reverse", justifyContent: "flex-end", flexWrap: "wrap", gap: "24px 40px", alignItems: "flex-start" }}>
        <div style={{ flex: "1 1 360px", minWidth: 0, display: "flex", flexDirection: "column", gap: 14, paddingTop: 4 }}>
          <span style={{ fontSize: 13, fontWeight: 600, color: "var(--ws-ink-60)", textTransform: "uppercase", letterSpacing: "0.06em" }}>
            {PLATFORM_LABEL[shown.platform]} · {isPrimary ? "primary placement" : "selected placement"}
          </span>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
            <span style={{ fontSize: 76, lineHeight: 0.9, fontWeight: 800, letterSpacing: "-0.04em", fontVariantNumeric: "tabular-nums" }} aria-label={`Readiness ${state.readiness} out of 100`}>
              {score}
            </span>
            <span style={{ fontSize: 18, color: "var(--ws-ink-45)" }}>/100</span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 15, fontWeight: 700, color: TONE[tone] }}>
              <span aria-hidden="true">{tone === "good" ? "✓" : tone === "amber" ? "!" : "✕"}</span>
              {readinessTier(state.readiness)}
            </span>
          </div>
          {!isPrimary && (
            <span style={{ fontSize: 13, color: "var(--ws-ink-60)" }}>
              Primary placement ({PLATFORM_LABEL[primary.platform]}): {primaryState.readiness}. This is the headline score for the creative.
            </span>
          )}
          {stale && <span style={{ fontSize: 13, color: "var(--ws-warn)" }}>{stale}</span>}
          <h2 style={{ margin: "4px 0 0", fontSize: 26, lineHeight: 1.2, letterSpacing: "-0.02em", fontWeight: 700, maxWidth: 560 }}>{headline}</h2>
          <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55, color: "var(--ws-ink-60)", maxWidth: 560 }}>{summary}</p>
          {/* How much of the score is checked, beside the score it qualifies. */}
          <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: "var(--ws-ink-60)", maxWidth: 560, display: "flex", gap: 8 }}>
            <span aria-hidden="true" style={{ color: "var(--ws-ink-45)" }}>{state.technical.status === "verified" ? "✓" : "○"}</span>
            <span>{state.technical.basis.note ?? state.technical.basis.line}</span>
          </p>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 4 }}>
            <Button variant="primary" onClick={() => onOpenTab("recommendations")}>
              View action plan
            </Button>
            <Button variant="ghost" onClick={() => onOpenTab("assessment")}>
              See the score breakdown
            </Button>
          </div>
          <span style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>Readiness rates this creative against best practice for the placement. It is not a prediction of advertising results.</span>
        </div>
        <div style={{ flex: `0 1 ${viewerWidth}px`, width: viewerWidth, minWidth: 0, maxWidth: "100%" }}>{viewer}</div>
      </section>

      {/* 2. Placements. */}
      {states.length > 1 && (
        <section aria-label="Placements" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Placements</h3>
          <div role="radiogroup" aria-label="Choose a placement" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 10 }}>
            {states.map((p, i) => {
              const on = p.platform === shown.platform;
              return (
                <button
                  key={p.platform}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => onSelectPlatform(p.platform)}
                  style={{ all: "unset", boxSizing: "border-box", cursor: "pointer", display: "flex", flexDirection: "column", gap: 4, padding: "12px 14px", borderRadius: "var(--ws-radius)", border: `1px solid ${on ? "var(--ws-accent)" : "var(--ws-hairline)"}`, background: on ? "var(--ws-accent-tint)" : "transparent" }}
                >
                  <span style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
                    <span style={{ fontSize: 14, fontWeight: 700 }}>{PLATFORM_LABEL[p.platform]}</span>
                    <span style={{ fontSize: 22, fontWeight: 800, fontVariantNumeric: "tabular-nums" }}>{p.readiness}</span>
                  </span>
                  <span style={{ fontSize: 12, color: "var(--ws-ink-60)" }}>
                    {i === 0 ? "Primary · " : ""}
                    {readinessTier(p.readiness)}
                  </span>
                  <span style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>Technical: {TECH_STATUS_LABEL[p.technical.status].toLowerCase()}</span>
                </button>
              );
            })}
          </div>
          <span style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>
            Placements are scored on the same strategic criteria; their technical requirements differ, and how many could be verified differs too, so compare scores with the technical status beside them.
          </span>
        </section>
      )}

      {/* 3. The one thing to do first. */}
      {top && (
        <section aria-label="Priority action">
          <Card paper ring style={{ padding: 18, gap: 14, flexDirection: "row", flexWrap: "wrap", alignItems: "stretch" }}>
            {topFrame && (
              // eslint-disable-next-line @next/next/no-img-element -- a signed Supabase Storage URL, not a static asset next/image can optimize
              <img src={topFrame.url} alt={`Frame at ${timestampLabel([topFrame.t])}`} loading="lazy" style={{ width: 84, height: 112, objectFit: "cover", borderRadius: 8, flex: "none", alignSelf: "flex-start" }} />
            )}
            <div style={{ flex: "1 1 320px", minWidth: 0, display: "flex", flexDirection: "column", gap: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: "#55534d" }}>
                Do this first · {top.priority} priority · {RECOMMENDATION_TYPE_LABEL[top.type].toLowerCase()}
              </span>
              <span style={{ fontSize: 20, fontWeight: 700, lineHeight: 1.3 }}>{top.title}</span>
              {(top.issue || top.summary) && <span style={{ fontSize: 14, lineHeight: 1.5, color: "#46443f" }}>{firstSentence(top.issue || top.summary, 180)}</span>}
              <span style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center", fontSize: 13, color: "#46443f", marginTop: 2 }}>
                {top.timestamps.length > 0 && (
                  <button type="button" onClick={() => onViewEvidence(top.timestamps[0])} style={{ all: "unset", cursor: "pointer", fontWeight: 700, textDecoration: "underline", textUnderlineOffset: 3 }}>
                    View at {timestampLabel(top.timestamps)}
                  </button>
                )}
                {top.type === "scored" && top.criteria.length > 0 && <span>Addresses {top.criteria.length} check{top.criteria.length === 1 ? "" : "s"}</span>}
              </span>
            </div>
            <div style={{ display: "flex", alignItems: "flex-end" }}>
              <Button variant="primary" size="sm" onClick={() => onOpenTab("recommendations")}>
                Open action plan
              </Button>
            </div>
          </Card>
        </section>
      )}

      {/* 4. What is working and what is not, for the selected placement. */}
      {(state.strengths.length > 0 || state.improvements.length > 0) && (
        <section aria-label="Strengths and improvements" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 24 }}>
          {[
            { title: "Strengths", rows: state.strengths, empty: "No verified strengths yet." },
            { title: "To improve", rows: state.improvements, empty: "Nothing flagged to improve." },
          ].map((col) => (
            <div key={col.title} style={{ display: "flex", flexDirection: "column", gap: 10, minWidth: 0 }}>
              <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>{col.title}</h3>
              {col.rows.length === 0 ? (
                <span style={{ fontSize: 14, color: "var(--ws-ink-60)" }}>{col.empty}</span>
              ) : (
                col.rows.map((r) => (
                  <div key={r.name} style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                    <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <span style={{ fontSize: 15, fontWeight: 600 }}>{displayName(r.name)}</span>
                      <Chip variant={r.status === "weak" ? "fail" : "soft"}>{STRAT_WORD[r.status]}</Chip>
                    </span>
                    <span style={{ fontSize: 13, lineHeight: 1.45, color: "var(--ws-ink-60)" }}>{firstSentence(r.evidence)}</span>
                  </div>
                ))
              )}
              <button type="button" onClick={() => onOpenTab("assessment")} style={{ all: "unset", cursor: "pointer", fontSize: 13, fontWeight: 600, textDecoration: "underline", textUnderlineOffset: 3, color: "var(--ws-ink-60)" }}>
                All results in the score breakdown
              </button>
            </div>
          ))}
        </section>
      )}

      {/* 5. Categories. A category with nothing scored is not shown as a zero. */}
      {cats.length > 0 && (
        <section aria-label="Category performance" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Category performance · {PLATFORM_LABEL[shown.platform]}</h3>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "10px 32px" }}>
            {cats.map((c) => (
              <button key={c.category} type="button" onClick={() => onOpenTab("assessment")} style={{ all: "unset", cursor: "pointer", display: "flex", flexDirection: "column", gap: 4 }} aria-label={`${c.label}: ${c.score} out of 100. Open the score breakdown`}>
                <span style={{ display: "flex", justifyContent: "space-between", fontSize: 14 }}>
                  <span style={{ fontWeight: 600 }}>{c.label}</span>
                  <span style={{ fontVariantNumeric: "tabular-nums" }}>
                    {c.score} <span style={{ color: "var(--ws-ink-45)", fontSize: 12 }}>· {c.strong} of {c.total} strong</span>
                  </span>
                </span>
                <span style={{ height: 6, borderRadius: 3, background: "var(--ws-surface-header)", overflow: "hidden" }} aria-hidden="true">
                  <span style={{ display: "block", width: `${c.score}%`, height: "100%", borderRadius: 3, background: c.score >= 70 ? "var(--ws-success)" : c.score >= 50 ? "var(--ws-amber)" : "var(--ws-error)" }} />
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 6. How the creative was read: creative-wide, not placement-specific. */}
      <section aria-label="Creative context">
        <CreativeContextCard context={creativeContext} objective={objective} strategic={shown.strategic} assetId={assetId} canEdit={canEdit} correction={contextCorrection} />
        <span style={{ display: "block", marginTop: 6, fontSize: 12, color: "var(--ws-ink-45)" }}>Creative-wide: this describes the creative, not one placement.</span>
      </section>
    </div>
  );
}
