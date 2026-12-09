import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { requirePlatformAdmin } from "@/lib/platform-admin";
import { customerInviteLink } from "@/lib/auth-signup";
import { getAllowance, getWorkspaceAllowance } from "@/lib/signal/usage";
import { sanitiseOverrides } from "@/lib/signal/entitlements";
import { isOrgPlan, type OrgPlan } from "@/app/signal/report-branding";
import { AppMain, PageHeader } from "@/components/app/ui";
import { AnalyticsLookupCard, InviteCustomerCard, InvitesCard, WorkspacesCard, type InviteRow, type WorkspaceRow } from "./admin-panels";

// Module-level so render stays pure.
const nowMs = () => Date.now();

export const metadata: Metadata = {
  title: "Admin — Creos Labs",
  robots: { index: false, follow: false },
};

// Platform operator only. Anyone else gets the ordinary "not found" page, so
// this page doesn't announce itself.
export default async function AdminPage() {
  const auth = await requirePlatformAdmin();
  if (!auth.ok) notFound();

  const admin = createAdminClient();
  const orgSelect = (columns: string) => admin.from("organisations").select(columns).order("created_at", { ascending: false }).limit(100).returns<Record<string, any>[]>(); // eslint-disable-line @typescript-eslint/no-explicit-any
  const [{ data: inviteRows }, withOverrides, { data: memberRows }] = await Promise.all([
    admin.from("customer_invites").select("id, token, email, plan, workspace_name, expires_at, accepted_at, created_at").order("created_at", { ascending: false }).limit(60),
    orgSelect("id, name, plan, monthly_analysis_limit, max_workspaces, entitlements, created_at"),
    admin.from("organisation_members").select("org_id"),
  ]);
  // Before migration 0030 there is no overrides column; the page still works without it.
  const orgRows = withOverrides.error ? (await orgSelect("id, name, plan, monthly_analysis_limit, max_workspaces, created_at")).data : withOverrides.data;

  const now = nowMs();
  const invites: InviteRow[] = (inviteRows ?? []).map((r) => ({
    id: r.id,
    email: r.email,
    plan: isOrgPlan(r.plan) ? r.plan : "trial",
    workspaceName: r.workspace_name,
    status: r.accepted_at ? "used" : new Date(r.expires_at).getTime() < now ? "expired" : "pending",
    expiresAt: r.expires_at,
    createdAt: r.created_at,
    link: r.accepted_at ? null : customerInviteLink(r.token),
  }));

  const members = new Map<string, number>();
  for (const m of memberRows ?? []) members.set(m.org_id, (members.get(m.org_id) ?? 0) + 1);
  const workspaces: WorkspaceRow[] = await Promise.all(
    (orgRows ?? []).map(async (o) => {
      const [allowance, ws] = await Promise.all([getAllowance(admin, o.id).catch(() => null), getWorkspaceAllowance(admin, o.id).catch(() => null)]);
      return {
        id: o.id,
        name: o.name,
        plan: (isOrgPlan(o.plan) ? o.plan : "brand") as OrgPlan,
        limitOverride: o.monthly_analysis_limit ?? null,
        workspaceOverride: o.max_workspaces ?? null,
        overrides: sanitiseOverrides(o.entitlements),
        workspaces: ws?.used ?? 0,
        workspaceLimit: ws?.limit ?? null,
        used: allowance?.used ?? 0,
        limit: allowance?.limit ?? 0,
        members: members.get(o.id) ?? 0,
        createdAt: o.created_at,
      };
    })
  );

  return (
    <AppMain>
      <PageHeader eyebrow="Admin · Platform" line1="Customers." line2="Invites and plans." sub="Only you can see this page. Invite a customer into an account of their own, and set each account’s plan and monthly limit. The limit covers all of that account’s client workspaces together." />
      <div style={{ display: "flex", flexDirection: "column", gap: 20, maxWidth: 980 }}>
        <InviteCustomerCard />
        <InvitesCard invites={invites} />
        <WorkspacesCard workspaces={workspaces} />
        <AnalyticsLookupCard />
      </div>
    </AppMain>
  );
}
