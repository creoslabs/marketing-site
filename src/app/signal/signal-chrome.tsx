"use client";

import { AppShell, type SidebarGroup, type SidebarUsage } from "@/components/app/AppSidebar";
import { Suspense } from "react";
import { usePathname } from "next/navigation";
import { ScopeSwitcher, type WorkspaceLimits } from "./scope-switcher";
import type { Role } from "@/lib/signal/roles";
import { AnalysisQueueIndicator } from "@/components/signal/analysis-queue-indicator";

// The side menu from the Signal Design File: two groups, with the file's icons. New analysis carries the ⌘ N hint. Pages the file's menu
// does not list (Brand profile, All workspaces, Integrations) are no longer in the menu; their routes still exist.
const HELP_HREF = "mailto:hello@creos-labs.com?subject=Signal%20support";

function groupsFor(canAnalyse: boolean, newAnalysisHref: string): SidebarGroup[] {
  const nav = "/brand/signal/nav";
  return [
    {
      label: "Workspace",
      items: [
        { href: "/signal/dashboard", label: "Overview", icon: "home", maskIcon: `${nav}/home.svg` },
        ...(canAnalyse ? [{ href: newAnalysisHref, label: "New analysis", icon: "plus" as const, maskIcon: `${nav}/sparkle.svg`, hint: "⌘ N" }] : []),
        { href: "/signal", label: "Creative library", icon: "grid", exact: true, alsoActiveOn: ["/signal/report"], maskIcon: `${nav}/library.svg` },
        { href: "/signal/compare", label: "Compare", icon: "copy", maskIcon: `${nav}/compare.svg` },
        { href: "/signal/insights", label: "Insights", icon: "chart", alsoActiveOn: ["/signal/benchmarks"], maskIcon: `${nav}/insights.svg` },
        { href: "/signal/opportunities", label: "Creative opportunities", icon: "grid", maskIcon: `${nav}/opportunities.svg` },
      ],
    },
    {
      label: "Account",
      items: [
        { href: "/signal/team", label: "Settings", icon: "sliders", alsoActiveOn: ["/signal/integrations", "/signal/brand", "/signal/overview"], maskIcon: `${nav}/settings.svg` },
        { href: HELP_HREF, label: "Help & resources", icon: "help", maskIcon: `${nav}/help.svg` },
      ],
    },
  ];
}

export type ScopeData = {
  orgId: string | null;
  orgName: string;
  role: Role;
  accounts: { id: string; name: string; role: Role }[];
  clients: { id: string; name: string; assetCount: number }[];
  scope: string;
};

export function SignalChrome({
  name,
  email,
  initials,
  scope,
  showOutlier,
  usage,
  initialCollapsed,
  canAnalyse,
  newAnalysisHref,
  limits = null,
  children,
}: {
  name: string;
  email: string;
  initials: string;
  scope: ScopeData | null;
  showOutlier?: boolean;
  showOverview?: boolean;
  usage: SidebarUsage | null;
  initialCollapsed: boolean;
  canAnalyse: boolean;
  newAnalysisHref: string;
  // Workspaces in use against what the plan includes.
  limits?: WorkspaceLimits | null;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  // First-time setup is a full page of its own, with no sidebar or top bar (as in the file).
  if (pathname === "/signal/welcome") return <>{children}</>;
  return (
    <AppShell
      groups={groupsFor(canAnalyse, newAnalysisHref)}
      footItem={null}
      scope={scope ? <Suspense fallback={null}><ScopeSwitcher {...scope} limits={limits} /></Suspense> : null}
      usage={usage}
      user={{ name, email, initials }}
      showOutlier={Boolean(showOutlier)}
      initialCollapsed={initialCollapsed}
      canAnalyse={canAnalyse}
      newAnalysisHref={newAnalysisHref}
      scopeKey={`${scope?.orgId ?? "none"}:${scope?.scope ?? "none"}`}
      contextLabel={scope ? (scope.clients.find((c) => c.id === scope.scope)?.name ?? scope.orgName) : undefined}
      appbarExtra={<AnalysisQueueIndicator />}
    >
      {children}
    </AppShell>
  );
}
