"use client";

import type { ReactNode } from "react";
import type { Assessment } from "../../methodology";
import { placementState } from "@/lib/signal/placement-state";
import { strategicHeadline } from "@/lib/signal/headline";
import { appStyles } from "@/components/app/ui";
import { TYPE } from "./report-type";


function Section({ id, title, note, children }: { id: string; title: string; note?: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} style={{ display: "flex", flexDirection: "column", gap: 12, borderTop: "1px solid var(--ws-hairline)", paddingTop: 24 }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        <h3 id={`${id}-h`} style={TYPE.section}>
          {title}
        </h3>
        {note && <span style={{ fontSize: 13, color: "var(--ws-ink-60)", lineHeight: 1.5, maxWidth: 680 }}>{note}</span>}
      </div>
      {children}
    </section>
  );
}

// A section that stays closed until asked for: the title says what is inside, and it is a real button, not a hover.
function Closed({ id, title, note, children }: { id: string; title: string; note?: string; children: ReactNode }) {
  return (
    <details id={id} style={{ borderTop: "1px solid var(--ws-hairline)", paddingTop: 16 }}>
      <summary style={{ cursor: "pointer", ...TYPE.section, listStyle: "none", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, minHeight: 32 }}>
        <span>{title}</span>
        <span aria-hidden="true" style={{ fontWeight: 400, color: "var(--ws-ink-45)", fontSize: 13 }}>
          Show
        </span>
      </summary>
      <div style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 14 }}>
        {note && <span style={{ fontSize: 14, color: "var(--ws-ink-60)", lineHeight: 1.5, maxWidth: 680 }}>{note}</span>}
        {children}
      </div>
    </details>
  );
}

// How Signal read the creative, as one argument: the strategic read, the creative's structure, how it fits the placements it was assessed for,
// and what could be tried next. It holds no new analysis: every part is the same content that used to sit in the Overview, the Timeline, the
// Score breakdown and the Recommendations, brought together, with the same plan access as before. Sections with nothing to show are not drawn.
export function StrategyTab({
  assessment,
  context,
  structure,
  placements,
  testing,
  brand,
}: {
  assessment: Assessment;
  // "How Signal read this creative": what it is, for whom, and any correction made to it.
  context: ReactNode;
  // The beat-by-beat structure, with its plan prompt where the plan doesn't include it. Null for a static creative.
  structure: ReactNode | null;
  // How the placements differ, and the side-by-side comparison where the plan includes it. Null with one placement.
  placements: ReactNode | null;
  // Alternative versions to try: test ideas, opening lines and calls to action.
  testing: ReactNode | null;
  // The brand-alignment check: its result when it has been run, or the action to run it. Null when the workspace has no approved brand profile.
  brand: ReactNode | null;
}) {
  const state = placementState(assessment);
  const { headline, summary } = strategicHeadline(state, null);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      <section aria-label="Strategic read" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <h2 style={TYPE.view}>{headline}</h2>
        <p style={{ ...TYPE.body, color: "var(--ws-ink-60)", maxWidth: 680 }}>{summary}</p>
        <p style={{ ...TYPE.meta, maxWidth: 680 }}>Contents come from the frames; the reading is Signal&rsquo;s assessment against best practice; ideas to test are hypotheses, not measured results.</p>
      </section>

      {/* The structure is the main thing this view shows, so it comes first. */}
      {structure && (
        <Section id="strategy-structure" title="Creative structure" note="How the creative is built over its runtime. Select a beat to read it.">
          {structure}
        </Section>
      )}

      {/* The creative context and the brand check are each a compact row, not a section. */}
      <div className={appStyles.hideWhenEmpty} style={{ display: "flex", flexDirection: "column", gap: 16, borderTop: "1px solid var(--ws-hairline)", paddingTop: 24 }}>
        {context}
        {brand}
      </div>

      {placements && (
        <Closed id="strategy-placements" title="Placement and objective fit" note="How the same creative reads for each placement it was assessed for.">
          {placements}
        </Closed>
      )}

      {testing && (
        <Closed id="strategy-testing" title="Testing opportunities" note="Alternative versions to try. These are options to test, not predictions.">
          {testing}
        </Closed>
      )}
    </div>
  );
}
