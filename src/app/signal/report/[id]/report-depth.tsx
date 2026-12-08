"use client";

import Link from "next/link";
import type { Beat, Criterion, FixPlan, MomentumPoint, PlacementReadiness } from "../../data";
import { PLATFORM_LABEL, projectScore, scoreOfCriteria } from "../../data";
import type { VersionStep } from "../../live-data";
import { useToast } from "@/components/ws-toast";
import { Card, CardHead, Chip, Mono, appStyles as s, cx } from "@/components/app/ui";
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

// The ad broken into the jobs it does, each scored on how well it does it,
// with Signal's estimate of how well every sampled moment holds a viewer
// drawn underneath. Clicking a beat or the curve jumps the player.
export function BeatTimeline({
  beats,
  momentum,
  duration,
  t,
  onSeek,
}: {
  beats: Beat[];
  momentum: MomentumPoint[];
  duration: number;
  t: number;
  onSeek: (seconds: number) => void;
}) {
  if (beats.length === 0) {
    return (
      <Card style={{ gap: 8 }}>
        <CardHead label="Beat by beat" />
        <span style={{ fontSize: 14, color: "var(--ws-ink-60)", lineHeight: 1.5 }}>
          This ad was analysed before beat-by-beat scoring existed. Upload a revision and it will be split into its beats, each scored on its own job,
          with the weakest one called out.
        </span>
      </Card>
    );
  }

  const weakest = beats.reduce((lowest, b) => (b.score < lowest.score ? b : lowest), beats[0]);
  const weakestIsProblem = weakest.score < 70;

  // Curve geometry in a 100×40 box, stretched to the strip's width.
  const points = momentum.length >= 2 ? momentum : null;
  const x = (sec: number) => Math.max(0, Math.min(100, (sec / Math.max(1, duration)) * 100));
  const y = (m: number) => 36 - (Math.max(0, Math.min(100, m)) / 100) * 32;
  const path = points ? points.map((p, i) => `${i === 0 ? "M" : "L"}${x(p.t).toFixed(2)},${y(p.momentum).toFixed(2)}`).join(" ") : "";
  const area = points ? `${path} L${x(points[points.length - 1].t).toFixed(2)},40 L${x(points[0].t).toFixed(2)},40 Z` : "";

  return (
    <Card style={{ gap: 14 }}>
      <CardHead
        label="Beat by beat"
        right={
          <Mono className={s.cardLabel} style={{ fontSize: 10 }}>
            Click to jump
          </Mono>
        }
      />

      <div style={{ display: "flex", gap: 4 }}>
        {beats.map((b) => {
          const tone = b === weakest && weakestIsProblem ? "weak" : toneFor(b.score);
          const active = t >= b.start && t < b.end + (b === beats[beats.length - 1] ? 1 : 0);
          return (
            <button
              key={`${b.name}-${b.start}`}
              type="button"
              onClick={() => onSeek(Math.round(b.start))}
              aria-label={`${b.name}, ${formatTime(b.start)} to ${formatTime(b.end)}, scored ${b.score}`}
              aria-current={active ? "true" : undefined}
              style={{
                flex: `${Math.max(0.5, b.end - b.start)} 1 0`,
                minWidth: 0,
                display: "flex",
                flexDirection: "column",
                gap: 4,
                padding: "10px 10px 11px",
                borderRadius: "var(--ws-radius-sm)",
                border: "none",
                textAlign: "left",
                cursor: "pointer",
                font: "inherit",
                boxShadow: active ? "0 0 0 2px var(--ws-accent)" : "none",
                ...TONE_STYLE[tone],
              }}
            >
              <span className={cx(s.mono)} style={{ fontSize: 9, letterSpacing: "0.04em", textTransform: "uppercase", opacity: 0.75, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {b.name}
              </span>
              <span className={cx(s.disp, s.tabular)} style={{ fontSize: 26, lineHeight: 1, letterSpacing: "-0.04em" }}>
                {b.score}
              </span>
              <span className={cx(s.mono, s.tabular)} style={{ fontSize: 9, opacity: 0.7, whiteSpace: "nowrap" }}>
                {formatTime(b.start)}–{formatTime(b.end)}
              </span>
            </button>
          );
        })}
      </div>

      {points && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
            <Mono className={s.cardLabel} style={{ fontSize: 10 }}>
              Creative momentum
            </Mono>
            <Mono className={s.cardLabel} style={{ fontSize: 9 }}>
              An AI reading of the frames. Not measured viewer retention.
            </Mono>
          </div>
          <svg
            viewBox="0 0 100 40"
            preserveAspectRatio="none"
            role="img"
            aria-label="Creative momentum across the ad: an AI reading of the sampled frames, not measured viewer retention"
            style={{ width: "100%", height: 64, display: "block", cursor: "pointer", borderRadius: "var(--ws-radius-sm)", background: "var(--ws-surface-header)" }}
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              onSeek(Math.round(((e.clientX - rect.left) / rect.width) * duration));
            }}
          >
            {beats.slice(1).map((b) => (
              <line key={b.start} x1={x(b.start)} x2={x(b.start)} y1="0" y2="40" stroke="var(--ws-hairline-strong)" strokeWidth="1" vectorEffect="non-scaling-stroke" strokeDasharray="2 3" />
            ))}
            <path d={area} fill="var(--ws-accent)" opacity="0.14" />
            <path d={path} fill="none" stroke="var(--ws-accent)" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
            <line x1={x(t)} x2={x(t)} y1="0" y2="40" stroke="var(--ws-ink)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
          </svg>
        </div>
      )}

      <div style={{ display: "flex", flexDirection: "column" }}>
        {beats.map((b) => {
          const isWeakest = b === weakest && weakestIsProblem;
          return (
            <button
              key={`row-${b.name}-${b.start}`}
              type="button"
              onClick={() => onSeek(Math.round(b.start))}
              style={{ display: "flex", gap: 12, alignItems: "baseline", padding: "11px 0", border: "none", borderTop: "1px solid var(--ws-hairline)", background: "none", color: "var(--ws-ink)", font: "inherit", textAlign: "left", cursor: "pointer" }}
            >
              <span style={{ flex: "none", width: 108, fontSize: 13, fontWeight: 700 }}>{b.name}</span>
              <span style={{ flex: 1, fontSize: 13, color: "var(--ws-ink-60)", lineHeight: 1.45 }}>{b.summary}</span>
              {isWeakest && (
                <Chip variant="fail" style={{ flex: "none" }}>
                  Weakest
                </Chip>
              )}
            </button>
          );
        })}
      </div>
    </Card>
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
// Revision trail
// ---------------------------------------------------------------------

// The whole chain of attempts at one creative with the score on each, so
// "did that fix actually help" is one glance, not a click through reports.
export function VersionTrail({ steps }: { steps: VersionStep[] }) {
  if (steps.length < 2) return null;
  const first = steps[0].score;
  const last = steps[steps.length - 1].score;
  const net = last - first;

  return (
    <Card style={{ gap: 12 }}>
      <CardHead
        label="Revision history"
        right={
          <Mono className={s.cardLabel} style={{ fontSize: 10, color: net > 0 ? "var(--ws-accent)" : net < 0 ? "var(--ws-warn)" : undefined }}>
            {first} → {last} · {net > 0 ? "+" : ""}
            {net} across {steps.length} versions
          </Mono>
        }
      />
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "stretch" }}>
        {steps.map((step, i) => {
          const delta = i === 0 ? null : step.score - steps[i - 1].score;
          const body = (
            <>
              <span className={s.mono} style={{ fontSize: 9, textTransform: "uppercase", letterSpacing: "0.04em", opacity: 0.7 }}>
                V{i + 1}
                {step.current ? " · this one" : ""}
              </span>
              <span style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                <span className={cx(s.disp, s.tabular)} style={{ fontSize: 28, letterSpacing: "-0.04em", lineHeight: 1 }}>
                  {step.score}
                </span>
                {delta !== null && (
                  <span className={cx(s.mono, s.tabular)} style={{ fontSize: 11, color: delta > 0 ? "var(--ws-accent)" : delta < 0 ? "var(--ws-warn)" : "var(--ws-ink-45)" }}>
                    {delta > 0 ? "+" : ""}
                    {delta}
                  </span>
                )}
              </span>
              <span style={{ fontSize: 11, color: "var(--ws-ink-45)", maxWidth: 150, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{step.postedAt}</span>
            </>
          );
          const boxStyle = {
            display: "flex",
            flexDirection: "column" as const,
            gap: 4,
            padding: "10px 14px",
            borderRadius: "var(--ws-radius)",
            border: `1px solid ${step.current ? "var(--ws-accent)" : "var(--ws-hairline)"}`,
            background: "var(--ws-surface)",
            color: "var(--ws-ink)",
            textDecoration: "none",
          };
          return step.current ? (
            <div key={step.id} style={boxStyle} aria-current="page">
              {body}
            </div>
          ) : (
            <Link key={step.id} href={`/signal/report/${step.id}`} style={boxStyle} title={step.filename}>
              {body}
            </Link>
          );
        })}
      </div>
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
