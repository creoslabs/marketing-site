import type { Metadata } from "next";
import { AppMain, Card, PageHeader } from "@/components/app/ui";
import { getUser } from "@/lib/supabase/data";
import { getActiveOrg, getMemberships, signedLogoUrl } from "@/lib/signal/org";
import { can } from "@/lib/signal/roles";
import { listMembers, listPendingInvites } from "@/lib/signal/team";
import { InviteCard, MembersCard, WorkspaceCard } from "@/app/signal/team/team-panels";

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
        <PageHeader eyebrow="Team" line1="Your team." />
        <Card style={{ maxWidth: 560, padding: 24, gap: 8 }}>
          <span style={{ fontSize: 16, fontWeight: 700 }}>Organisations aren’t switched on yet</span>
          <span style={{ fontSize: 14, color: "var(--ws-ink-60)", lineHeight: 1.5 }}>Run the latest database migration (0024) and this page will fill in.</span>
        </Card>
      </AppMain>
    );
  }
  const { org, role } = active;
  const [members, pending, logoUrl] = await Promise.all([listMembers(org.id), can.manageTeam(role) ? listPendingInvites(org.id) : Promise.resolve([]), signedLogoUrl(org.logoPath)]);
  return (
    <AppMain>
      <PageHeader eyebrow="Team" line1="Your team." line2={org.name} sub="Who can use Creos Labs products for this organisation, and what they can do." />
      <div style={{ display: "flex", flexDirection: "column", gap: 24, maxWidth: 900 }}>
        <WorkspaceCard orgId={org.id} name={org.name} logoUrl={logoUrl} role={role} workspaces={(memberships ?? []).map((m) => ({ id: m.org.id, name: m.org.name }))} />
        <MembersCard members={members} myId={user.id} myRole={role} />
        {can.manageTeam(role) && <InviteCard myRole={role} pending={pending} />}
      </div>
    </AppMain>
  );
}
