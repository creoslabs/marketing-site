import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/data";
import { getActiveOrg } from "@/lib/signal/org";
import { getOnboarding, needsWelcome } from "@/lib/signal/onboarding";
import { isDefaultOrgName } from "@/lib/signal/roles";
import { Welcome } from "./welcome";

export const metadata: Metadata = {
  title: "Welcome — Signal",
  robots: { index: false, follow: false },
};

export default async function WelcomePage() {
  const [active, state, user] = await Promise.all([getActiveOrg(), getOnboarding(), getUser()]);
  // Only an owner of a new account sees this; anyone else goes to the library.
  if (!active || !state || !user || !needsWelcome(active.role, state)) redirect("/signal");

  return <Welcome agencyName={isDefaultOrgName(active.org.name) ? "" : active.org.name} email={user.email ?? ""} workspaceId={active.org.id} />;
}
