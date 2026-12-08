"use client";

import { useState } from "react";
import { Chip } from "@/components/app/ui";
import { PLATFORM_LABEL } from "../../data";
import { PROVENANCE_LABEL, readinessTier, type Assessment, type StrategicResult } from "../../methodology";
import { categoryLabel, displayName, STRAT_WORD, readinessTone } from "../../presentation";
import { placementState, TECH_STATUS_LABEL } from "@/lib/signal/placement-state";

const TONE = { good: "var(--ws-success)", amber: "var(--ws-amber)", bad: "var(--ws-error)" } as const;
const muted = { fontSize: 13, color: "var(--ws-ink-60)", lineHeight: 1.5 } as const;

// The top of the Score breakdown: this placement's score, what stands behind it technically, and what the score is made of. All of
// it is the selected placement's own saved assessment, and it says which placement that is.
export function PlacementScoreHeader({ assessment, isPrimary }: { assessment: Assessment; isPrimary: boolean }) {
  const st = placementState(assessment);
  const tone = readinessTone(st.readiness);
  const t = st.technical;
  return (
    <section aria-label="Selected placement" style={{ display: "flex", flexWrap: "wrap", gap: "16px 40px", alignItems: "flex-start", padding: "4px 0 8px" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: "var(--ws-ink-60)" }}>
          {PLATFORM_LABEL[assessment.platform]} · {isPrimary ? "primary placement" : "selected placement"}
        </span>
        <span style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
          <span style={{ fontSize: 48, fontWeight: 800, lineHeight: 1, letterSpacing: "-0.03em", fontVariantNumeric: "tabular-nums" }}>{st.readiness}</span>
          <span style={{ fontSize: 15, fontWeight: 700, color: TONE[tone] }}>{readinessTier(st.readiness)}</span>
        </span>
      </div>
      <dl style={{ margin: 0, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: "10px 28px", flex: "1 1 420px" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <dt style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>Technical verification</dt>
          <dd style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>{TECH_STATUS_LABEL[t.status]}</dd>
          <dd style={{ margin: 0, ...muted, fontSize: 12 }}>
            {t.applicable === 0 ? "No requirements apply." : `${t.verified} of ${t.applicable} verified · ${t.met} met · ${t.failed} not met · ${t.unverified} unable to verify`}
          </dd>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <dt style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>Strategic checks</dt>
          <dd style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>
            {st.strategic.strong} strong · {st.strategic.opportunity} opportunity · {st.strategic.weak} weak
          </dd>
          <dd style={{ margin: 0, ...muted, fontSize: 12 }}>
            {st.strategic.unverified} unable to verify · {st.strategic.setAside} not scored for this creative
          </dd>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <dt style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>How this score was weighted</dt>
          <dd style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>
            {st.weighting.effective.strategic}% strategic · {st.weighting.effective.technical}% technical
          </dd>
          <dd style={{ margin: 0, ...muted, fontSize: 12 }}>{st.weighting.reason ?? `The standard ${st.weighting.default.strategic}/${st.weighting.default.technical} weighting.`}</dd>
        </div>
      </dl>
      {st.technical.basis.note && <p style={{ margin: 0, ...muted, flexBasis: "100%" }}>{st.technical.basis.note}</p>}
    </section>
  );
}

type FilterId = "improve" | "strong" | "unverified" | "na" | "all";
const FILTERS: { id: FilterId; label: string; keep: (r: StrategicResult) => boolean }[] = [
  { id: "improve", label: "Needs improvement", keep: (r) => r.status === "weak" || r.status === "opportunity" },
  { id: "strong", label: "Strong", keep: (r) => r.status === "strong" },
  { id: "unverified", label: "Unable to verify", keep: (r) => r.status === "unverified" },
  { id: "na", label: "Not applicable", keep: (r) => r.status === "na" },
  { id: "all", label: "All", keep: () => true },
];

const STATUS_VARIANT = { weak: "fail", opportunity: "outline", strong: "soft", na: "outline", unverified: "outline" } as const;

// Every strategic result for the selected placement, filtered. Opens on what needs improving (or on everything when nothing does),
// each row complete on its own: the result, the evidence, where it came from. No accordions to open to understand one result.
export function CriteriaBreakdown({ results }: { results: StrategicResult[] }) {
  const counts = Object.fromEntries(FILTERS.map((f) => [f.id, results.filter(f.keep).length])) as Record<FilterId, number>;
  const [filter, setFilter] = useState<FilterId>(counts.improve > 0 ? "improve" : "all");
  const active = FILTERS.find((f) => f.id === filter) ?? FILTERS[0];
  // Weakest first, then by weight, so what matters most reads first.
  const rank = { weak: 0, opportunity: 1, unverified: 2, strong: 3, na: 4 } as const;
  const shown = results.filter(active.keep).sort((a, b) => rank[a.status] - rank[b.status] || b.weight - a.weight);
  return (
    <section aria-label="Strategic best practices" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Strategic best practices</h3>
      <div role="group" aria-label="Filter the checks" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {FILTERS.map((f) => (
          <button key={f.id} type="button" onClick={() => setFilter(f.id)} aria-pressed={filter === f.id} disabled={counts[f.id] === 0 && f.id !== "all"} style={{ cursor: "pointer", font: "inherit", fontSize: 13, padding: "5px 12px", borderRadius: 999, border: `1px solid ${filter === f.id ? "var(--ws-accent)" : "var(--ws-hairline)"}`, background: filter === f.id ? "var(--ws-accent-tint)" : "transparent", color: "var(--ws-ink)", opacity: counts[f.id] === 0 && f.id !== "all" ? 0.45 : 1 }}>
            {f.label} · {counts[f.id]}
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <span style={muted}>Nothing in this view.</span>
      ) : (
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column" }}>
          {shown.map((r) => (
            <li key={r.name} style={{ display: "flex", flexDirection: "column", gap: 3, padding: "12px 0", borderTop: "1px solid var(--ws-hairline)" }}>
              <span style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <span style={{ fontSize: 15, fontWeight: 600 }}>{displayName(r.name)}</span>
                <Chip variant={STATUS_VARIANT[r.status]}>{r.applicability === "optional" ? "Optional technique" : STRAT_WORD[r.status]}</Chip>
                <span style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>{categoryLabel(r.category)} · {PROVENANCE_LABEL[r.source]}</span>
              </span>
              <span style={{ ...muted, maxWidth: 760 }}>{r.evidence}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
