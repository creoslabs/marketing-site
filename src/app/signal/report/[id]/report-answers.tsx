import { Card, Mono, appStyles as s } from "@/components/app/ui";
import { Icon } from "@/components/app/icons";
import { formatTime } from "./report-parts";
import type { ReportAnswers } from "@/lib/signal/report-answers";

const TONE = { blocked: "var(--ws-error)", not_ready: "var(--ws-amber)", close: "var(--ws-amber)", provisional: "var(--ws-neutral)", ready: "var(--ws-success)" } as const;

// The three questions, answered before anything else on the report. All of it restates results shown elsewhere.
export function ReportAnswersCard({ answers, onOpenRecommendations }: { answers: ReportAnswers; onOpenRecommendations: () => void }) {
  const { ready, improve, change } = answers;
  return (
    <Card style={{ padding: 20, gap: 18 }}>
      <div style={{ display: "grid", gap: 22, gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))" }}>
        <section aria-label="Is this creative ready to test?" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <Mono className={s.cardLabel}>Is it ready to test?</Mono>
          <span style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 16, fontWeight: 700, lineHeight: 1.35, color: TONE[ready.verdict] }}>
            <Icon name={ready.verdict === "ready" ? "check" : ready.verdict === "blocked" ? "cross" : "alert"} size={16} style={{ marginTop: 3 }} />
            {ready.headline}
          </span>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.55, color: "var(--ws-ink-60)" }}>
            {ready.detail.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        </section>
        <section aria-label="What needs improvement?" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <Mono className={s.cardLabel}>What needs improvement?</Mono>
          {improve.length === 0 ? (
            <span style={{ fontSize: 14, color: "var(--ws-ink-60)" }}>Nothing to improve: every check this creative was assessed against is met.</span>
          ) : (
            improve.map((i) => (
              <div key={i.name} style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                <span style={{ fontSize: 14, fontWeight: 600 }}>{i.name}</span>
                <span style={{ fontSize: 13, color: "var(--ws-ink-60)", lineHeight: 1.45 }}>{i.detail}</span>
              </div>
            ))
          )}
        </section>
        <section aria-label="What should the creative team change?" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <Mono className={s.cardLabel}>What should the team change?</Mono>
          {!change ? (
            <span style={{ fontSize: 14, color: "var(--ws-ink-60)" }}>No changes are recommended.</span>
          ) : (
            <>
              <span style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.4 }}>{change.title}</span>
              {change.timestamps.length > 0 && <span style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>At {change.timestamps.map((t) => formatTime(t)).join(", ")}</span>}
              <ol style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.55, color: "var(--ws-ink-60)" }}>
                {change.actions.map((a) => (
                  <li key={a.text}>{a.text}</li>
                ))}
              </ol>
              <button type="button" onClick={onOpenRecommendations} style={{ all: "unset", cursor: "pointer", fontSize: 13, fontWeight: 600, color: "var(--ws-accent-text)" }}>
                {change.more > 0 ? `See all ${change.more + 1} recommendations` : "See the recommendation"}
              </button>
            </>
          )}
        </section>
      </div>
    </Card>
  );
}
