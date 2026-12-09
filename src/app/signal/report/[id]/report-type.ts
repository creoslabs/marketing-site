import type { CSSProperties } from "react";

// The type roles the analysis screens share, so headings of the same role look the same in every view. A role is a size, a line height and a
// weight; the colour and the heading level (h1, h2, h3) are chosen by the place, independently of how it looks.
export const TYPE = {
  // The asset's own name at the top of the page.
  title: { margin: 0, fontSize: 24, lineHeight: "30px", fontWeight: 700, letterSpacing: "-0.02em" },
  // The heading of a view: Overview's assessment and Recommendations.
  view: { margin: 0, fontSize: 24, lineHeight: "32px", fontWeight: 700, letterSpacing: "-0.015em", textWrap: "balance" },
  // A section inside a view: "What to improve next", "Creative structure", "Strategic best practices", "Findings".
  section: { margin: 0, fontSize: 18, lineHeight: "26px", fontWeight: 700, letterSpacing: "-0.01em", textWrap: "balance" },
  // A card or sub-section title.
  sub: { margin: 0, fontSize: 15, lineHeight: "22px", fontWeight: 600 },
  // Reading text.
  body: { margin: 0, fontSize: 15, lineHeight: "22px" },
  // Supporting detail: counts, dates, secondary lines.
  meta: { margin: 0, fontSize: 13, lineHeight: "19px", color: "var(--ws-ink-60)" },
  // A label that groups rows ("High priority"), not a section title.
  group: { margin: 0, fontSize: 13, lineHeight: "19px", fontWeight: 600, color: "var(--ws-ink-60)" },
} satisfies Record<string, CSSProperties>;

// The spacing steps: 8, 16, 24, 32.
export const SPACE = { xs: 8, sm: 16, md: 24, lg: 32 } as const;
