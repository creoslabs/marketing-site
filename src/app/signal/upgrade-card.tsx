"use client";

import { Button } from "@/components/app/ui";
import { Callout } from "@/components/signal/signal-ui";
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
  // One slim note beside the feature it is about, not a banner above the workflow: what the next plan adds, and where to read more.
  return (
    <Callout title={title}>
      {body ?? `Beat-by-beat analysis, detailed revision briefs and advanced recommendations are included with Signal ${upgradeTo}.`}{" "}
      <Button variant="link" href={`${landing}#pricing`} external>
        Explore {upgradeTo}
      </Button>
    </Callout>
  );
}
