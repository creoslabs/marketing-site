import { getReportSettings } from "@/lib/signal/branding";
import { getWorkspaceAllowance } from "@/lib/signal/usage";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Metadata } from "next";
import { AppMain, Button, Card, PageHeader, appStyles as s, cx } from "@/components/app/ui";
import { UsageMeter } from "@/components/app/usage-meter";
import { PLAN_LABEL } from "../report-branding";
import { getOrgEntitlements } from "@/lib/signal/entitlements-server";
import { getAllowance } from "@/lib/signal/usage";
import { getUser } from "@/lib/supabase/data";
import { getActiveOrg, getMemberships, signedLogoUrl } from "@/lib/signal/org";
import { can } from "@/lib/signal/roles";
import { listMembers, listPendingInvites } from "@/lib/signal/team";
import { getArchivedClients, getClients } from "../live-data";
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

  const section = (id: string, title: string, children: React.ReactNode) => (
    <section id={id} aria-labelledby={`${id}-h`} style={{ display: "flex", flexDirection: "column", gap: 14, scrollMarginTop: 96 }}>
      <h2 id={`${id}-h`} style={{ margin: 0, fontSize: 13, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--ws-ink-45)" }}>
        {title}
      </h2>
      {children}
    </section>
  );

  return (
    <AppMain>
      <PageHeader eyebrow="Organisation" line1="Settings" line2={org.name} sub="The organisation: its client workspaces, team, report branding and usage." />

      <nav aria-label="Settings sections" style={{ display: "flex", gap: 8, flexWrap: "wrap", maxWidth: 900 }}>
        {[
          ["general", "General"],
          ["workspaces", "Client workspaces"],
          ["team", "Team and permissions"],
          ["branding", "Report branding"],
          ["billing", "Billing and usage"],
        ].map(([id, label]) => (
          <a key={id} href={`#${id}`} className={cx(s.mono, s.chip, s.chipOutline, s.chipButton)} style={{ textTransform: "none", letterSpacing: 0, fontSize: 13, textDecoration: "none" }}>
            {label}
          </a>
        ))}
      </nav>

      <div style={{ display: "flex", flexDirection: "column", gap: 36, maxWidth: 900 }}>
        {section("general", "General", <WorkspaceCard orgId={org.id} name={org.name} logoUrl={logoUrl} role={role} workspaces={(memberships ?? []).map((m) => ({ id: m.org.id, name: m.org.name }))} />)}
        {section("workspaces", "Client workspaces", <ClientsCard clients={clients} archived={archivedClients} role={role} limit={workspaceAllowance.limit} />)}
        {section(
          "team",
          "Team and permissions",
          <>
            <MembersCard members={members} myId={user.id} myRole={role} />
            {can.manageTeam(role) && <InviteCard myRole={role} pending={pending} />}
          </>
        )}
        {section("branding", "Report branding", <ReportBrandingCard initial={reportSettings.prefs} plan={reportSettings.plan} allowed={reportSettings.allowedModes} canEdit={can.manageTeam(role)} />)}
        {section(
          "billing",
          "Billing and usage",
          <Card style={{ gap: 14 }}>
            <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <span style={{ fontSize: 16, fontWeight: 700 }}>
                  {PLAN_LABEL[reportSettings.plan]} plan{accountEntitlements?.overridden ? " · custom arrangement" : ""}
                </span>
                <span style={{ fontSize: 13, color: "var(--ws-ink-60)" }}>
                  {workspaceAllowance.limit === null ? `${clients.length} client workspaces, no cap` : `${workspaceAllowance.used} of ${workspaceAllowance.limit} client workspaces in use`}
                </span>
              </div>
              <Button variant="ghost" size="sm" href="/workspace/billing">
                Plan and billing
              </Button>
            </div>
            {allowance && <UsageMeter allowance={allowance} />}
          </Card>
        )}
      </div>
    </AppMain>
  );
}
