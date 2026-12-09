"use client";

import type { Beat, Criterion, FixPlan, MomentumPoint, PlacementReadiness } from "../../data";
import { PLATFORM_LABEL, projectScore, scoreOfCriteria } from "../../data";
import { useToast } from "@/components/ws-toast";
import { useState } from "react";
import { Button, Card, CardHead, Chip, Mono, appStyles as s, cx } from "@/components/app/ui";
import { Segmented } from "@/components/app/controls";
import { formatTime, type TopFix } from "./report-parts";

// ---------------------------------------------------------------------
// Beat-by-beat view (video)
// ---------------------------------------------------------------------

type BeatTone = "strong" | "ok" | "weak";

function toneFor(score: number): BeatTone {
  if (score >= 70) return "strong";
  if (score >= 50) return "ok";
  return "weak";
}

const TONE_STYLE: Record<BeatTone, { background: string; color: string }> = {
  strong: { background: "var(--ws-paper)", color: "var(--ws-paper-ink)" },
  ok: { background: "var(--ws-surface-header)", color: "var(--ws-ink)" },
  weak: { background: "var(--ws-warn)", color: "var(--ws-warn-ink)" },
};

// The ad broken into the jobs it does, each scored on how well it does it. One beat is selected at a time and its own description is shown
// beneath; the strip of beats and Signal's momentum estimate are two views of the same ad, shown one at a time, not stacked.
// Momentum is an AI reading of the sampled frames, never measured viewer retention.
export function BeatTimeline({
  beats,
  momentum,
  duration,
  onSeek,
}: {
  beats: Beat[];
  momentum: MomentumPoint[];
  duration: number;
  // Opens the evidence at a moment.
  onSeek: (seconds: number) => void;
}) {
  const [rep, setRep] = useState<"beats" | "momentum">("beats");
  const [picked, setPicked] = useState<number | null>(null);
  if (beats.length === 0) {
    return (
      <span style={{ fontSize: 14, color: "var(--ws-ink-60)", lineHeight: 1.5 }}>
        This ad was analysed before beat-by-beat scoring existed. Upload a revision and it will be split into its beats, each scored on its own job, with the weakest one called out.
      </span>
    );
  }

  const weakest = beats.reduce((lowest, b) => (b.score < lowest.score ? b : lowest), beats[0]);
  const weakestIsProblem = weakest.score < 70;
  // Starts on the weakest beat when something is genuinely weak: that is the one worth reading first.
  const selIndex = picked ?? (weakestIsProblem ? beats.indexOf(weakest) : 0);
  const sel = beats[selIndex];

  // Curve geometry in a 100×40 box, stretched to the strip's width.
  const points = momentum.length >= 2 ? momentum : null;
  const x = (sec: number) => Math.max(0, Math.min(100, (sec / Math.max(1, duration)) * 100));
  const y = (m: number) => 36 - (Math.max(0, Math.min(100, m)) / 100) * 32;
  const path = points ? points.map((p, i) => `${i === 0 ? "M" : "L"}${x(p.t).toFixed(2)},${y(p.momentum).toFixed(2)}`).join(" ") : "";
  const area = points ? `${path} L${x(points[points.length - 1].t).toFixed(2)},40 L${x(points[0].t).toFixed(2)},40 Z` : "";
  const span = (b: Beat) => (b.end > b.start ? `${formatTime(b.start)}–${formatTime(b.end)}` : formatTime(b.start));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {points && <Segmented label="Show" value={rep} onChange={setRep} options={[{ value: "beats", label: "Beat scores" }, { value: "momentum", label: "Momentum" }]} />}

      {rep === "beats" || !points ? (
        <div role="group" aria-label="Beats of the ad" style={{ display: "flex", gap: 4 }}>
          {beats.map((b, i) => {
            const tone = b === weakest && weakestIsProblem ? "weak" : toneFor(b.score);
            const on = i === selIndex;
            return (
              <button
                key={`${b.name}-${b.start}`}
                type="button"
                onClick={() => setPicked(i)}
                aria-label={`${b.name}, ${span(b)}, scored ${b.score}`}
                aria-pressed={on}
                title={`${b.name} · ${span(b)} · ${b.score}`}
                style={{
                  flex: `${Math.max(0.6, b.end - b.start)} 1 0`,
                  minWidth: 56,
                  minHeight: 76,
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  gap: 4,
                  padding: "8px 8px 9px",
                  borderRadius: "var(--ws-radius-sm)",
                  border: "none",
                  textAlign: "left",
                  cursor: "pointer",
                  font: "inherit",
                  boxShadow: on ? "0 0 0 2px var(--ws-accent)" : "none",
                  ...TONE_STYLE[tone],
                }}
              >
                {/* The name wraps to two lines at most, whole words, so it is never cut off mid-heading; the full name is in the label. */}
                <span style={{ fontSize: 12, lineHeight: "15px", fontWeight: 600, overflowWrap: "anywhere", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{b.name}</span>
                <span style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 4 }}>
                  <span className={cx(s.disp, s.tabular)} style={{ fontSize: 22, lineHeight: 1, letterSpacing: "-0.03em" }}>
                    {b.score}
                  </span>
                  <span className={cx(s.mono, s.tabular)} style={{ fontSize: 10, opacity: 0.75, whiteSpace: "nowrap" }}>
                    {formatTime(b.start)}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <svg
            viewBox="0 0 100 40"
            preserveAspectRatio="none"
            role="img"
            aria-label="Creative momentum across the ad: an AI reading of the sampled frames, not measured viewer retention"
            style={{ width: "100%", height: 96, display: "block", borderRadius: "var(--ws-radius-sm)", background: "var(--ws-surface-header)" }}
          >
            {beats.slice(1).map((b) => (
              <line key={b.start} x1={x(b.start)} x2={x(b.start)} y1="0" y2="40" stroke="var(--ws-hairline-strong)" strokeWidth="1" vectorEffect="non-scaling-stroke" strokeDasharray="2 3" />
            ))}
            <path d={area} fill="var(--ws-accent)" opacity="0.14" />
            <path d={path} fill="none" stroke="var(--ws-accent)" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
            <rect x={x(sel.start)} y="0" width={Math.max(0.6, x(sel.end) - x(sel.start))} height="40" fill="var(--ws-ink)" opacity="0.1" />
          </svg>
          <span style={{ fontSize: 13, color: "var(--ws-ink-60)" }}>An AI reading of the sampled frames. It is not measured viewer retention. The shaded band is the selected beat.</span>
        </div>
      )}

      {/* The selected beat, in full: what it does, how it scored, and where to see it. */}
      <div aria-live="polite" style={{ display: "flex", flexDirection: "column", gap: 6, maxWidth: 680 }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
          <h4 style={{ margin: 0, fontSize: 16, lineHeight: "24px", fontWeight: 700 }}>{sel.name}</h4>
          <span style={{ fontSize: 13, color: "var(--ws-ink-60)" }}>
            {span(sel)} · scored {sel.score}
            {sel === weakest && weakestIsProblem ? " · weakest beat" : ""}
          </span>
        </div>
        <p style={{ margin: 0, fontSize: 15, lineHeight: "22px", color: "var(--ws-ink-60)" }}>{sel.summary}</p>
        <div>
          <Button variant="ghost" size="sm" onClick={() => onSeek(Math.round(sel.start))}>
            View frames at {formatTime(sel.start)}
          </Button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------
// Fix plan (video + static)
// ---------------------------------------------------------------------

export function CopyLine({ text }: { text: string }) {
  const toast = useToast();
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          toast("Copied.", "success");
        } catch {
          toast("Couldn’t copy — select the text instead.", "error");
        }
      }}
      title="Click to copy"
      style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, width: "100%", textAlign: "left", padding: "10px 12px", borderRadius: "var(--ws-radius-sm)", border: "1px solid var(--ws-hairline)", background: "var(--ws-surface)", color: "var(--ws-ink)", font: "inherit", fontSize: 14, fontWeight: 600, cursor: "pointer" }}
    >
      <span>{text}</span>
      <Mono className={s.cardLabel} style={{ fontSize: 9, flex: "none" }}>
        Copy
      </Mono>
    </button>
  );
}

// What to actually do about it: the score if the top fix lands, the specific
// edits, and alternative copy to test.
export function FixPlanCard({
  fixPlan,
  topFix,
  criteria,
  format,
  withheld = false,
}: {
  fixPlan: FixPlan | null;
  topFix: TopFix;
  criteria: Criterion[];
  format: "video" | "static";
  // The account's plan doesn't include the detailed fix plan, so an empty plan isn't a gap in the analysis.
  withheld?: boolean;
}) {
  const projection = topFix.criteria.length > 0 ? projectScore(criteria, topFix.criteria) : null;
  const hasPlan = fixPlan && (fixPlan.changes.length > 0 || fixPlan.hookLines.length > 0 || fixPlan.ctaLines.length > 0);

  if (!projection && !hasPlan) {
    if (withheld) return null;
    return (
      <Card style={{ gap: 8 }}>
        <CardHead label="Fix plan" />
        <span style={{ fontSize: 14, color: "var(--ws-ink-60)", lineHeight: 1.5 }}>
          This one was analysed before fix plans existed. Upload a revision and you’ll get the specific edits to make plus alternative lines to test.
        </span>
      </Card>
    );
  }

  // Both numbers come from the same criteria list and formula, so the gap is
  // exactly what flipping those checks is worth.
  const score = scoreOfCriteria(criteria);
  const delta = projection ? projection.projected - score : 0;

  return (
    <Card style={{ gap: 16 }}>
      <CardHead label="Fix plan" />

      {projection && delta > 0 && (
        <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
            <span className={cx(s.disp, s.tabular)} style={{ fontSize: 30, letterSpacing: "-0.05em", color: "var(--ws-ink-45)" }}>
              {score}
            </span>
            <span aria-hidden="true" style={{ color: "var(--ws-ink-45)" }}>
              →
            </span>
            <span className={cx(s.disp, s.tabular)} style={{ fontSize: 42, letterSpacing: "-0.05em", color: "var(--ws-accent)" }}>
              {projection.projected}
            </span>
            <Chip variant="accent">+{delta}</Chip>
          </div>
          <span style={{ flex: 1, minWidth: 180, fontSize: 13, color: "var(--ws-ink-60)", lineHeight: 1.45 }}>
            if the top fix lands — it flips {projection.flipped.length} check{projection.flipped.length === 1 ? "" : "s"} to pass. A projection from the same scoring, not a
            promise.
          </span>
        </div>
      )}

      {fixPlan && fixPlan.changes.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <Mono className={s.cardLabel} style={{ fontSize: 10 }}>
            {format === "video" ? "Edits, most valuable first" : "Changes, most valuable first"}
          </Mono>
          {fixPlan.changes.map((c, i) => (
            <div key={i} style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
              <span className={cx(s.mono, s.tabular)} style={{ flex: "none", width: 20, height: 20, borderRadius: "var(--ws-radius-sm)", background: "var(--ws-surface-header)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, marginTop: 1 }}>
                {i + 1}
              </span>
              <span style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.04em", textTransform: "uppercase", color: "var(--ws-ink-45)" }}>{c.target}</span>
                <span style={{ fontSize: 14, lineHeight: 1.5 }}>{c.instruction}</span>
              </span>
            </div>
          ))}
        </div>
      )}

      {fixPlan && fixPlan.hookLines.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <Mono className={s.cardLabel} style={{ fontSize: 10 }}>
            {format === "video" ? "Opening lines to test" : "Headlines to test"}
          </Mono>
          {fixPlan.hookLines.map((line) => (
            <CopyLine key={line} text={line} />
          ))}
        </div>
      )}

      {fixPlan && fixPlan.ctaLines.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <Mono className={s.cardLabel} style={{ fontSize: 10 }}>
            Calls to action to test
          </Mono>
          {fixPlan.ctaLines.map((line) => (
            <CopyLine key={line} text={line} />
          ))}
        </div>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------------
// Placement readiness
// ---------------------------------------------------------------------

// One ad, several places it will run. A cut that is fine on Reels can be the
// wrong shape for Feed, so this says per placement whether it is ready or
// exactly what has to change — a different export, pacing, where the hook
// lands, how far content sits from the edges.
export function PlacementCard({ placements }: { placements: PlacementReadiness[] }) {
  if (placements.length < 2) return null;

  const ready = placements.filter((p) => p.issues.length === 0);
  const needsWork = placements.filter((p) => p.issues.length > 0);
  // The same check, with the same result, on every placement is one shared issue, not one per placement.
  const key = (i: { criterion: string; verdict: string }) => `${i.criterion}:${i.verdict}`;
  const sharedKeys = new Set(placements[0].issues.map(key).filter((k) => placements.every((p) => p.issues.some((i) => key(i) === k))));
  const shared = placements[0].issues.filter((i) => sharedKeys.has(key(i)));
  const specific = placements.map((p) => ({ ...p, issues: p.issues.filter((i) => !sharedKeys.has(key(i))) }));

  return (
    <Card style={{ gap: 14 }}>
      <CardHead
        label="Where it will run"
        right={
          <Mono className={s.cardLabel} style={{ fontSize: 10 }}>
            {ready.length} of {placements.length} ready
          </Mono>
        }
      />

      <span style={{ fontSize: 14, lineHeight: 1.5 }}>
        {needsWork.length === 0 ? (
          <>Ready as-is on every placement you scored.</>
        ) : (
          <>
            {ready.length > 0 && (
              <>
                Ready on <b>{ready.map((p) => PLATFORM_LABEL[p.platform]).join(", ")}</b>.{" "}
              </>
            )}
            Needs a different edit for <b>{needsWork.map((p) => PLATFORM_LABEL[p.platform]).join(", ")}</b>.
          </>
        )}
      </span>

      {/* An issue every placement has is said once; only genuine differences are listed per placement. */}
      {shared.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8, paddingTop: 4 }}>
          <span style={{ fontSize: 13, fontWeight: 700 }}>Shared by every placement</span>
          {shared.map((issue) => (
            <div key={issue.criterion} style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
              <span aria-hidden="true" style={{ fontSize: 13, marginTop: 1, color: issue.verdict === "fail" ? "var(--ws-error)" : "var(--ws-amber)" }}>{issue.verdict === "fail" ? "✕" : "!"}</span>
              <span style={{ fontSize: 14, fontWeight: 600 }}>{issue.criterion}</span>
            </div>
          ))}
          {/* The wording of the fix differs by placement (each has its own safe zone and window), so it is listed per placement, not as one rule. */}
          <details style={{ fontSize: 13 }}>
            <summary style={{ cursor: "pointer", color: "var(--ws-ink-60)" }}>Guidance for each placement</summary>
            <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 8 }}>
              {placements.map((p) => (
                <div key={p.platform} style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                  <span style={{ fontWeight: 600 }}>{PLATFORM_LABEL[p.platform]}</span>
                  {p.issues.filter((i) => sharedKeys.has(key(i))).map((i) => (
                    <span key={i.criterion} style={{ lineHeight: 1.45, color: "var(--ws-ink-60)" }}>
                      <b style={{ color: "var(--ws-ink)" }}>{i.criterion}.</b> {i.action}
                    </span>
                  ))}
                </div>
              ))}
            </div>
          </details>
        </div>
      )}
      {specific.some((p) => p.issues.length > 0) && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6, borderTop: "1px solid var(--ws-hairline)", paddingTop: 10 }}>
          <span style={{ fontSize: 13, fontWeight: 700 }}>Different by placement</span>
          {specific.filter((p) => p.issues.length > 0).map((p) => (
            <div key={p.platform} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span style={{ fontSize: 14, fontWeight: 600 }}>
                {PLATFORM_LABEL[p.platform]} <span style={{ color: "var(--ws-ink-45)", fontWeight: 400 }}>· {p.score}</span>
              </span>
              {p.issues.map((issue) => (
                <span key={issue.criterion} style={{ fontSize: 13, lineHeight: 1.45, color: "var(--ws-ink-60)" }}>
                  <b style={{ color: "var(--ws-ink)" }}>{issue.criterion}.</b> {issue.action}
                </span>
              ))}
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
