import { getReportSettings } from "@/lib/signal/branding";
import { getWorkspaceAllowance } from "@/lib/signal/usage";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Metadata } from "next";
import { AppMain, Card, PageHeader } from "@/components/app/ui";
import { getUser } from "@/lib/supabase/data";
import { getActiveOrg, getMemberships, signedLogoUrl } from "@/lib/signal/org";
import { can } from "@/lib/signal/roles";
import { listMembers, listPendingInvites } from "@/lib/signal/team";
import { getClients } from "../live-data";
import { ClientsCard, InviteCard, MembersCard, WorkspaceCard, ReportBrandingCard } from "./team-panels";

export const metadata: Metadata = {
  title: "Team — Signal",
  robots: { index: false, follow: false },
};

export default async function TeamPage() {
  const [active, memberships, user] = await Promise.all([getActiveOrg(), getMemberships(), getUser()]);

  // No workspace means the database migration for teams hasn't been run yet.
  if (!active || !user) {
    return (
      <AppMain>
        <PageHeader eyebrow="05 / Team" line1="Settings" sub="Your agency account, its client workspaces and its team." />
        <Card style={{ maxWidth: 560, padding: 24, gap: 8 }}>
          <span style={{ fontSize: 16, fontWeight: 700 }}>Teams aren’t switched on yet</span>
          <span style={{ fontSize: 14, color: "var(--ws-ink-60)", lineHeight: 1.5 }}>Run the latest database migration (0024) and this page will fill in.</span>
        </Card>
      </AppMain>
    );
  }

  const { org, role } = active;
  const [members, pending, clients, logoUrl, reportSettings, workspaceAllowance] = await Promise.all([
    listMembers(org.id),
    can.manageTeam(role) ? listPendingInvites(org.id) : Promise.resolve([]),
    getClients(),
    signedLogoUrl(org.logoPath),
    getReportSettings(org.id),
    getWorkspaceAllowance(createAdminClient(), org.id),
  ]);

  return (
    <AppMain>
      <PageHeader eyebrow="05 / Team" line1="Settings" line2={org.name} sub="The agency account: its team, its client workspaces and how reports are branded." />

      <div style={{ display: "flex", flexDirection: "column", gap: 20, maxWidth: 900 }}>
        <WorkspaceCard orgId={org.id} name={org.name} logoUrl={logoUrl} role={role} workspaces={(memberships ?? []).map((m) => ({ id: m.org.id, name: m.org.name }))} />
        <ReportBrandingCard initial={reportSettings.prefs} plan={reportSettings.plan} allowed={reportSettings.allowedModes} canEdit={can.manageTeam(role)} />
        <ClientsCard clients={clients} role={role} limit={workspaceAllowance.limit} />
        <MembersCard members={members} myId={user.id} myRole={role} />
        {can.manageTeam(role) && <InviteCard myRole={role} pending={pending} />}
      </div>
    </AppMain>
  );
}
