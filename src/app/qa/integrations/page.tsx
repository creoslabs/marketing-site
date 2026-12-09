import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { AppMain, PageHeader } from "@/components/app/ui";
import { IntegrationsView } from "@/components/integrations/integrations-view";
import { PROVIDERS, type Provider } from "@/lib/integrations/events";
import type { PublicIntegration } from "@/lib/integrations/store";
import { SignalFrame } from "../signal-frame";

export const metadata: Metadata = { title: "Integrations fixture", robots: { index: false, follow: false } };

// Integrations on synthetic data, inside the real shell, with no session or database. Slack shows as connected and the rest as not
// connected; Connect and Send use the real endpoints, which fail without a backend. Development only: 404 in production.
export default function IntegrationsFixture() {
  if (process.env.NODE_ENV === "production") notFound();
  const integrations: PublicIntegration[] = PROVIDERS.map((provider) =>
    provider === "slack"
      ? { provider, state: "connected", label: "#creative-review", config: { teamName: "Fixture Agency", channel: "#creative-review" }, routing: {}, lastDelivery: { status: "sent", at: "2026-12-06T09:30:00Z", error: null, event: "scorecard_completed" }, needsSetup: false }
      : { provider, state: "not_connected", label: null, config: {}, routing: {}, lastDelivery: null, needsSetup: false },
  );
  const all = Object.fromEntries(PROVIDERS.map((p) => [p, true])) as Record<Provider, boolean>;
  return (
    <SignalFrame>
      <AppMain>
        <PageHeader eyebrow="Settings · Integrations" line1="Integrations." line2="Where results go." sub="Send results to the tools your team already uses." />
        <IntegrationsView integrations={integrations} product="signal" available={all} logos={all} flash={{}} loadError={null} />
      </AppMain>
    </SignalFrame>
  );
}
