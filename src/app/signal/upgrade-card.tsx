"use client";

import { Button, Card } from "@/components/app/ui";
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
  return (
    <Card style={{ padding: 22, gap: 12, alignItems: "flex-start", borderStyle: "dashed" }}>
      <span style={{ fontSize: 17, fontWeight: 700, letterSpacing: "-0.01em" }}>{title}</span>
      <span style={{ fontSize: 14, color: "var(--ws-ink-60)", lineHeight: 1.5, maxWidth: 560 }}>
        {body ?? `Unlock beat-by-beat creative analysis, detailed revision briefs and advanced strategic recommendations with Signal ${upgradeTo}.`}
      </span>
      <Button variant="paper" size="sm" href={`${landing}#pricing`} external>
        Explore {upgradeTo}
      </Button>
    </Card>
  );
}
