"use client";

import { PLATFORM_LABEL, isPlacementCriterion, type Format } from "../../data";
import { countChips, type ReportCounts } from "../../presentation";
import {
  CATEGORIES,
  PROVENANCE_LABEL,
  STRATEGIC_LABEL,
  METHODOLOGY_VERSION,
  objectiveLabel,
  type Assessment,
  type ExecSummary,
  type StrategicResult,
  type StrategicStatus,
  type TechnicalResult,
  type TechnicalStatus,
} from "../../methodology";
import { Card, Chip, Mono, StatusBadge, appStyles as s, type StatusTone } from "@/components/app/ui";
import { PRACTICES_READ_ON, practicesFor } from "../../practices";
import { categoryLabel, displayName, technicalSummary, STRAT_WORD, TECH_WORD } from "../../presentation";


const TECH_TONE: Record<TechnicalStatus, StatusTone> = { pass: "good", fail: "bad", na: "neutral", unverified: "neutral" };
const STRAT_TONE: Record<StrategicStatus, StatusTone> = { strong: "good", opportunity: "amber", weak: "bad", na: "neutral", unverified: "neutral" };


const muted = { fontSize: 13, color: "var(--ws-ink-45)", lineHeight: 1.45 } as const;

// The first thing on every report: where the creative stands and what to do
// about it, in a form a client can read in half a minute. The detail below it
// is unchanged.
export function ExecutiveSummary({ exec, objectiveName, compact, counts }: { exec: ExecSummary; objectiveName?: string; compact?: boolean; counts?: ReportCounts }) {
  const legacy = exec.methodologyVersion !== METHODOLOGY_VERSION;
  return (
    <Card style={{ padding: 24, gap: 18 }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
        <Mono className={s.cardLabel} style={{ fontSize: 11 }}>
          Executive summary
        </Mono>
        <Chip variant="outline">{objectiveName ?? objectiveLabel(exec.objective)}</Chip>
        <Chip variant="outline" title="The scoring method this report was produced with">
          Method v{exec.methodologyVersion}
        </Chip>
      </div>

      {compact ? (
        <p style={{ margin: 0, fontSize: 16, lineHeight: 1.55 }}>{exec.assessment}</p>
      ) : (
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: 14 }}>
        <span className={s.disp} style={{ fontSize: 56, letterSpacing: "-0.05em", lineHeight: 0.9 }} aria-label={`Readiness ${exec.readiness} out of 100`}>
          {exec.readiness}
        </span>
        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <span style={{ fontSize: 18, fontWeight: 700 }}>{exec.provisional ? `Provisional · ${exec.tier}` : exec.tier}</span>
          <Mono className={s.cardLabel} style={{ fontSize: 9 }}>
            Readiness · out of 100
          </Mono>
        </div>
        <span style={{ flex: "1 1 320px", fontSize: 15, lineHeight: 1.5, color: "var(--ws-ink)" }}>{exec.assessment}</span>
      </div>
      )}
      {exec.evidenceNote && (
        <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: "var(--ws-ink-60)" }}>
          <b style={{ color: "var(--ws-ink)" }}>Limited evidence.</b> {exec.evidenceNote}
        </p>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 18 }}>
        <SummaryList title="What's working" empty="Nothing stands out yet." items={exec.strengths} />
        <SummaryList title="Priority improvements" empty="No improvements needed." items={exec.priorities} />
        {!compact && (
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <Mono className={s.cardLabel} style={{ fontSize: 10 }}>
              Highest-impact change
            </Mono>
            <span style={{ fontSize: 15, fontWeight: 700, lineHeight: 1.35 }}>{exec.highestImpact}</span>
          </div>
        )}
      </div>

      {!compact && (
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {counts ? (
          // The same counts, in the same words, as the report's overview.
          countChips(counts).map((c) => (
            <Chip key={c.text} variant={c.tone === "fail" ? "fail" : "outline"}>
              {c.text}
            </Chip>
          ))
        ) : (
          <>
            <Chip variant={exec.criticalIssues > 0 ? "fail" : "soft"}>
              {exec.criticalIssues} confirmed technical issue{exec.criticalIssues === 1 ? "" : "s"}
            </Chip>
            {exec.unverified > 0 && (
              <Chip variant="outline" title="Checks that could not be confirmed against an official source">
                {exec.unverified} unable to verify
              </Chip>
            )}
          </>
        )}
      </div>
      )}
      {legacy && (
        <span style={{ ...muted, fontSize: 12 }}>
          Analysed under an earlier method (v{exec.methodologyVersion}), so the score is kept as it was. Re-analyse to score it under v{METHODOLOGY_VERSION}.
        </span>
      )}
    </Card>
  );
}

function SummaryList({ title, items, empty }: { title: string; items: { name: string; detail: string }[]; empty: string }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <Mono className={s.cardLabel} style={{ fontSize: 10 }}>
        {title}
      </Mono>
      {items.length === 0 ? (
        <span style={muted}>{empty}</span>
      ) : (
        items.map((i) => (
          <div key={i.name} style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <span style={{ fontSize: 14, fontWeight: 600 }}>{i.name}</span>
            <span style={muted}>{i.detail}</span>
          </div>
        ))
      )}
    </div>
  );
}

// Facts: measured from the file and checked against what the platform
// publishes. Only a requirement confirmed on an official page can fail.
export function TechnicalSection({ results, platform }: { results: TechnicalResult[]; platform: keyof typeof PLATFORM_LABEL }) {
  return (
    <details open={results.some((r) => r.status === "fail")} style={{ background: "var(--ws-surface)", border: "1px solid var(--ws-hairline)", borderRadius: "var(--ws-radius)", padding: "18px 22px" }}>
      <summary style={{ cursor: "pointer", listStyle: "none", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
        <Mono style={{ fontSize: 11 }}>Technical requirements · {PLATFORM_LABEL[platform]}</Mono>
        <span style={{ ...muted, display: "inline-flex", gap: 12, alignItems: "baseline" }}>
          {technicalSummary({ technical: results } as never).text}
          <span aria-hidden="true" style={{ fontSize: 13, color: "var(--ws-ink-45)" }}>Show</span>
        </span>
      </summary>
      <p style={{ ...muted, margin: "8px 0 0" }}>Measured from the file and checked against {PLATFORM_LABEL[platform]}&rsquo;s published requirements. These are facts, not advice.</p>
      <div style={{ marginTop: 6 }}>
        {results.map((r) => (
          <div key={r.name} style={{ display: "flex", gap: 14, padding: "13px 0", borderTop: "1px solid var(--ws-hairline)" }}>
            <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 3, minWidth: 0 }}>
              <span style={{ fontSize: 14, fontWeight: 600 }}>{displayName(r.name)}</span>
              <span style={muted}>{r.evidence}</span>
              {r.references.length > 0 && (
                <span style={{ ...muted, fontSize: 12 }}>
                  Source:{" "}
                  {r.references.map((ref, i) => (
                    <span key={ref.url}>
                      {i > 0 && ", "}
                      <a href={ref.url} target="_blank" rel="noopener noreferrer" style={{ color: "var(--ws-accent)" }}>
                        {ref.label}
                      </a>
                    </span>
                  ))}
                  {r.verifiedOn ? ` · checked ${r.verifiedOn}` : ""}
                </span>
              )}
            </div>
            <StatusBadge tone={TECH_TONE[r.status]} unverified={r.status === "unverified"}>{TECH_WORD[r.status]}</StatusBadge>
          </div>
        ))}
      </div>
    </details>
  );
}

// Judgement: how likely the creative is to do its job, grouped by what it's
// about. Never a failure, only Strong, Opportunity or Weak, with where each
// answer came from.
export function StrategicSection({ results }: { results: StrategicResult[] }) {
  if (results.length === 0) return null;
  const strong = results.filter((r) => r.status === "strong").length;
  const groups = CATEGORIES.map((category) => ({ category, items: results.filter((r) => r.category === category) })).filter((g) => g.items.length > 0);
  return (
    <div style={{ background: "var(--ws-surface)", border: "1px solid var(--ws-hairline)", borderRadius: "var(--ws-radius)", padding: "18px 22px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
        <Mono style={{ fontSize: 11 }}>Strategic best practices</Mono>
        <span style={muted}>
          {strong} / {results.length} strong
        </span>
      </div>
      <p style={{ ...muted, margin: "8px 0 8px" }}>Judgement against what tends to work, not rules. A weak area is something to improve, not a blocker.</p>
      {groups.map((g) => {
        const gaps = g.items.filter((r) => r.status === "weak" || r.status === "opportunity").length;
        return (
          <details key={g.category} open={gaps > 0} style={{ borderTop: "1px solid var(--ws-hairline)", padding: "10px 0" }}>
            <summary style={{ cursor: "pointer", listStyle: "none", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
              <span style={{ fontSize: 14, fontWeight: 700 }}>{categoryLabel(g.category)}</span>
              <span style={muted}>{gaps === 0 ? "All strong" : `${gaps} to improve`}</span>
            </summary>
            {g.items.map((r) => (
              <details key={r.name} style={{ padding: "8px 0 4px" }}>
                <summary style={{ cursor: "pointer", listStyle: "none", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                  <span style={{ fontSize: 14, fontWeight: 600 }}>
                    {displayName(r.name)}
                  </span>
                  <StatusBadge tone={STRAT_TONE[r.status]} unverified={r.status === "unverified"}>{STRAT_WORD[r.status]}</StatusBadge>
                </summary>
                <div style={{ display: "flex", flexDirection: "column", gap: 3, padding: "6px 0 4px 0" }}>
                  <span style={muted}>{r.evidence}</span>
                  <span style={{ ...muted, fontSize: 12 }}>{PROVENANCE_LABEL[r.source]}</span>
                </div>
              </details>
            ))}
          </details>
        );
      })}
    </div>
  );
}

// One row per placement: how each did on its own, side by side, plus what
// every placement shares. Only drawn when there is more than one placement.
export function PlatformOverview({ assessments, format }: { assessments: Assessment[]; format: Format }) {
  if (assessments.length < 2) return null;
  const primary = assessments[0];
  // Gaps that don't depend on the placement follow the ad everywhere.
  const shared = primary.strategic.filter((r) => (r.status === "weak" || r.status === "opportunity") && !isPlacementCriterion(r.name)).slice(0, 4);
  return (
    <Card style={{ padding: 22, gap: 14 }}>
      <Mono className={s.cardLabel} style={{ fontSize: 11 }}>
        Placements · assessed independently
      </Mono>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr style={{ textAlign: "left", color: "var(--ws-ink-45)" }}>
              <th style={{ padding: "6px 8px 6px 0", fontWeight: 600 }}>Placement</th>
              <th style={{ padding: "6px 8px", fontWeight: 600 }}>Readiness</th>
              <th style={{ padding: "6px 8px", fontWeight: 600 }}>Technical</th>
              <th style={{ padding: "6px 8px", fontWeight: 600 }}>Weak areas</th>
              <th style={{ padding: "6px 0 6px 8px", fontWeight: 600 }}>Opportunities</th>
            </tr>
          </thead>
          <tbody>
            {assessments.map((a) => {
              const weak = a.strategic.filter((r) => r.status === "weak").length;
              const opps = a.strategic.filter((r) => r.status === "opportunity").length;
              return (
                <tr key={a.platform} style={{ borderTop: "1px solid var(--ws-hairline)" }}>
                  <td style={{ padding: "10px 8px 10px 0", fontWeight: 600 }}>{PLATFORM_LABEL[a.platform]}</td>
                  <td style={{ padding: "10px 8px" }}>{a.readiness}</td>
                  <td style={{ padding: "10px 8px", color: "var(--ws-ink-60)" }}>
                    {technicalSummary(a).text}
                  </td>
                  <td style={{ padding: "10px 8px" }}>{weak}</td>
                  <td style={{ padding: "10px 0 10px 8px" }}>{opps}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {shared.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <Mono className={s.cardLabel} style={{ fontSize: 10 }}>
            Shared by every placement · fix once
          </Mono>
          {shared.map((r) => (
            <span key={r.name} style={{ fontSize: 13, lineHeight: 1.45 }}>
              <b>{displayName(r.name)}</b> <span style={{ color: "var(--ws-ink-45)" }}>· {STRATEGIC_LABEL[r.status]}</span>
            </span>
          ))}
        </div>
      )}
      <span style={{ ...muted, fontSize: 12 }}>
        Platform-specific changes for each {format === "video" ? "placement" : "placement"} are listed under Placement readiness below. Technical requirements are only checked where the platform publishes them.
      </span>
    </Card>
  );
}

// What the platform itself advises for this placement (linked to its page),
// then Signal's own guidance, labelled as advice and not a rule.
export function PracticesSection({ platform, format }: { platform: keyof typeof PLATFORM_LABEL; format: Format }) {
  const { official, signal } = practicesFor(platform, format);
  const row = (p: (typeof official)[number], i: number) => (
    <div key={`${p.topic}-${i}`} style={{ display: "flex", gap: 14, padding: "11px 0", borderTop: "1px solid var(--ws-hairline)" }}>
      <Mono className={s.cardLabel} style={{ fontSize: 9, width: 96, flex: "none", paddingTop: 3 }}>
        {p.topic}
      </Mono>
      <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
        <span style={{ fontSize: 13, lineHeight: 1.45 }}>{p.advice}</span>
        {p.source && (
          <a href={p.source.url} target="_blank" rel="noopener noreferrer" style={{ fontSize: 12, color: "var(--ws-accent)" }}>
            {p.source.label}
          </a>
        )}
      </div>
    </div>
  );
  return (
    <details style={{ background: "var(--ws-surface)", border: "1px solid var(--ws-hairline)", borderRadius: "var(--ws-radius)", padding: "18px 22px" }}>
      <summary style={{ cursor: "pointer", listStyle: "none", display: "flex", justifyContent: "space-between", gap: 12 }}>
        <Mono style={{ fontSize: 11 }}>Best practices · {PLATFORM_LABEL[platform]}</Mono>
        <span style={muted}>{official.length} from the platform</span>
      </summary>
      <Mono className={s.cardLabel} style={{ fontSize: 10, display: "block", marginTop: 14 }}>
        From {PLATFORM_LABEL[platform]} · read {PRACTICES_READ_ON}
      </Mono>
      {official.length === 0 ? (
        <p style={{ ...muted, margin: "6px 0 0" }}>{PLATFORM_LABEL[platform]} doesn&rsquo;t publish creative guidance Signal could read, so nothing is claimed for it here.</p>
      ) : (
        official.map(row)
      )}
      <Mono className={s.cardLabel} style={{ fontSize: 10, display: "block", marginTop: 16 }}>
        Further guidance · advice, not a platform rule
      </Mono>
      {signal.map(row)}
    </details>
  );
}
