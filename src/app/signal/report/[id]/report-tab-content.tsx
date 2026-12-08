"use client";

import { useState } from "react";
import { UpgradeCard } from "../../upgrade-card";
import { PRODUCTION_ROLES, ROLE_LABEL, roleView, type ProductionRole, type RoleView } from "@/lib/signal/role-views";
import { useToast } from "@/components/ws-toast";
import { Button, Card, Chip, Mono, StatusBadge, appStyles as s, cx } from "@/components/app/ui";
import { Segmented } from "@/components/app/controls";
import { PLATFORM_LABEL, type Beat, type Format, type Platform } from "../../data";
import { formatClock } from "../../format";
import {
  CATEGORIES,
  CONTEXTUAL_SINCE,
  versionAtLeast,
  OBJECTIVE_WEIGHTS,
  PROVENANCE_LABEL,
  STRATEGIC_WEIGHT,
  TECHNICAL_WEIGHT,
  catalogEntry,
  objectiveLabel,
  type Assessment,
  type Category,
  type Objective,
} from "../../methodology";
import { EVIDENCE_LABEL, RECOMMENDATION_TYPE_LABEL,
  REC_STATUSES,
  categoryLabel,
  categoryScores,
  displayName,
  estimateAfter,
  placementMatrix,
  showCtaSuggestions,
  timestampLabel,
  type RecStatus,
  type Recommendation,
} from "../../presentation";
import { CopyLine } from "./report-depth";
import { placementState } from "@/lib/signal/placement-state";
import { PracticesSection } from "./report-assessment";
import { SPECS_VERIFIED_ON } from "../../specs";

const muted = { fontSize: 13, color: "var(--ws-ink-45)", lineHeight: 1.45 } as const;

// ---------------------------------------------------------------------
// Tabs
// ---------------------------------------------------------------------

export type TabId = "overview" | "recommendations" | "assessment" | "timeline" | "methodology" | "review" | "brand";

// The report's section tabs. One row, never a vertical scrollbar: the row clips
// vertically (the active underline is an inset shadow, not a negative margin that
// used to overflow it by a pixel and conjure a scrollbar), and scrolls sideways
// only when the tabs genuinely don't fit. Arrow keys, Home and End move between
// tabs. "Scoring & evidence" sits apart on the right: the methodology, one click
// from anywhere, without being a destination of its own.
// What stays in view while moving between tabs: which creative, its headline score, and which placement that score is for. When a
// different placement is being looked at, its own score is shown beside the headline, labelled, never in place of it.
export type ReportIdentity = { title: string; score: number; primaryLabel: string; selected: { label: string; score: number } | null };

export function TabBar({ tabs, active, onChange, scoringActive, onOpenScoring, identity }: { tabs: { id: TabId; label: string }[]; active: TabId; onChange: (id: TabId) => void; scoringActive?: boolean; onOpenScoring?: () => void; identity?: ReportIdentity }) {
  const onKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const i = tabs.findIndex((x) => x.id === active);
    const go = (n: number) => {
      e.preventDefault();
      const next = tabs[(n + tabs.length) % tabs.length];
      onChange(next.id);
      requestAnimationFrame(() => document.getElementById(`tab-${next.id}`)?.focus());
    };
    if (i < 0) return;
    if (e.key === "ArrowRight") go(i + 1);
    else if (e.key === "ArrowLeft") go(i - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(tabs.length - 1);
  };
  return (
    <>
      <div id="report-tabs" aria-hidden="true" style={{ height: 0 }} />
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "stretch", borderBottom: "1px solid var(--ws-hairline)", position: "sticky", top: 56, zIndex: 15, background: "var(--ws-ground)" }}>
        {/* On a narrow screen the score and the scoring link drop to a second line rather than squeezing the tabs to nothing. */}
        <div role="tablist" aria-label="Report sections" onKeyDown={onKey} style={{ display: "flex", gap: 4, flex: "1 1 340px", minWidth: 0, overflowX: "auto", overflowY: "hidden", scrollbarWidth: "none" }}>
          {tabs.map((t) => {
            const on = active === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                id={`tab-${t.id}`}
                aria-selected={on}
                aria-controls={`panel-${t.id}`}
                tabIndex={on ? 0 : -1}
                onClick={() => onChange(t.id)}
                style={{ padding: "12px 16px", border: "none", background: "none", font: "inherit", fontSize: 14, fontWeight: on ? 700 : 500, color: on ? "var(--ws-ink)" : "var(--ws-ink-60)", boxShadow: `inset 0 -2px 0 ${on ? "var(--ws-accent)" : "transparent"}`, cursor: "pointer", whiteSpace: "nowrap", flex: "none" }}
              >
                {t.label}
              </button>
            );
          })}
        </div>
        {identity && (
          <div aria-label={`Readiness ${identity.score} on ${identity.primaryLabel}${identity.selected ? `; ${identity.selected.label} ${identity.selected.score}` : ""}`} role="group" style={{ flex: "0 1 auto", minWidth: 0, display: "flex", alignItems: "center", gap: 8, padding: "6px 12px", fontSize: 13, whiteSpace: "nowrap" }}>
            <span className="report-identity-title" style={{ maxWidth: 180, overflow: "hidden", textOverflow: "ellipsis", color: "var(--ws-ink-60)" }}>{identity.title}</span>
            <span style={{ fontWeight: 800, fontSize: 16, fontVariantNumeric: "tabular-nums", color: "var(--ws-ink)" }}>{identity.score}</span>
            <span style={{ color: "var(--ws-ink-45)", fontSize: 12 }}>{identity.primaryLabel}{identity.selected ? "" : ""}</span>
            {identity.selected && (
              <span style={{ color: "var(--ws-ink-60)", fontSize: 12 }}>
                · viewing {identity.selected.label} <b style={{ color: "var(--ws-ink)", fontVariantNumeric: "tabular-nums" }}>{identity.selected.score}</b>
              </span>
            )}
          </div>
        )}
        {onOpenScoring && (
          <button type="button" onClick={onOpenScoring} aria-pressed={scoringActive} style={{ flex: "none", marginLeft: "auto", padding: "6px 4px 6px 16px", border: "none", background: "none", font: "inherit", fontSize: 13, fontWeight: scoringActive ? 700 : 500, color: scoringActive ? "var(--ws-ink)" : "var(--ws-ink-60)", textDecoration: "underline", textUnderlineOffset: 4, textDecorationColor: scoringActive ? "var(--ws-accent)" : "var(--ws-hairline-strong)", cursor: "pointer", whiteSpace: "nowrap" }}>
            Scoring &amp; evidence
          </button>
        )}
      </div>
    </>
  );
}

export function TabPanel({ id, active, children }: { id: TabId; active: TabId; children: React.ReactNode }) {
  if (id !== active) return null;
  return (
    <div role="tabpanel" id={`panel-${id}`} aria-labelledby={`tab-${id}`} style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {children}
    </div>
  );
}

// ---------------------------------------------------------------------
// Overview: category bars
// ---------------------------------------------------------------------

// Stacked so it reads in a narrow column: the label and score on one line, the
// bar under it. The colour follows the score (green, amber, red) and the number
// is always shown, so the colour is never the only signal.
function barColour(score: number) {
  return score >= 70 ? "var(--ws-success)" : score >= 50 ? "var(--ws-amber)" : "var(--ws-error)";
}

function Bar({ label, score, note }: { label: string; score: number; note?: string }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10 }}>
        <span style={{ fontSize: 14, fontWeight: 600 }}>{label}</span>
        <span className={cx(s.tabular)} style={{ fontSize: 14, fontWeight: 700 }}>
          {score}
          {note ? <span style={{ fontWeight: 400, fontSize: 12, color: "var(--ws-ink-45)" }}> · {note}</span> : null}
        </span>
      </div>
      <div style={{ height: 6, borderRadius: 3, background: "var(--ws-surface-header)", overflow: "hidden" }} aria-hidden="true">
        <div style={{ width: `${score}%`, height: "100%", borderRadius: 3, background: barColour(score) }} />
      </div>
    </div>
  );
}

// Video: the ad's own beats, each scored on its job (the analysis already has
// them). Static: the strategic categories.
export function CategoryOverview({ beats, assessment, onSeek }: { beats: Beat[]; assessment: Assessment; onSeek?: (t: number) => void }) {
  const rows =
    beats.length > 0
      ? beats.map((b) => ({ key: b.name + b.start, label: b.name, score: b.score, note: `${formatClock(b.start)}`, seek: b.start }))
      : categoryScores(assessment).map((c) => ({ key: c.category, label: c.label, score: c.score, note: `${c.strong}/${c.total}`, seek: undefined as number | undefined }));
  if (rows.length === 0) return null;
  return (
    <Card style={{ padding: 20, gap: 12 }}>
      <span style={{ fontSize: 16, fontWeight: 700 }}>{beats.length > 0 ? "How each part of the ad is doing" : "How each area is doing"}</span>
      {rows.map((r) => (
        <button
          key={r.key}
          type="button"
          onClick={() => r.seek !== undefined && onSeek?.(r.seek)}
          style={{ all: "unset", cursor: r.seek !== undefined && onSeek ? "pointer" : "default", display: "block" }}
        >
          <Bar label={r.label} score={r.score} note={r.note} />
        </button>
      ))}
    </Card>
  );
}

// ---------------------------------------------------------------------
// Recommendations
// ---------------------------------------------------------------------

const PRIORITY_TONE = { high: "fail", medium: "outline", low: "soft" } as const;

function RoleBlock({ view }: { view: RoleView }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10, fontSize: 14, lineHeight: 1.5 }}>
      <div>
        <b>For the {ROLE_LABEL[view.role].toLowerCase()}.</b>
        {view.lines.length === 0 ? (
          <span style={{ color: "var(--ws-ink-60)" }}> Nothing in this task is yours; see the full recommendation.</span>
        ) : (
          <ol style={{ margin: "4px 0 0", paddingLeft: 22, display: "flex", flexDirection: "column", gap: 3, listStyle: "decimal" }}>
            {view.lines.map((l) => (
              <li key={l.text}>{l.text}</li>
            ))}
          </ol>
        )}
      </div>
      {view.context.map((c) => (
        <p key={c.label} style={{ margin: 0, color: "var(--ws-ink-60)" }}>
          <b style={{ color: "var(--ws-ink)" }}>{c.label}.</b> {c.text}
        </p>
      ))}
      {view.elsewhere > 0 && <span style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>{view.elsewhere} other action{view.elsewhere === 1 ? "" : "s"} in this task {view.elsewhere === 1 ? "is" : "are"} for other roles. Choose “Everyone” to see the whole task.</span>}
    </div>
  );
}

function RecommendationCard({
  rec,
  index,
  status,
  onStatus,
  frameUrl,
  canEdit,
  view = null,
  onViewEvidence,
}: {
  rec: Recommendation;
  index: number;
  status: RecStatus;
  onStatus: (s: RecStatus) => void;
  frameUrl: string | null;
  canEdit: boolean;
  // Opens the timeline at a moment, for evidence behind a timestamp.
  onViewEvidence?: (t: number) => void;
  // When a production role is chosen, the same recommendation shown for that role.
  view?: RoleView | null;
}) {
  const done = status === "resolved" || status === "dismissed";
  const toast = useToast();
  // The brief as plain text, to paste into a ticket or a message to an editor.
  async function copyBrief() {
    const lines = [rec.title, rec.timestamps.length ? `Where: ${timestampLabel(rec.timestamps)}` : "", rec.issue ? `Issue: ${rec.issue}` : "", ...rec.actions.map((a, i) => `${i + 1}. ${a.text}`), rec.benefit ? `Why: ${rec.benefit}` : ""].filter(Boolean);
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      toast("Copied the revision instructions.");
    } catch {
      toast("Couldn’t copy. Your browser blocked clipboard access.", "error");
    }
  }
  return (
    <Card style={{ padding: 22, gap: 14, opacity: done ? 0.6 : 1 }}>
      <div style={{ display: "flex", gap: 18, alignItems: "flex-start", flexWrap: "wrap" }}>
        {frameUrl && (
          // eslint-disable-next-line @next/next/no-img-element -- signed Supabase Storage URL
          <img src={frameUrl} alt="" style={{ width: 120, height: "auto", borderRadius: "var(--ws-radius-sm)", flex: "none" }} />
        )}
        <div style={{ flex: "1 1 360px", minWidth: 0, display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
            <span className={cx(s.mono, s.tabular)} style={{ fontSize: 11, color: "var(--ws-ink-45)" }}>
              {String(index + 1).padStart(2, "0")}
            </span>
            <span style={{ fontSize: 17, fontWeight: 700, lineHeight: 1.3, textDecoration: status === "resolved" ? "line-through" : "none" }}>{rec.title}</span>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            <Chip variant={PRIORITY_TONE[rec.priority]}>{rec.priority} priority</Chip>
            {rec.kind === "technical" ? <Chip variant="fail">Technical requirement</Chip> : <Chip variant="outline">{RECOMMENDATION_TYPE_LABEL[rec.type]}</Chip>}
            {rec.timestamps.length > 0 &&
              (onViewEvidence ? (
                <button type="button" onClick={() => onViewEvidence(rec.timestamps[0])} aria-label={`View ${timestampLabel(rec.timestamps)} in the timeline`} className={cx(s.mono, s.chip, s.chipOutline, s.chipButton)} style={{ cursor: "pointer" }}>
                  {timestampLabel(rec.timestamps)} · view
                </button>
              ) : (
                <Chip variant="outline">{timestampLabel(rec.timestamps)}</Chip>
              ))}
          </div>
          {view ? (
            <RoleBlock view={view} />
          ) : (
            <>
          {rec.issue && (
            <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5, color: "var(--ws-ink-60)" }}>
              <b style={{ color: "var(--ws-ink)" }}>Issue.</b> {rec.issue}
            </p>
          )}
          {rec.actions.length > 1 ? (
            <div style={{ fontSize: 14, lineHeight: 1.5 }}>
              <b>Recommended edits.</b>
              <ol style={{ margin: "4px 0 0", paddingLeft: 20, display: "flex", flexDirection: "column", gap: 3 }}>
                {rec.actions.map((a) => (
                  <li key={a.id}>
                    {a.text}
                    {a.source === "standard" && <span style={{ ...muted, fontSize: 12 }}> (standard guidance)</span>}
                  </li>
                ))}
              </ol>
            </div>
          ) : (
            rec.edit && rec.edit.replace(/[.\s]+$/, "").toLowerCase() !== rec.title.replace(/[.\s]+$/, "").toLowerCase() && (
              <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>
                <b>Recommended edit.</b> {rec.edit}
              </p>
            )
          )}
          {rec.benefit && (
            <p style={{ margin: 0, fontSize: 13, lineHeight: 1.45, color: "var(--ws-ink-60)" }}>
              <b style={{ color: "var(--ws-ink)" }}>Why it helps.</b> {rec.benefit}
            </p>
          )}
          {rec.criteria.length > 0 && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
              <span style={{ ...muted, fontSize: 12 }}>Addresses</span>
              {rec.criteria.map((c) => (
                <Chip key={c} variant="outline">
                  {c}
                </Chip>
              ))}
            </div>
          )}
          {rec.placements.length > 0 && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
              <span style={{ ...muted, fontSize: 12 }}>Matters for</span>
              {rec.placements.map((p) => (
                <Chip key={p} variant="soft">
                  {PLATFORM_LABEL[p]}
                </Chip>
              ))}
            </div>
          )}
          {rec.evidence.length > 0 && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
              <span style={{ ...muted, fontSize: 12 }}>Evidence</span>
              {rec.evidence.map((e) => (
                <span key={e} style={{ ...muted, fontSize: 12 }}>
                  {EVIDENCE_LABEL[e]}
                </span>
              ))}
            </div>
          )}
            </>
          )}
          {!view && rec.actions.length > 0 && (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <Button variant="ghost" size="sm" icon="copy" onClick={copyBrief}>
                Copy instructions
              </Button>
              {rec.timestamps.length > 0 && onViewEvidence && (
                <Button variant="ghost" size="sm" onClick={() => onViewEvidence(rec.timestamps[0])}>
                  View evidence
                </Button>
              )}
            </div>
          )}
          {status === "resolved" && (
            <span style={{ ...muted, fontSize: 12 }}>Marked resolved by your team. It is verified only when a revision is analysed and the check now passes.</span>
          )}
        </div>
        <div style={{ flex: "none" }}>
          <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <Mono className={s.cardLabel} style={{ fontSize: 9 }}>
              Status
            </Mono>
            <select className={s.input} value={status} disabled={!canEdit} onChange={(e) => onStatus(e.target.value as RecStatus)} aria-label={`Status of ${rec.title}`}>
              {REC_STATUSES.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>
    </Card>
  );
}

export function RecommendationsTab({
  assetId,
  recs,
  initialStatus,
  frames,
  assessment,
  readiness,
  format,
  objective,
  hookLines,
  ctaLines,
  canEdit,
  upgrade = null,
  onViewEvidence,
}: {
  assetId: string;
  recs: Recommendation[];
  initialStatus: Record<string, string>;
  frames: { t: number; url: string }[];
  assessment: Assessment;
  readiness: number;
  format: Format;
  objective: Objective | null | undefined;
  hookLines: string[];
  ctaLines: string[];
  canEdit: boolean;
  // The plan to point at when the detailed brief or the messaging options aren't included.
  upgrade?: string | null;
  // Opens the timeline at a moment.
  onViewEvidence?: (t: number) => void;
}) {
  const toast = useToast();
  const [status, setStatus] = useState<Record<string, RecStatus>>(() => {
    const out: Record<string, RecStatus> = {};
    for (const [k, v] of Object.entries(initialStatus)) if (REC_STATUSES.some((x) => x.id === v)) out[k] = v as RecStatus;
    return out;
  });
  const statusOf = (id: string): RecStatus => status[id] ?? "outstanding";
  // The same brief, shown for whoever will act on it.
  const [role, setRole] = useState<ProductionRole | "all">("all");

  async function change(id: string, next: RecStatus) {
    const before = status[id];
    setStatus((p) => ({ ...p, [id]: next }));
    const res = await fetch(`/api/signal/assets/${assetId}/recommendations`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status: next }),
    });
    if (!res.ok) {
      setStatus((p) => ({ ...p, [id]: before ?? "outstanding" }));
      const body = await res.json().catch(() => null);
      toast(body?.error ?? "Couldn't save that.", "error");
    }
  }

  const open = recs.filter((r) => statusOf(r.id) === "outstanding" || statusOf(r.id) === "in_progress");
  const estimate = estimateAfter(assessment, open, readiness);
  const frameUrl = (t: number | null) => (t === null ? null : (frames.find((f) => f.t === t)?.url ?? null));
  const showCta = showCtaSuggestions(objective) && ctaLines.length > 0;
  const showHooks = hookLines.length > 0;

  if (recs.length === 0) {
    return (
      <Card style={{ padding: 24 }}>
        <span style={{ fontSize: 15 }}>No changes recommended. This creative meets every check it was assessed against.</span>
      </Card>
    );
  }

  const count = (st: RecStatus) => recs.filter((r) => statusOf(r.id) === st).length;
  const finished = count("resolved") + count("dismissed");
  const priorities = (["high", "medium", "low"] as const).map((p) => ({ p, n: open.filter((r) => r.priority === p).length })).filter((x) => x.n > 0);

  return (
    <>
      {/* Sized to the work: a line for one or two tasks, counters and a bar only when there are enough to need them. */}
      <Card style={{ padding: recs.length > 2 ? 22 : 14, gap: 12 }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 20px", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <span style={{ fontSize: 18, fontWeight: 700 }}>Revision brief</span>
            <span style={{ fontSize: 14, color: "var(--ws-ink-60)" }}>
              {recs.length} editing task{recs.length === 1 ? "" : "s"} · {open.length} outstanding
              {priorities.length > 0 ? ` · ${priorities.map((x) => `${x.n} ${x.p}`).join(", ")} priority` : ""}
            </span>
          </div>
          {recs.length > 2 && (
            <div style={{ display: "flex", gap: 22, flexWrap: "wrap" }}>
              {(
                [
                  ["Outstanding", count("outstanding")],
                  ["In progress", count("in_progress")],
                  ["Resolved", count("resolved")],
                  ["Dismissed", count("dismissed")],
                ] as const
              )
                .filter(([, n]) => n > 0)
                .map(([label, n]) => (
                  <div key={label} style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                    <span className={cx(s.tabular)} style={{ fontSize: 22, fontWeight: 800, lineHeight: 1 }}>
                      {n}
                    </span>
                    <span style={{ fontSize: 12, color: "var(--ws-ink-60)" }}>{label}</span>
                  </div>
                ))}
            </div>
          )}
        </div>
        <label style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "4px 10px", fontSize: 13, color: "var(--ws-ink-60)" }}>
          View for
          <select className={s.input} value={role} onChange={(e) => setRole(e.target.value as ProductionRole | "all")} aria-label="View the brief for a role" style={{ width: "auto" }}>
            <option value="all">Full brief</option>
            <option value="editor">Creative production</option>
            <option value="strategist">Creative strategy</option>
            <optgroup label="A specific role">
              {PRODUCTION_ROLES.filter((r) => r !== "editor" && r !== "strategist").map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABEL[r]}
                </option>
              ))}
            </optgroup>
          </select>
          <span style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>Same recommendations, different emphasis.</span>
        </label>
        {recs.length > 2 && (
          <div role="progressbar" aria-valuemin={0} aria-valuemax={recs.length} aria-valuenow={finished} aria-label="Tasks resolved or dismissed" style={{ height: 6, borderRadius: 3, background: "var(--ws-surface-header)", overflow: "hidden" }}>
            <div style={{ width: `${recs.length ? Math.round((finished / recs.length) * 100) : 0}%`, height: "100%", background: "var(--ws-success)" }} />
          </div>
        )}
        {finished > 0 && (
          <span style={{ fontSize: 12, color: "var(--ws-ink-45)", lineHeight: 1.45 }}>
            “Resolved” means someone marked it done. It isn&rsquo;t checked until a revised creative is uploaded and analysed.
          </span>
        )}
        {estimate && (
          <details style={{ fontSize: 13, color: "var(--ws-ink-60)" }}>
            <summary style={{ cursor: "pointer" }}>Modelled effect on readiness</summary>
            <p style={{ margin: "8px 0 0", lineHeight: 1.5 }}>
              If every open <i>scored</i> task were done and the creative analysed again, readiness would be around <b style={{ color: "var(--ws-ink)" }}>{estimate.estimate}</b> rather than {readiness}. A modelled estimate from the same scoring, counting each criterion once.
              It is not a revised score, it leaves out creative refinements, and it says nothing about advertising performance.
            </p>
          </details>
        )}
      </Card>

      {recs.map((rec, i) => (
        <RecommendationCard key={rec.id} rec={rec} index={i} status={statusOf(rec.id)} onStatus={(next) => change(rec.id, next)} frameUrl={frameUrl(rec.frameT)} canEdit={canEdit} onViewEvidence={onViewEvidence} view={role === "all" ? null : roleView(rec, role)} />
      ))}

      {(showHooks || showCta) && (
        <Card style={{ padding: 22, gap: 14 }}>
          <Mono className={s.cardLabel} style={{ fontSize: 11 }}>
            Messaging to test
          </Mono>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 24 }}>
            {showHooks && (
              <div style={{ flex: "1 1 280px", display: "flex", flexDirection: "column", gap: 8 }}>
                <span style={muted}>{format === "video" ? "Opening lines" : "Headlines"}</span>
                {hookLines.map((l) => (
                  <CopyLine key={l} text={l} />
                ))}
              </div>
            )}
            {showCta && (
              <div style={{ flex: "1 1 280px", display: "flex", flexDirection: "column", gap: 8 }}>
                <span style={muted}>Calls to action</span>
                {ctaLines.map((l) => (
                  <CopyLine key={l} text={l} />
                ))}
              </div>
            )}
          </div>
          {!showCta && ctaLines.length > 0 && <span style={{ ...muted, fontSize: 12 }}>Call-to-action suggestions appear when the campaign objective is Traffic, Lead generation, Sales or Retargeting.</span>}
        </Card>
      )}
      {upgrade && (
        <UpgradeCard
          upgradeTo={upgrade}
          title="Go beyond the highest-impact fix."
          body={`Signal ${upgrade} adds detailed creative revision briefs, alternative hooks and messaging, and call-to-action recommendations for every analysis you have already run.`}
        />
      )}
    </>
  );
}

// ---------------------------------------------------------------------
// Assessment: matrix across placements
// ---------------------------------------------------------------------

export function PlacementMatrix({ assessments }: { assessments: Assessment[] }) {
  const [onlyDifferences, setOnlyDifferences] = useState(false);
  if (assessments.length < 2) return null;
  const rows = placementMatrix(assessments, (p) => PLATFORM_LABEL[p]);
  const shown = onlyDifferences ? rows.filter((r) => r.differs) : rows;
  return (
    <Card style={{ padding: 22, gap: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <Mono className={s.cardLabel} style={{ fontSize: 11 }}>
          Placement comparison
        </Mono>
        <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13 }}>
          <input type="checkbox" checked={onlyDifferences} onChange={(e) => setOnlyDifferences(e.target.checked)} />
          Only show differences ({rows.filter((r) => r.differs).length})
        </label>
      </div>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr style={{ textAlign: "left", color: "var(--ws-ink-45)" }}>
              <th style={{ padding: "6px 8px 6px 0", fontWeight: 600 }}>Assessment</th>
              {assessments.map((a) => (
                <th key={a.platform} style={{ padding: "6px 8px", fontWeight: 600 }}>
                  {PLATFORM_LABEL[a.platform]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.kind + r.name} style={{ borderTop: "1px solid var(--ws-hairline)" }}>
                <td style={{ padding: "9px 8px 9px 0", fontWeight: r.differs ? 700 : 500 }}>
                  {r.name}
                  {r.kind === "technical" && <span style={{ ...muted, fontSize: 11 }}> · requirement</span>}
                </td>
                {r.cells.map((c) => (
                  <td key={c.platform} style={{ padding: "9px 8px" }}>
                    <StatusBadge tone={c.tone === "warn" ? "amber" : c.tone} unverified={c.word === "Unable to verify"}>
                      {c.word}
                    </StatusBadge>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------------
// Findings with filters
// ---------------------------------------------------------------------

export type FindingRow = {
  id: string;
  t: number | null;
  marker?: string;
  criterion: string;
  body: string;
  failure: boolean;
};

type Filter = "all" | "strengths" | "opportunities" | "technical";

export function FindingsList({
  findings,
  assessment,
  onSeek,
  activeT,
  sampledNote,
  onHover,
  frames,
  ratio = 9 / 16,
}: {
  findings: FindingRow[];
  assessment: Assessment;
  onSeek?: (t: number) => void;
  activeT?: number;
  sampledNote?: string;
  onHover?: (id: string | null) => void;
  // The sampled frames, so each finding can show the frame it was seen in, beside it.
  frames?: { t: number; url: string }[];
  ratio?: number;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [category, setCategory] = useState<Category | "all">("all");
  const categoryOf = (name: string) => catalogEntry(name)?.category ?? null;
  const techFails = assessment.technical.filter((t) => t.status === "fail");
  const shown = findings.filter((f) => {
    if (filter === "strengths" && f.failure) return false;
    if (filter === "opportunities" && !f.failure) return false;
    if (filter === "technical") return false;
    if (category !== "all" && categoryOf(f.criterion) !== category) return false;
    return true;
  });
  const present = CATEGORIES.filter((c) => findings.some((f) => categoryOf(f.criterion) === c));
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center" }}>
        <Segmented
          label="Filter findings"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: "All" },
            { value: "strengths", label: "Strengths" },
            { value: "opportunities", label: "To improve" },
            { value: "technical", label: `Technical${techFails.length ? ` (${techFails.length})` : ""}` },
          ]}
        />
        {present.length > 1 && filter !== "technical" && (
          <select className={s.input} value={category} onChange={(e) => setCategory(e.target.value as Category | "all")} aria-label="Category">
            <option value="all">All categories</option>
            {present.map((c) => (
              <option key={c} value={c}>
                {categoryLabel(c)}
              </option>
            ))}
          </select>
        )}
      </div>
      {sampledNote && <span style={{ ...muted, fontSize: 12 }}>{sampledNote}</span>}

      {filter === "technical" ? (
        techFails.length === 0 ? (
          <span style={muted}>No confirmed technical issues.</span>
        ) : (
          techFails.map((t) => (
            <Card key={t.name} style={{ padding: 14, gap: 4 }}>
              <span style={{ fontSize: 13, fontWeight: 700 }}>{displayName(t.name)}</span>
              <span style={muted}>{t.evidence}</span>
            </Card>
          ))
        )
      ) : shown.length === 0 ? (
        <span style={muted}>Nothing matches this filter.</span>
      ) : (
        shown.map((f, idx) => {
          // Findings at the same moment are one group, and only the group nearest
          // the current time is marked, so scrubbing never highlights several
          // unrelated cards as if each were separately selected.
          const times = [...new Set(shown.filter((x) => x.t !== null).map((x) => x.t as number))];
          const nearest = activeT === undefined || times.length === 0 ? null : times.reduce((c, x) => (Math.abs(x - activeT) < Math.abs(c - activeT) ? x : c));
          const active = f.t !== null && nearest !== null && f.t === nearest && Math.abs(f.t - (activeT as number)) <= 1;
          const clickable = f.t !== null && !!onSeek;
          const sameMoment = shown.filter((x) => x.t === f.t).length;
          const startsGroup = f.t !== null && (idx === 0 || shown[idx - 1].t !== f.t);
          return (
            <div key={f.id} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {startsGroup && sameMoment > 1 && (
                <Mono className={s.cardLabel} style={{ fontSize: 10 }}>
                  {formatClock(Math.floor(f.t as number))} · {sameMoment} findings
                </Mono>
              )}
            <button
              key={f.id}
              type="button"
              disabled={!clickable && !onHover}
              onClick={() => f.t !== null && onSeek?.(f.t)}
              onMouseEnter={() => onHover?.(f.id)}
              onMouseLeave={() => onHover?.(null)}
              style={{
                display: "flex",
                gap: 12,
                width: "100%",
                textAlign: "left",
                padding: "10px 12px",
                borderRadius: "var(--ws-radius)",
                border: `1px solid ${active ? "var(--ws-accent)" : "var(--ws-hairline)"}`,
                boxShadow: active ? "0 0 0 1px var(--ws-accent)" : "none",
                background: "var(--ws-surface)",
                color: "var(--ws-ink)",
                font: "inherit",
                cursor: clickable ? "pointer" : "default",
              }}
            >
              {(() => {
                const near = f.t !== null && frames && frames.length > 0 ? frames.reduce((c, x) => (Math.abs(x.t - (f.t as number)) < Math.abs(c.t - (f.t as number)) ? x : c)) : null;
                return near ? (
                  // eslint-disable-next-line @next/next/no-img-element -- a signed Supabase Storage URL, not a static asset next/image can optimize
                  <img src={near.url} alt={`Frame at ${formatClock(Math.floor(near.t))}`} loading="lazy" style={{ width: 46, aspectRatio: String(ratio), objectFit: "cover", borderRadius: 6, flex: "none", alignSelf: "flex-start" }} />
                ) : null;
              })()}
              <span style={{ display: "flex", flexDirection: "column", gap: 3, minWidth: 0 }}>
                <span style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <span className={cx(s.mono, s.tabular)} style={{ fontSize: 11, padding: "2px 6px", borderRadius: "var(--ws-radius-sm)", background: "var(--ws-surface-header)", color: "var(--ws-ink)" }}>
                    {f.t !== null ? formatClock(Math.floor(f.t)) : f.marker}
                  </span>
                  <span style={{ fontSize: 13, fontWeight: 700 }}>{displayName(f.criterion)}</span>
                  {/* A word as well as a colour: the state is never carried by colour alone. */}
                  <span style={{ fontSize: 11, fontWeight: 700, padding: "1px 7px", borderRadius: 999, border: `1px solid ${f.failure ? "var(--ws-warn)" : "var(--ws-hairline-strong)"}`, color: f.failure ? "var(--ws-warn)" : "var(--ws-ink-60)" }}>{f.failure ? "To improve" : "Strength"}</span>
                  {categoryOf(f.criterion) && <span style={{ fontSize: 11, color: "var(--ws-ink-45)" }}>{categoryLabel(categoryOf(f.criterion) as Category)}</span>}
                </span>
                <span style={{ fontSize: 12, color: "var(--ws-ink-60)", lineHeight: 1.4 }}>{f.body}</span>
              </span>
            </button>
            </div>
          );
        })
      )}
    </div>
  );
}

// ---------------------------------------------------------------------
// Methodology
// ---------------------------------------------------------------------

export function MethodologyTab({
  assessments,
  objective,
  methodologyVersion,
  platforms,
  format,
  sampledFrames,
  durationSeconds,
}: {
  assessments: Assessment[];
  objective: Objective;
  methodologyVersion: string;
  platforms: Platform[];
  format: Format;
  sampledFrames: number;
  durationSeconds?: number | null;
}) {
  const weights = OBJECTIVE_WEIGHTS[objective];
  const sources = new Map<string, string>();
  for (const a of assessments) for (const t of a.technical) for (const r of t.references) sources.set(r.url, r.label);
  const step = durationSeconds && sampledFrames > 1 ? durationSeconds / (sampledFrames - 1) : null;
  const kinds: [string, string][] = [
    ["Measured from the file", "Read by code from the complete file: dimensions, length, when the audio starts, and cuts counted by scene detection."],
    ["Read from sampled frames", "Observed by the AI in a sample of frames, not the whole video. Counts are given as “N of M sampled frames”."],
    ["AI judgement", "The AI's strategic assessment of the creative, such as tone and platform-native style."],
    ["Platform requirement", "A published requirement from the platform's own page, with its source linked. Only these can fail a technical check."],
    ["Best-practice guideline", "Our own guidance, built from platform advice and experience. Advice, not a rule."],
  ];
  const card = (title: string, children: React.ReactNode) => (
    <Card style={{ padding: 22, gap: 10 }}>
      <Mono className={s.cardLabel} style={{ fontSize: 11 }}>
        {title}
      </Mono>
      {children}
    </Card>
  );
  const p = (t: React.ReactNode) => <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55, color: "var(--ws-ink-60)" }}>{t}</p>;
  const reread = assessments.filter((a) => a.derivedReadiness !== undefined);
  return (
    <>
      {reread.length > 0 &&
        card(
          "Stored score and today’s reading",
          p(
            <>
              The score shown for each placement is the one stored when this creative was analysed (scoring method v{methodologyVersion}); scores are never silently recalculated.{" "}
              {reread.map((a) => `${PLATFORM_LABEL[a.platform]}: stored ${a.readiness}, and ${a.derivedReadiness} when the same stored evidence is read with today’s handling (for example a check that could not be verified is no longer counted as a failure)`).join("; ")}. The checks listed on the other tabs use today’s reading. Upload the original file as a revision to score it under the current method.
            </>
          )
        )}
      {card(
        "How readiness is scored",
        <>
          {p(
            <>
              Scoring method <b style={{ color: "var(--ws-ink)" }}>v{methodologyVersion}</b>. Readiness is {Math.round(STRATEGIC_WEIGHT * 100)}% strategic best practice (weighted for the campaign objective) and{" "}
              {Math.round(TECHNICAL_WEIGHT * 100)}% technical requirements met. It rates the creative against these criteria. It is not a prediction of advertising performance.
            </>
          )}
          {/* The weighting, drawn: how much of the score each side carries. */}
          <div role="img" aria-label={`Readiness is ${Math.round(STRATEGIC_WEIGHT * 100)} percent strategic and ${Math.round(TECHNICAL_WEIGHT * 100)} percent technical`} style={{ display: "flex", height: 28, borderRadius: 999, overflow: "hidden", fontSize: 12, fontWeight: 600 }}>
            <span style={{ flex: STRATEGIC_WEIGHT, background: "var(--ws-accent)", color: "#000", display: "flex", alignItems: "center", paddingLeft: 12 }}>Strategic {Math.round(STRATEGIC_WEIGHT * 100)}%</span>
            <span style={{ flex: TECHNICAL_WEIGHT, background: "var(--ws-surface-header)", display: "flex", alignItems: "center", paddingLeft: 10, whiteSpace: "nowrap" }}>Technical {Math.round(TECHNICAL_WEIGHT * 100)}%</span>
          </div>
          {/* What each placement's score actually used, from its own saved assessment: never an assumed split. */}
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={{ fontSize: 13, fontWeight: 700 }}>Applied to this analysis</span>
            <table style={{ borderCollapse: "collapse", fontSize: 13, width: "100%", maxWidth: 640 }}>
              <thead>
                <tr style={{ textAlign: "left", color: "var(--ws-ink-45)" }}>
                  <th style={{ padding: "4px 12px 4px 0", fontWeight: 500 }}>Placement</th>
                  <th style={{ padding: "4px 12px", fontWeight: 500 }}>Default</th>
                  <th style={{ padding: "4px 12px", fontWeight: 500 }}>Effective</th>
                  <th style={{ padding: "4px 0 4px 12px", fontWeight: 500 }}>Why</th>
                </tr>
              </thead>
              <tbody>
                {assessments.map((a) => {
                  const w = placementState(a).weighting;
                  return (
                    <tr key={a.platform} style={{ borderTop: "1px solid var(--ws-hairline)", verticalAlign: "top" }}>
                      <td style={{ padding: "8px 12px 8px 0", fontWeight: 600 }}>{PLATFORM_LABEL[a.platform]}</td>
                      <td style={{ padding: "8px 12px" }}>{w.default.strategic}% / {w.default.technical}%</td>
                      <td style={{ padding: "8px 12px", fontWeight: 600 }}>{w.effective.strategic}% / {w.effective.technical}%</td>
                      <td style={{ padding: "8px 0 8px 12px", color: "var(--ws-ink-60)" }}>{w.reason ?? "All applicable technical requirements were checked."}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <span style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>Strategic / technical. The effective weighting differs from the default only when no applicable technical requirement could be verified.</span>
          </div>
          {p("Technical requirements are objective and can pass or fail. Strategic results are judgement: Strong, Opportunity or Weak. A weak area is something to improve, not a blocker.")}
          <ul style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 6, fontSize: 14, lineHeight: 1.5, color: "var(--ws-ink-60)" }}>
            <li><b style={{ color: "var(--ws-ink)" }}>Unable to verify</b> and <b style={{ color: "var(--ws-ink)" }}>not applicable</b> checks are left out of the score on both sides. They are never counted as passed or failed. When no technical check can be confirmed, readiness is the strategic score alone.</li>
            <li><b style={{ color: "var(--ws-ink)" }}>Missing evidence</b> is reported as such. If something could not be measured from the file, the check says so instead of guessing.</li>
            <li><b style={{ color: "var(--ws-ink)" }}>Placements differ.</b> Each placement is assessed against its own requirements and guidance from the same analysis, so scores can differ between placements. The primary placement&rsquo;s result is the headline score.</li>
            <li><b style={{ color: "var(--ws-ink)" }}>Earlier analyses keep their score.</b> Each analysis records the method it was scored with, shown above, and is never recalculated when the method changes.</li>
          </ul>
        </>
      )}
      {card(
        `Campaign objective · ${objectiveLabel(objective)}`,
        <>
          {p("The objective changes how much each strategic area counts. It never changes a technical result.")}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {CATEGORIES.map((c) => (
              <Chip key={c} variant={weights[c] > 1 ? "accent" : weights[c] < 1 ? "outline" : "soft"}>
                {categoryLabel(c)} ×{weights[c]}
              </Chip>
            ))}
          </div>
        </>
      )}
      {versionAtLeast(methodologyVersion, CONTEXTUAL_SINCE) &&
        card(
          "How the creative's context changes the assessment",
          <>
            {p("Signal first reads what the creative is and how it is made, then decides which techniques are expected. Only the technique changes: the outcome (capturing attention, a clear message, a next step suited to the objective) is always assessed.")}
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.7, color: "var(--ws-ink-60)" }}>
              <li>A check that does not apply to this kind of creative is set aside with its reason. It carries no weight and asks for no change.</li>
              <li>An optional technique (a face, opening motion, platform-native styling) is not required when the creative reaches the same outcome another way. If no opening technique works, every one stays scored.</li>
              <li>A file with no sound is not asked for opening audio or dialogue captions. How clearly it communicates without sound is still assessed.</li>
              <li>A deliberate style, such as a measured edit in a testimonial, can be an opportunity but never a weakness on pace alone.</li>
              <li>Technical requirements never change with the creative: they are checked against published platform sources.</li>
              <li>An uncertain reading of the creative sets nothing aside. Weights come from fixed, versioned rules, never from the model.</li>
            </ul>
          </>
        )}
      {card(
        "Where each result comes from",
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {kinds.map(([k, v]) => (
            <div key={k} style={{ display: "flex", gap: 14 }}>
              <b style={{ width: 190, flex: "none", fontSize: 13 }}>{k}</b>
              <span style={{ fontSize: 13, lineHeight: 1.5, color: "var(--ws-ink-60)" }}>{v}</span>
            </div>
          ))}
        </div>
      )}
      {format === "video" &&
        card(
          "Sampling limits",
          p(
            <>
              The visual analysis is based on {sampledFrames} sampled frames
              {step ? `, about one every ${step.toFixed(1)} seconds` : ""}. Anything that happens between samples can be missed, and a finding about a frame is not a measurement of the whole video. {PROVENANCE_LABEL.measured} results do cover the whole file.
            </>
          )
        )}
      {card(
        "Platform requirements and sources",
        sources.size === 0 ? (
          p("No confirmed platform requirements apply to the selected placements, so technical checks are marked “Unable to verify”.")
        ) : (
          <>
            {p(`Checked against these official pages, read ${SPECS_VERIFIED_ON}. Where a platform doesn't publish a requirement, the result is “Unable to verify”, not a fail.`)}
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.7 }}>
              {[...sources].map(([url, label]) => (
                <li key={url}>
                  <a href={url} target="_blank" rel="noopener noreferrer" style={{ color: "var(--ws-accent)" }}>
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </>
        )
      )}
      <Mono className={s.cardLabel} style={{ fontSize: 11 }}>
        Platform guidance
      </Mono>
      {platforms.map((pl) => (
        <PracticesSection key={pl} platform={pl} format={format} />
      ))}
    </>
  );
}
