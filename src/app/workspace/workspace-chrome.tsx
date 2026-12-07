"use client";

import { AppHeader, type AppTab } from "@/components/app/AppHeader";

const TABS: AppTab[] = [
  { href: "/workspace", label: "Overview", exact: true },
  { href: "/workspace/account", label: "Account" },
  { href: "/workspace/billing", label: "Billing" },
];

// The Admin tab is for the platform operator only; the page and every API behind
// it check that again on the server.
export function WorkspaceChrome({ name, email, initials, isAdmin, showOutlier }: { name: string; email: string; initials: string; isAdmin?: boolean; showOutlier?: boolean }) {
  const tabs = isAdmin ? [...TABS, { href: "/workspace/admin", label: "Admin" }] : TABS;
  return <AppHeader product="workspace" tabs={tabs} user={{ name, email, initials }} showOutlier={showOutlier} />;
}
