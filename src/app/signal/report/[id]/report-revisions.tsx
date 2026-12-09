"use client";

import Link from "next/link";
import type { VersionStep } from "../../live-data";

const link = { color: "var(--ws-ink)", fontWeight: 600, fontSize: 14, textDecoration: "underline", textUnderlineOffset: 3, minHeight: 24, display: "inline-flex", alignItems: "center" } as const;

// The creative's journey: each version, its score, and how that moved. Latest is not the same as approved or published: this product doesn't record
// either for a version, so neither is shown. A version with no score is shown as not scored, never as zero. Comparing two versions is the existing
// comparison, which sets scores against each other only when they were produced the same way.
export function RevisionsTab({ steps, heading = true }: { steps: VersionStep[]; heading?: boolean }) {
  if (steps.length < 2) {
    return (
      <section aria-label="Revisions" style={{ display: "flex", flexDirection: "column", gap: 8, maxWidth: 640 }}>
        {heading && <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700, letterSpacing: "-0.015em" }}>Revisions</h2>}
        <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55, color: "var(--ws-ink-60)" }}>
          There are no revisions of this creative yet. When a revised file is uploaded for it, every version and its score will appear here. Use Upload revision at the top of the page.
        </p>
      </section>
    );
  }
  const first = steps[0];
  const last = steps[steps.length - 1];
  const net = first.score !== null && last.score !== null ? last.score - first.score : null;
  const currentIndex = steps.findIndex((s) => s.current);
  const previous = currentIndex > 0 ? steps[currentIndex - 1] : null;
  const sign = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : "0");
  return (
    <section aria-label="Revisions" style={{ display: "flex", flexDirection: "column", gap: 20, maxWidth: 900 }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {heading && <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700, letterSpacing: "-0.015em" }}>Revisions</h2>}
        <p style={{ margin: 0, fontSize: 15, color: "var(--ws-ink-60)" }}>
          {steps.length} versions
          {net !== null && first.score !== null && last.score !== null ? ` · first scored ${first.score}, latest ${last.score} (${sign(net)} points)` : ""}
        </p>
        <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: "var(--ws-ink-45)", maxWidth: 680 }}>
          These are Signal&rsquo;s readiness scores for each version. A higher score means the creative meets more of the checks; it is not evidence of better advertising results.
        </p>
      </div>

      <ol style={{ margin: 0, padding: 0, listStyle: "none" }}>
        {steps.map((step, i) => {
          const before = i > 0 ? steps[i - 1] : null;
          const delta = before && before.score !== null && step.score !== null ? step.score - before.score : null;
          const tag = step.current ? "This version" : i === steps.length - 1 ? "Latest" : i === 0 ? "Original" : null;
          return (
            <li key={step.id} aria-current={step.current ? "page" : undefined} style={{ display: "grid", gridTemplateColumns: "56px minmax(0, 1fr) auto", gap: "4px 16px", alignItems: "baseline", padding: "14px 0", borderTop: "1px solid var(--ws-hairline)" }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: "var(--ws-ink-60)", fontVariantNumeric: "tabular-nums" }}>V{i + 1}</span>
              <span style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
                {step.current ? (
                  <span style={{ fontSize: 15, fontWeight: 600, overflowWrap: "anywhere" }}>{step.filename}</span>
                ) : (
                  <Link href={`/signal/report/${step.id}`} style={{ ...link, fontSize: 15, overflowWrap: "anywhere" }}>
                    {step.filename}
                  </Link>
                )}
                <span style={{ fontSize: 12, color: "var(--ws-ink-60)" }}>{[step.postedAt, tag].filter(Boolean).join(" · ")}</span>
              </span>
              <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 2 }}>
                <span style={{ fontSize: 22, fontWeight: 700, fontVariantNumeric: "tabular-nums", letterSpacing: "-0.02em" }}>{step.score === null ? "Not scored" : step.score}</span>
                {delta !== null && (
                  <span style={{ fontSize: 12, color: "var(--ws-ink-60)" }}>
                    <span aria-hidden="true" style={{ color: delta > 0 ? "var(--ws-success)" : delta < 0 ? "var(--ws-warn)" : "var(--ws-ink-45)" }}>
                      {delta > 0 ? "▲" : delta < 0 ? "▼" : "–"}{" "}
                    </span>
                    {sign(delta)} · {delta > 0 ? "improved" : delta < 0 ? "declined" : "unchanged"}
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ol>

      {(previous || steps.length > 2) && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 28px", borderTop: "1px solid var(--ws-hairline)", paddingTop: 16 }}>
          {previous && (
            <Link href={`/signal/compare?ids=${previous.id},${steps[currentIndex].id}`} style={link}>
              Compare V{currentIndex} and V{currentIndex + 1}
            </Link>
          )}
          {steps.length > 2 && currentIndex !== 0 && (
            <Link href={`/signal/compare?ids=${first.id},${steps[currentIndex].id}`} style={link}>
              Compare the original and this version
            </Link>
          )}
          <span style={{ fontSize: 13, color: "var(--ws-ink-60)", alignSelf: "center" }}>The comparison says when two scores can&rsquo;t fairly be set against each other.</span>
        </div>
      )}
    </section>
  );
}
