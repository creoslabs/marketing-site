import type { Metadata } from "next";
import { AppMain, PageHeader } from "@/components/app/ui";
import { Callout } from "@/components/signal/signal-ui";
import { getUser } from "@/lib/supabase/data";
import { getActiveOrg, getMemberships, signedLogoUrl } from "@/lib/signal/org";
import { can } from "@/lib/signal/roles";
import { listMembers, listPendingInvites } from "@/lib/signal/team";
import { TeamScreen } from "./team-screen";

export const metadata: Metadata = {
  title: "Team — Creos Labs",
  robots: { index: false, follow: false },
};

// The organisation's people and its name and logo. These are the same panels,
// and the same endpoints, Signal's organisation settings use; brand workspaces
// and report branding stay in Signal, where they are used.
export default async function TeamPage() {
  const [active, memberships, user] = await Promise.all([getActiveOrg(), getMemberships(), getUser()]);
  if (!active || !user) {
    return (
      <AppMain>
        <PageHeader eyebrow="Team" line1="Your team" />
        <Callout title="Organisations aren’t switched on yet">Run the latest database migration (0024) and this page will fill in.</Callout>
      </AppMain>
    );
  }
  const { org, role } = active;
  const [members, pending, logoUrl] = await Promise.all([listMembers(org.id), can.manageTeam(role) ? listPendingInvites(org.id) : Promise.resolve([]), signedLogoUrl(org.logoPath)]);
  return <TeamScreen org={{ id: org.id, name: org.name }} role={role} userId={user.id} logoUrl={logoUrl} organisations={(memberships ?? []).map((m) => ({ id: m.org.id, name: m.org.name }))} members={members} pending={pending} />;
}
