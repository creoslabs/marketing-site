import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AppMain } from "@/components/app/ui";
import { getUser, getDisplayName } from "@/lib/supabase/data";
import { getActiveOrg } from "@/lib/signal/org";
import { getOnboarding, needsWelcome } from "@/lib/signal/onboarding";
import { DEFAULT_WORKSPACE_NAME } from "@/lib/signal/roles";
import { getClients } from "../live-data";
import { Welcome } from "./welcome";

export const metadata: Metadata = {
  title: "Welcome — Signal",
  robots: { index: false, follow: false },
};

export default async function WelcomePage() {
  const [active, state, user, clients] = await Promise.all([getActiveOrg(), getOnboarding(), getUser(), getClients()]);
  // Only an owner of a new account sees this; anyone else goes to the library.
  if (!active || !state || !user || !needsWelcome(active.role, state)) redirect("/signal");

  return (
    <AppMain>
      <Welcome
        firstName={getDisplayName(user).split(" ")[0]}
        agencyName={active.org.name === DEFAULT_WORKSPACE_NAME ? "" : active.org.name}
        existingClient={clients[0] ? { id: clients[0].id, name: clients[0].name } : null}
      />
    </AppMain>
  );
}
