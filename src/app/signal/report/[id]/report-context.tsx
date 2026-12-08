"use client";

import { Card, Chip } from "@/components/app/ui";
import type { CreativeContext } from "@/lib/signal/applicability";
import { adaptationNote, contextRows, setAsideCriteria } from "@/lib/signal/context-summary";

type Strategic = { name: string; status: string; applicability?: "optional"; evidence: string }[];

// How Signal read the creative, from the saved analysis. Compact and honest: a dimension it didn't read isn't shown, an
// inference is labelled as one, and a person's correction is labelled as theirs.
export function CreativeContextCard({ context, objective, strategic }: { context: CreativeContext | null; objective: string | null; strategic: Strategic }) {
  const { rows, confidence } = contextRows(context, objective);
  if (rows.length === 0) return null;
  const note = adaptationNote(strategic);
  return (
    <Card style={{ padding: 16, gap: 10 }} as="section">
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>Creative context</h3>
        {confidence === "low" && <span style={{ fontSize: 12, color: "var(--ws-ink-60)" }}>Low confidence: nothing has been set aside because of this reading</span>}
      </div>
      <dl style={{ margin: 0, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "10px 20px" }}>
        {rows.map((r) => (
          <div key={r.label} style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
            <dt style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>
              {r.label}
              {r.label !== "Objective" && <span> · {r.how === "confirmed" ? "confirmed" : "inferred"}</span>}
            </dt>
            <dd style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>{r.value}</dd>
          </div>
        ))}
      </dl>
      {note && <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: "var(--ws-ink-60)", maxWidth: 720 }}>{note}</p>}
    </Card>
  );
}

// Why a check was not scored, one line each, kept closed until asked for: the overview is not the place for every exclusion.
export function SetAsideCriteria({ strategic }: { strategic: Strategic }) {
  const set = setAsideCriteria(strategic);
  if (set.length === 0) return null;
  return (
    <details style={{ border: "1px solid var(--ws-hairline)", borderRadius: "var(--ws-radius-sm)", padding: "10px 14px" }}>
      <summary style={{ cursor: "pointer", fontSize: 14, fontWeight: 600 }}>
        Not scored for this creative ({set.length})
      </summary>
      <ul style={{ listStyle: "none", margin: "10px 0 0", padding: 0, display: "flex", flexDirection: "column", gap: 10 }}>
        {set.map((s) => (
          <li key={s.name} style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ fontSize: 14, fontWeight: 600 }}>{s.label}</span>
              <Chip variant="outline">{s.kind === "optional" ? "Optional technique" : "Not applicable"}</Chip>
            </span>
            <span style={{ fontSize: 13, lineHeight: 1.45, color: "var(--ws-ink-60)" }}>{s.reason}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}

// Different concepts to try as separate versions. Hypotheses, not corrections: nothing here lowers the score.
export function TestIdeasCard({ ideas }: { ideas: string[] }) {
  if (ideas.length === 0) return null;
  return (
    <Card style={{ padding: 16, gap: 8 }} as="section">
      <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>Alternative concepts to test</h3>
      <p style={{ margin: 0, fontSize: 13, color: "var(--ws-ink-60)", lineHeight: 1.45 }}>These would change the creative’s approach, so they are ideas for separate versions, not fixes. They do not affect this creative’s readiness.</p>
      <ul style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 6, fontSize: 14, lineHeight: 1.5 }}>
        {ideas.map((i) => (
          <li key={i}>{i}</li>
        ))}
      </ul>
    </Card>
  );
}
