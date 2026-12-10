import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { AppMain, PageHeader } from "@/components/app/ui";
import { IntegrationsView } from "@/components/integrations/integrations-view";
import { PROVIDERS, type Provider } from "@/lib/integrations/events";
import type { PublicIntegration } from "@/lib/integrations/store";
import { WorkspaceFrame } from "../workspace-frame";

export const metadata: Metadata = { title: "Workspace integrations fixture", robots: { index: false, follow: false } };

// The workspace Integrations page on made-up connections inside the real workspace shell: /qa/workspace-integrations.
// Buttons call the real API and will fail. Development only: 404 in production.
export default async function WorkspaceIntegrationsFixture() {
  if (process.env.NODE_ENV === "production") notFound();
  const integrations: PublicIntegration[] = PROVIDERS.map((provider) =>
    provider === "slack"
      ? { provider, state: "connected", label: "#creative-review", config: { channel: "#creative-review" }, routing: {}, lastDelivery: null, needsSetup: false }
      : provider === "email"
        ? { provider, state: "attention", label: null, config: {}, routing: {}, lastDelivery: null, needsSetup: false }
        : { provider, state: "not_connected", label: null, config: {}, routing: {}, lastDelivery: null, needsSetup: false },
  ) as PublicIntegration[];
  const available = Object.fromEntries(PROVIDERS.map((p) => [p, true])) as Record<Provider, boolean>;
  const logos = Object.fromEntries(PROVIDERS.map((p) => [p, false])) as Record<Provider, boolean>;
  return (
    <WorkspaceFrame>
      <AppMain>
        <PageHeader eyebrow="Settings" line1="Integrations" sub="Send results to the tools your team already uses." />
        <IntegrationsView integrations={integrations} product="workspace" available={available} logos={logos} flash={{}} />
      </AppMain>
    </WorkspaceFrame>
  );
}
