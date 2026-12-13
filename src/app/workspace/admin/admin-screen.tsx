import { AppMain, PageHeader } from "@/components/app/ui";
import { LinkTabs } from "@/components/signal/signal-ui";
import { ActiveOrganisationsCard, AnalyticsLookupCard, InviteCustomerCard, InvitesCard, OutlierPullsCard, WorkspacesCard, type ActiveOrgRow, type InviteRow, type OutlierPauseState, type WorkspaceRow } from "./admin-panels";
import s from "./admin-screen.module.css";

export const ADMIN_TABS = [
  { id: "accounts", label: "Accounts" },
  { id: "invitations", label: "Invitations" },
  { id: "activity", label: "Activity" },
  { id: "outlier", label: "Outlier" },
  { id: "lookup", label: "Analytics lookup" },
] as const;

export type AdminTab = (typeof ADMIN_TABS)[number]["id"];
export const parseAdminTab = (v: string | undefined): AdminTab => (ADMIN_TABS.some((t) => t.id === v) ? (v as AdminTab) : "accounts");

// The strip shared by Admin and Product analytics.
export function adminTabItems(basePath = "/workspace/admin") {
  return [...ADMIN_TABS.map((t) => ({ href: `${basePath}?tab=${t.id}`, label: t.label })), { href: "/workspace/admin/analytics", label: "Product analytics" }];
}

export type AdminData = { busiest: ActiveOrgRow[]; truncated: boolean; invites: InviteRow[]; workspaces: WorkspaceRow[]; outlierPause: OutlierPauseState };

// Platform admin (operator only): customers, their plans and limits, who is using Signal, and a lookup for anonymised analytics ids.
// One section at a time, chosen by ?tab=. Product analytics is its own page and appears in the same strip.
export function AdminScreen({ data, tab, basePath = "/workspace/admin" }: { data: AdminData; tab: AdminTab; basePath?: string }) {
  const items = adminTabItems(basePath);
  return (
    <AppMain>
      <div className={s.page}>
        <PageHeader eyebrow="Platform admin" line1="Customers" sub="Only you can see this page. Invite a customer into an account of their own, and set each account’s plan and monthly limit. The limit covers all of that account’s client workspaces together." />
        <LinkTabs label="Admin sections" items={items} current={`${basePath}?tab=${tab}`} />
        <div className={s.body}>
          {tab === "accounts" && <WorkspacesCard workspaces={data.workspaces} />}
          {tab === "invitations" && (
            <>
              <InviteCustomerCard />
              <InvitesCard invites={data.invites} />
            </>
          )}
          {tab === "activity" && <ActiveOrganisationsCard rows={data.busiest} truncated={data.truncated} />}
          {tab === "outlier" && <OutlierPullsCard initial={data.outlierPause} />}
          {tab === "lookup" && <AnalyticsLookupCard />}
        </div>
      </div>
    </AppMain>
  );
}
