import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { requirePlatformAdmin } from "@/lib/platform-admin";
import { customerInviteLink } from "@/lib/auth-signup";
import { getAllowance, getWorkspaceAllowance } from "@/lib/signal/usage";
import { sanitiseOverrides } from "@/lib/signal/entitlements";
import { isOrgPlan, type OrgPlan } from "@/app/signal/report-branding";
import type { ActiveOrgRow, InviteRow, WorkspaceRow } from "./admin-panels";
import { getOutlierPause } from "@/lib/outlier/pause";
import { AdminScreen, parseAdminTab } from "./admin-screen";

// Module-level so render stays pure.
const nowMs = () => Date.now();

export const metadata: Metadata = {
  title: "Admin — Creos Labs",
  robots: { index: false, follow: false },
};

// Platform operator only. Anyone else gets the ordinary "not found" page, so
// this page doesn't announce itself.
export default async function AdminPage(props: PageProps<"/workspace/admin">) {
  const { tab } = await props.searchParams;
  const auth = await requirePlatformAdmin();
  if (!auth.ok) notFound();

  const admin = createAdminClient();
  const orgSelect = (columns: string) => admin.from("organisations").select(columns).order("created_at", { ascending: false }).limit(100).returns<Record<string, any>[]>(); // eslint-disable-line @typescript-eslint/no-explicit-any
  const STRIPE_COLUMNS = "id, stripe_subscription_id, subscription_status, subscription_cancel_at";
  const [{ data: inviteRows }, withOverrides, { data: memberRows }, withBilling] = await Promise.all([
    admin.from("customer_invites").select("id, token, email, plan, workspace_name, expires_at, accepted_at, created_at").order("created_at", { ascending: false }).limit(60),
    orgSelect("id, name, plan, monthly_analysis_limit, max_workspaces, entitlements, created_at"),
    admin.from("organisation_members").select("org_id"),
    orgSelect(`${STRIPE_COLUMNS}, billing_online`),
  ]);
  // Billing columns: before migration 0045 there is no "Can pay online" switch, and before 0044 no Stripe state either.
  const billingRows = withBilling.error ? ((await orgSelect(STRIPE_COLUMNS)).data ?? []) : (withBilling.data ?? []);
  const billingById = new Map(billingRows.map((b) => [b.id as string, b]));
  const switchExists = !withBilling.error;
  // Analyses in the last 30 days, counted the way plan limits count them (anything not failed), to rank the busiest organisations.
  const since = new Date(nowMs() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const { data: assetRows } = await admin.from("signal_assets").select("org_id, created_at").gte("created_at", since).neq("status", "failed").order("created_at", { ascending: false }).limit(5000).returns<{ org_id: string | null; created_at: string }[]>();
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
        billingOnline: switchExists ? billingById.get(o.id)?.billing_online === true : null,
        subscription: billingById.get(o.id)?.stripe_subscription_id
          ? { status: billingById.get(o.id)?.subscription_status ?? null, cancelAt: billingById.get(o.id)?.subscription_cancel_at ?? null }
          : null,
      };
    })
  );

  const activity = new Map<string, { analyses: number; last: string }>();
  for (const a of assetRows ?? []) {
    if (!a.org_id) continue;
    const cur = activity.get(a.org_id);
    activity.set(a.org_id, { analyses: (cur?.analyses ?? 0) + 1, last: cur && cur.last > a.created_at ? cur.last : a.created_at });
  }
  const busiest: ActiveOrgRow[] = workspaces
    .map((w) => ({ id: w.id, name: w.name, plan: w.plan, members: w.members, workspaces: w.workspaces, analyses: activity.get(w.id)?.analyses ?? 0, last: activity.get(w.id)?.last ?? null }))
    .filter((r) => r.analyses > 0)
    .sort((a, b) => b.analyses - a.analyses)
    .slice(0, 10);

  const outlierPause = await getOutlierPause(admin);
  return <AdminScreen data={{ busiest, truncated: (assetRows?.length ?? 0) >= 5000, invites, workspaces, outlierPause }} tab={parseAdminTab(typeof tab === "string" ? tab : undefined)} />;
}
