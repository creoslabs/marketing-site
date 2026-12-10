import { getReportSettings } from "@/lib/signal/branding";
import { getWorkspaceAllowance } from "@/lib/signal/usage";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Metadata } from "next";
import { AppMain, Card, PageHeader } from "@/components/app/ui";
import { getOrgEntitlements } from "@/lib/signal/entitlements-server";
import { getAllowance } from "@/lib/signal/usage";
import { getUser } from "@/lib/supabase/data";
import { getActiveOrg, getMemberships, signedLogoUrl } from "@/lib/signal/org";
import { can } from "@/lib/signal/roles";
import { listMembers, listPendingInvites } from "@/lib/signal/team";
import { getArchivedClients, getClients } from "../live-data";
import { SettingsView, parseTab, type SettingsData } from "./settings-view";

export const metadata: Metadata = {
  title: "Settings — Signal",
  robots: { index: false, follow: false },
};

export default async function TeamPage(props: PageProps<"/signal/team">) {
  const { tab } = await props.searchParams;
  const [active, memberships, user] = await Promise.all([getActiveOrg(), getMemberships(), getUser()]);

  // No workspace means the database migration for teams hasn't been run yet.
  if (!active || !user) {
    return (
      <AppMain>
        <PageHeader eyebrow="Organisation" line1="Settings" sub="Your organisation, its client workspaces and its team." />
        <Card style={{ maxWidth: 560, padding: 24, gap: 8 }}>
          <span style={{ fontSize: 16, fontWeight: 700 }}>Teams aren’t switched on yet</span>
          <span style={{ fontSize: 14, color: "var(--ws-ink-60)", lineHeight: 1.5 }}>Run the latest database migration (0024) and this page will fill in.</span>
        </Card>
      </AppMain>
    );
  }

  const { org, role } = active;
  const [members, pending, clients, archivedClients, logoUrl, reportSettings, workspaceAllowance] = await Promise.all([
    listMembers(org.id),
    can.manageTeam(role) ? listPendingInvites(org.id) : Promise.resolve([]),
    getClients(),
    getArchivedClients(),
    signedLogoUrl(org.logoPath),
    getReportSettings(org.id),
    getWorkspaceAllowance(createAdminClient(), org.id),
  ]);

  const admin = createAdminClient();
  const [allowance, accountEntitlements] = await Promise.all([getAllowance(admin, org.id).catch(() => null), getOrgEntitlements(org.id).catch(() => null)]);

  const data: SettingsData = {
    org: { id: org.id, name: org.name },
    role,
    userId: user.id,
    logoUrl,
    organisations: (memberships ?? []).map((m) => ({ id: m.org.id, name: m.org.name })),
    members,
    pending,
    clients,
    archivedClients,
    workspaceLimit: workspaceAllowance.limit,
    workspacesUsed: workspaceAllowance.used,
    report: { prefs: reportSettings.prefs, plan: reportSettings.plan, allowedModes: reportSettings.allowedModes },
    allowance,
    customArrangement: !!accountEntitlements?.overridden,
  };

  return <SettingsView data={data} tab={parseTab(typeof tab === "string" ? tab : undefined)} />;
}
