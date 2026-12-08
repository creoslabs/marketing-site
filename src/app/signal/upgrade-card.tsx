"use client";

import { Button } from "@/components/app/ui";
import { useLandingHref } from "@/lib/use-product-href";

// A restrained prompt for something the plan doesn't include. It says what the
// next plan adds and links to the pricing page, and nothing more: no blurred or
// invented insights, no countdowns. It appears only where the person has gone
// looking for the feature, and the report keeps working around it.
export function UpgradeCard({
  upgradeTo,
  title = "Go beyond the score.",
  body,
}: {
  upgradeTo: string | null;
  title?: string;
  body?: string;
}) {
  const landing = useLandingHref("signal");
  if (!upgradeTo) return null;
  // One slim line beside the feature it is about, not a banner above the workflow: what the next plan adds, and where to read more.
  return (
    <div role="note" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "4px 14px", padding: "10px 14px", border: "1px dashed var(--ws-hairline-strong)", borderRadius: "var(--ws-radius-sm)" }}>
      <span style={{ fontSize: 14, fontWeight: 700 }}>{title}</span>
      <span style={{ flex: "1 1 280px", fontSize: 13, color: "var(--ws-ink-60)", lineHeight: 1.45 }}>
        {body ?? `Beat-by-beat analysis, detailed revision briefs and advanced recommendations are included with Signal ${upgradeTo}.`}
      </span>
      <Button variant="link" href={`${landing}#pricing`} external>
        Explore {upgradeTo}
      </Button>
    </div>
  );
}
