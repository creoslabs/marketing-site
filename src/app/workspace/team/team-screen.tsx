import { AppMain, PageHeader } from "@/components/app/ui";
import { InviteCard, MembersCard, WorkspaceCard } from "@/app/signal/team/settings-panels";
import { can, type Role } from "@/lib/signal/roles";
import type { Member, PendingInvite } from "@/lib/signal/team";
import t from "./team-screen.module.css";

export type TeamScreenProps = {
  org: { id: string; name: string };
  role: Role;
  userId: string;
  logoUrl: string | null;
  organisations: { id: string; name: string }[];
  members: Member[];
  pending: PendingInvite[];
};

// The organisation's name and logo, its people, and invitations. The panels and endpoints are the ones Signal's Settings use; brand
// workspaces and report branding stay in Signal, where they are used.
export function TeamScreen({ org, role, userId, logoUrl, organisations, members, pending }: TeamScreenProps) {
  return (
    <AppMain>
      <div className={t.page}>
        <PageHeader eyebrow={org.name} line1="Your team" sub="Who can use Creos Labs products for this organisation, and what they can do." />
        <WorkspaceCard orgId={org.id} name={org.name} logoUrl={logoUrl} role={role} workspaces={organisations} />
        <MembersCard members={members} myId={userId} myRole={role} />
        {can.manageTeam(role) && <InviteCard myRole={role} pending={pending} />}
      </div>
    </AppMain>
  );
}
