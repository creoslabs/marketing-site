import { explainScore, type ScoreModel } from "@/lib/signal/score-model";
import r from "./figma-report.module.css";

// "How this score is calculated": a quiet disclosure under the readiness score, written from the score model's own numbers
// (lib/signal/score-model.ts), never from illustrative percentages. Native <details>: keyboard and screen-reader operable.
export function ScoreExplainer({ model }: { model: ScoreModel }) {
  const e = explainScore(model);
  return (
    <details className={r.explain}>
      <summary className={r.explainSummary}>How this score is calculated</summary>
      <div className={r.explainBody}>
        {e.lines.map((l) => (
          <p key={l}>{l}</p>
        ))}
        {e.placements.length > 0 && (
          <ul className={r.explainList} aria-label="Each placement's readiness">
            {e.placements.map((p) => (
              <li key={p.label}>
                <span>{p.label}</span>
                <span className={r.explainFormula}>{p.formula}</span>
              </li>
            ))}
          </ul>
        )}
        {e.weights.length > 0 && (
          <>
            <p className={r.explainHead}>Category weights as they counted</p>
            <ul className={r.explainList} aria-label="Category weights">
              {e.weights.map((w) => (
                <li key={w.label}>
                  <span>{w.label}</span>
                  <span className={r.explainFormula}>{w.weight}%</span>
                </li>
              ))}
            </ul>
          </>
        )}
        {model.excluded.length > 0 && (
          <>
            <p className={r.explainHead}>Not applicable to this creative ({model.excluded.length})</p>
            <ul className={r.explainNotes}>
              {model.excluded.slice(0, 8).map((x) => (
                <li key={x.name}>
                  <b>{x.name}</b>
                  {x.reason ? `: ${x.reason}` : ""}
                </li>
              ))}
            </ul>
          </>
        )}
        {model.unverified.length > 0 && (
          <>
            <p className={r.explainHead}>Could not be verified, so not counted ({model.unverified.length})</p>
            <ul className={r.explainNotes}>
              {model.unverified.slice(0, 8).map((x) => (
                <li key={x.name}>
                  <b>{x.name}</b>
                  {x.reason ? `: ${x.reason}` : ""}
                </li>
              ))}
            </ul>
          </>
        )}
        {e.notes.map((n) => (
          <p key={n} className={r.explainNote}>
            {n}
          </p>
        ))}
      </div>
    </details>
  );
}
