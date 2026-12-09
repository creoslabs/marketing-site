import type { Metadata } from "next";
import { existsSync } from "node:fs";
import path from "node:path";
import { getUser } from "@/lib/supabase/data";
import { AppMain } from "@/components/app/ui";
import { providerConfigured } from "@/lib/integrations/config";
import { PROVIDERS, type Provider } from "@/lib/integrations/events";
import { listIntegrations, type PublicIntegration } from "@/lib/integrations/store";
import { IntegrationsIntro } from "./integrations-intro";
import { SignalIntegrations } from "./signal-integrations";
import s from "./signal-integrations.module.css";

export const metadata: Metadata = {
  title: "Integrations — Creos Labs",
  robots: { index: false, follow: false },
};

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

// Connections belong to the account, so connecting in Outlier shows as connected here too.
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const user = await getUser();

  let integrations: PublicIntegration[] = PROVIDERS.map((provider) => ({ provider, state: "not_connected", label: null, config: {}, routing: {}, lastDelivery: null, needsSetup: false }));
  let loadError: string | null = null;
  if (user) {
    try {
      integrations = await listIntegrations(user.id);
    } catch (err) {
      loadError = err instanceof Error ? err.message : "Couldn’t load integrations.";
    }
  }
  const available = Object.fromEntries(PROVIDERS.map((p) => [p, providerConfigured(p)])) as Record<Provider, boolean>;
  const logos = Object.fromEntries(PROVIDERS.map((p) => [p, existsSync(path.join(process.cwd(), "public/brand/integrations", `${p}.svg`))])) as Record<Provider, boolean>;

  return (
    <AppMain>
      <div className={s.page} data-appbar="inset">
        <IntegrationsIntro />
        <SignalIntegrations integrations={integrations} available={available} logos={logos} flash={{ connected: first(params.connected), error: first(params.error), provider: first(params.provider), setup: first(params.setup) === "1" }} loadError={loadError} />
      </div>
    </AppMain>
  );
}
