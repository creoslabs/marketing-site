import { AppMain, Button, PageHeader } from "@/components/app/ui";
import { UsageMeter } from "@/components/app/usage-meter";
import { LinkTabs, Panel, PanelHead } from "@/components/signal/signal-ui";
import { can, type Role } from "@/lib/signal/roles";
import type { Member, PendingInvite } from "@/lib/signal/team";
import type { Allowance } from "@/lib/signal/usage";
import type { SignalClient } from "../data";
import { PLAN_LABEL, type OrgPlan, type ReportMode, type ReportPrefs } from "../report-branding";
import { ClientsCard, InviteCard, MembersCard, ReportBrandingCard, WorkspaceCard } from "./settings-panels";
import s from "./settings-view.module.css";

export const SETTINGS_TABS = [
  { id: "general", label: "General" },
  { id: "workspaces", label: "Client workspaces" },
  { id: "team", label: "Team" },
  { id: "branding", label: "Report branding" },
  { id: "billing", label: "Billing and usage" },
] as const;

export type SettingsTab = (typeof SETTINGS_TABS)[number]["id"];

export function parseTab(value: string | undefined): SettingsTab {
  return SETTINGS_TABS.some((t) => t.id === value) ? (value as SettingsTab) : "general";
}

// The strip shared by Settings and the pages that live under it.
export function settingsTabItems(basePath = "/signal/team") {
  return [
    ...SETTINGS_TABS.map((t) => ({ href: `${basePath}?tab=${t.id}`, label: t.label })),
    { href: "/signal/integrations", label: "Integrations" },
    { href: "/signal/brand", label: "Brand profile" },
  ];
}

export type SettingsData = {
  org: { id: string; name: string };
  role: Role;
  userId: string;
  logoUrl: string | null;
  organisations: { id: string; name: string }[];
  members: Member[];
  pending: PendingInvite[];
  clients: SignalClient[];
  archivedClients: SignalClient[];
  workspaceLimit: number | null;
  workspacesUsed: number;
  report: { prefs: ReportPrefs; plan: OrgPlan; allowedModes: ReportMode[] };
  allowance: Allowance | null;
  customArrangement: boolean;
};

// Settings: one section at a time, chosen by ?tab=. Integrations and Brand profile are pages of their own that live under Settings, so
// they appear in the same strip. `basePath` is where the sections live (the fixture uses its own).
export function SettingsView({ data, tab, basePath = "/signal/team" }: { data: SettingsData; tab: SettingsTab; basePath?: string }) {
  const manage = can.manageTeam(data.role);
  const items = settingsTabItems(basePath);
  const plan = PLAN_LABEL[data.report.plan];
  return (
    <AppMain>
      <div className={s.page}>
        <PageHeader eyebrow={data.org.name} line1="Settings" sub="Your organisation, its client workspaces, team and report branding." />
        <LinkTabs label="Settings sections" items={items} current={`${basePath}?tab=${tab}`} />
        <div className={s.body}>
          {tab === "general" && <WorkspaceCard orgId={data.org.id} name={data.org.name} logoUrl={data.logoUrl} role={data.role} workspaces={data.organisations} />}
          {tab === "workspaces" && <ClientsCard clients={data.clients} archived={data.archivedClients} role={data.role} limit={data.workspaceLimit} portfolioHref={manage ? "/signal/overview" : undefined} />}
          {tab === "team" && (
            <>
              <MembersCard members={data.members} myId={data.userId} myRole={data.role} />
              {manage && <InviteCard myRole={data.role} pending={data.pending} />}
            </>
          )}
          {tab === "branding" && <ReportBrandingCard initial={data.report.prefs} plan={data.report.plan} allowed={data.report.allowedModes} canEdit={manage} />}
          {tab === "billing" && (
            <Panel>
              <PanelHead
                overline="Plan"
                title={`${plan} plan${data.customArrangement ? " · custom arrangement" : ""}`}
                sub={data.workspaceLimit === null ? `${data.clients.length} client workspaces, no cap` : `${data.workspacesUsed} of ${data.workspaceLimit} client workspaces in use`}
                action={
                  <Button variant="ghost" size="sm" href="/workspace/billing">
                    Plan and billing
                  </Button>
                }
              />
              {data.allowance && <UsageMeter allowance={data.allowance} />}
            </Panel>
          )}
        </div>
      </div>
    </AppMain>
  );
}
