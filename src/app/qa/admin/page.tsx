import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { AdminScreen, parseAdminTab, type AdminData } from "@/app/workspace/admin/admin-screen";
import { WorkspaceFrame } from "../workspace-frame";

export const metadata: Metadata = { title: "Admin fixture", robots: { index: false, follow: false } };

// Module-level so render stays pure.
const ago = (d: number) => new Date(Date.now() - d * 86400000).toISOString();
const inDays = (d: number) => new Date(Date.now() + d * 86400000).toISOString();

const DATA: AdminData = {
  truncated: false,
  outlierPause: { paused: false, note: null, since: null, source: null },
  busiest: [
    { id: "o1", name: "Northline Studio", plan: "agency", members: 4, workspaces: 3, analyses: 42, last: ago(0) },
    { id: "o2", name: "Brightside Agency", plan: "agency_pro", members: 9, workspaces: 7, analyses: 31, last: ago(1) },
    { id: "o3", name: "Meridian Travel", plan: "brand", members: 2, workspaces: 1, analyses: 6, last: ago(9) },
  ],
  invites: [
    { id: "i1", email: "sam@harbour.agency", plan: "agency", workspaceName: "Harbour", status: "pending", expiresAt: inDays(9), createdAt: ago(5), link: "http://localhost:3000/invite/customer/fixture" },
    { id: "i2", email: "lee@fallcapsule.co", plan: "trial", workspaceName: null, status: "used", expiresAt: inDays(-2), createdAt: ago(20), link: null },
    { id: "i3", email: "kim@oldco.com", plan: "brand", workspaceName: "Old Co", status: "expired", expiresAt: inDays(-10), createdAt: ago(30), link: "http://localhost:3000/invite/customer/expired" },
  ],
  workspaces: [
    { id: "o1", name: "Northline Studio", plan: "agency", limitOverride: null, workspaceOverride: null, overrides: {}, workspaces: 3, workspaceLimit: 10, used: 42, limit: 100, members: 4, createdAt: ago(120), billingOnline: true, subscription: { status: "active", cancelAt: null } },
    { id: "o2", name: "Brightside Agency", plan: "agency_pro", limitOverride: 600, workspaceOverride: null, overrides: { portfolioIntelligence: true }, workspaces: 7, workspaceLimit: null, used: 188, limit: 600, members: 9, createdAt: ago(200), billingOnline: true, subscription: { status: "past_due", cancelAt: null } },
    { id: "o3", name: "Meridian Travel", plan: "brand", limitOverride: null, workspaceOverride: null, overrides: {}, workspaces: 1, workspaceLimit: 1, used: 6, limit: 25, members: 2, createdAt: ago(14), billingOnline: false, subscription: null },
  ],
};

// Platform admin on made-up accounts, in the workspace palette, with no session or database: /qa/admin?tab=accounts|invitations|activity|outlier|lookup.
// Buttons call the real admin API and will fail. Development only: 404 in production.
export default async function AdminFixture({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { tab } = await searchParams;
  return (
    <WorkspaceFrame>
      <AdminScreen data={DATA} tab={parseAdminTab(tab)} basePath="/qa/admin" />
    </WorkspaceFrame>
  );
}
