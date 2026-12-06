"use client";

import { PLATFORM_LABEL, isPlacementCriterion, type Format } from "../../data";
import {
  CATEGORIES,
  PROVENANCE_LABEL,
  STRATEGIC_LABEL,
  TECHNICAL_LABEL,
  METHODOLOGY_VERSION,
  objectiveLabel,
  type Assessment,
  type ExecSummary,
  type StrategicResult,
  type StrategicStatus,
  type TechnicalResult,
  type TechnicalStatus,
} from "../../methodology";
import { Card, Chip, Mono, appStyles as s } from "@/components/app/ui";
import { PRACTICES_READ_ON, practicesFor } from "../../practices";

type ChipTone = "soft" | "fail" | "outline" | "paper";

const TECH_TONE: Record<TechnicalStatus, ChipTone> = { pass: "soft", fail: "fail", na: "outline", unverified: "outline" };
const STRAT_TONE: Record<StrategicStatus, ChipTone> = { strong: "soft", opportunity: "outline", weak: "fail", na: "outline", unverified: "outline" };

const TECH_MARK: Record<TechnicalStatus, string> = { pass: "✓", fail: "✕", na: "–", unverified: "?" };
const STRAT_MARK: Record<StrategicStatus, string> = { strong: "✓", opportunity: "△", weak: "✕", na: "–", unverified: "?" };

const muted = { fontSize: 13, color: "var(--ws-ink-45)", lineHeight: 1.45 } as const;

// The first thing on every report: where the creative stands and what to do
// about it, in a form a client can read in half a minute. The detail below it
// is unchanged.
export function ExecutiveSummary({ exec, objectiveName }: { exec: ExecSummary; objectiveName?: string }) {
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

      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: 14 }}>
        <span className={s.disp} style={{ fontSize: 56, letterSpacing: "-0.05em", lineHeight: 0.9 }} aria-label={`Readiness ${exec.readiness} out of 100`}>
          {exec.readiness}
        </span>
        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <span style={{ fontSize: 18, fontWeight: 700 }}>{exec.tier}</span>
          <Mono className={s.cardLabel} style={{ fontSize: 9 }}>
            Readiness · out of 100
          </Mono>
        </div>
        <span style={{ flex: "1 1 320px", fontSize: 15, lineHeight: 1.5, color: "var(--ws-ink)" }}>{exec.assessment}</span>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 18 }}>
        <SummaryList title="What's working" empty="Nothing stands out yet." items={exec.strengths} />
        <SummaryList title="Priority improvements" empty="No improvements needed." items={exec.priorities} />
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <Mono className={s.cardLabel} style={{ fontSize: 10 }}>
            Highest-impact change
          </Mono>
          <span style={{ fontSize: 15, fontWeight: 700, lineHeight: 1.35 }}>{exec.highestImpact}</span>
        </div>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <Chip variant={exec.criticalIssues > 0 ? "fail" : "soft"}>
          {exec.criticalIssues} critical issue{exec.criticalIssues === 1 ? "" : "s"}
        </Chip>
        <Chip variant="outline">
          {exec.opportunities} opportunit{exec.opportunities === 1 ? "y" : "ies"}
        </Chip>
        {exec.unverified > 0 && (
          <Chip variant="outline" title="Checks that could not be confirmed against an official source">
            {exec.unverified} unable to verify
          </Chip>
        )}
      </div>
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
  const passing = results.filter((r) => r.status === "pass").length;
  const evaluated = results.filter((r) => r.status === "pass" || r.status === "fail").length;
  return (
    <details open style={{ background: "var(--ws-surface)", border: "1px solid var(--ws-hairline)", borderRadius: 20, padding: "18px 22px" }}>
      <summary style={{ cursor: "pointer", listStyle: "none", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
        <Mono style={{ fontSize: 11 }}>Technical requirements · {PLATFORM_LABEL[platform]}</Mono>
        <span style={muted}>{evaluated === 0 ? "None could be verified" : `${passing} / ${evaluated} met`}</span>
      </summary>
      <p style={{ ...muted, margin: "8px 0 0" }}>Measured from the file and checked against {PLATFORM_LABEL[platform]}&rsquo;s published requirements. These are facts, not advice.</p>
      <div style={{ marginTop: 6 }}>
        {results.map((r) => (
          <div key={r.name} style={{ display: "flex", gap: 14, padding: "13px 0", borderTop: "1px solid var(--ws-hairline)" }}>
            <span style={{ fontSize: 15, width: 18, textAlign: "center" }} aria-hidden="true">
              {TECH_MARK[r.status]}
            </span>
            <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 3, minWidth: 0 }}>
              <span style={{ fontSize: 14, fontWeight: 600 }}>{r.name}</span>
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
            <Chip variant={TECH_TONE[r.status]}>{TECHNICAL_LABEL[r.status]}</Chip>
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
    <details open style={{ background: "var(--ws-surface)", border: "1px solid var(--ws-hairline)", borderRadius: 20, padding: "18px 22px" }}>
      <summary style={{ cursor: "pointer", listStyle: "none", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
        <Mono style={{ fontSize: 11 }}>Strategic best practices</Mono>
        <span style={muted}>
          {strong} / {results.length} strong
        </span>
      </summary>
      <p style={{ ...muted, margin: "8px 0 0" }}>Judgement against what tends to work, not rules. Each result says whether it was measured, read from sampled frames, or judged.</p>
      {groups.map((g) => (
        <div key={g.category} style={{ marginTop: 14 }}>
          <Mono className={s.cardLabel} style={{ fontSize: 10 }}>
            {g.category}
          </Mono>
          {g.items.map((r) => (
            <div key={r.name} style={{ display: "flex", gap: 14, padding: "13px 0", borderTop: "1px solid var(--ws-hairline)" }}>
              <span style={{ fontSize: 15, width: 18, textAlign: "center" }} aria-hidden="true">
                {STRAT_MARK[r.status]}
              </span>
              <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 3, minWidth: 0 }}>
                <span style={{ fontSize: 14, fontWeight: 600 }}>{r.name}</span>
                <span style={muted}>{r.evidence}</span>
                <span style={{ ...muted, fontSize: 12 }}>{PROVENANCE_LABEL[r.source]}</span>
              </div>
              <Chip variant={STRAT_TONE[r.status]}>{STRATEGIC_LABEL[r.status]}</Chip>
            </div>
          ))}
        </div>
      ))}
    </details>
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
              <th style={{ padding: "6px 8px", fontWeight: 600 }}>Critical</th>
              <th style={{ padding: "6px 0 6px 8px", fontWeight: 600 }}>Opportunities</th>
            </tr>
          </thead>
          <tbody>
            {assessments.map((a) => {
              const fails = a.technical.filter((t) => t.status === "fail").length;
              const verified = a.technical.filter((t) => t.status === "pass" || t.status === "fail").length;
              const critical = fails + a.strategic.filter((r) => r.status === "weak").length;
              const opps = a.strategic.filter((r) => r.status === "opportunity").length;
              return (
                <tr key={a.platform} style={{ borderTop: "1px solid var(--ws-hairline)" }}>
                  <td style={{ padding: "10px 8px 10px 0", fontWeight: 600 }}>{PLATFORM_LABEL[a.platform]}</td>
                  <td style={{ padding: "10px 8px" }}>{a.readiness}</td>
                  <td style={{ padding: "10px 8px", color: "var(--ws-ink-60)" }}>
                    {verified === 0 ? "Unable to verify" : fails === 0 ? "All met" : `${fails} not met`}
                  </td>
                  <td style={{ padding: "10px 8px", color: critical > 0 ? "var(--ws-warn)" : undefined }}>{critical}</td>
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
              <b>{r.name}</b> <span style={{ color: "var(--ws-ink-45)" }}>· {STRATEGIC_LABEL[r.status]}</span>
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
    <details style={{ background: "var(--ws-surface)", border: "1px solid var(--ws-hairline)", borderRadius: 20, padding: "18px 22px" }}>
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
