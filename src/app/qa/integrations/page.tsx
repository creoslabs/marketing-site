import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { AppMain } from "@/components/app/ui";
import { IntegrationsIntro } from "@/app/signal/integrations/integrations-intro";
import { SignalIntegrations } from "@/app/signal/integrations/signal-integrations";
import s from "@/app/signal/integrations/signal-integrations.module.css";
import { PROVIDERS, type Provider } from "@/lib/integrations/events";
import type { PublicIntegration } from "@/lib/integrations/store";
import { SignalFrame } from "../signal-frame";

export const metadata: Metadata = { title: "Integrations fixture", robots: { index: false, follow: false } };

// Integrations on synthetic data, inside the real shell, with no session or database. Nothing is connected, as in the file. Connect on
// Slack and Notion uses the real endpoints, which fail without a backend. Development only: 404 in production.
export default function IntegrationsFixture() {
  if (process.env.NODE_ENV === "production") notFound();
  const integrations: PublicIntegration[] = PROVIDERS.map((provider) => ({ provider, state: "not_connected", label: null, config: {}, routing: {}, lastDelivery: null, needsSetup: false }));
  const all = Object.fromEntries(PROVIDERS.map((p) => [p, true])) as Record<Provider, boolean>;
  return (
    <SignalFrame>
      <AppMain>
        <div className={s.page} data-appbar="inset">
          <IntegrationsIntro />
          <SignalIntegrations integrations={integrations} available={all} logos={all} flash={{}} loadError={null} />
        </div>
      </AppMain>
    </SignalFrame>
  );
}
