"use client";

import { AppShell, type SidebarGroup, type SidebarUsage } from "@/components/app/AppSidebar";
import { Suspense } from "react";
import { usePathname } from "next/navigation";
import { ScopeSwitcher, type WorkspaceLimits } from "./scope-switcher";
import type { Role } from "@/lib/signal/roles";

// Only what exists and what this person can use. Workspace pages first, then the organisation. Every destination here is a real
// page; there are no placeholders for features that are not built.
function groupsFor(showOverview: boolean): SidebarGroup[] {
  return [
    {
      // The three places people work in every day.
      label: "Workspace",
      items: [
        { href: "/signal/dashboard", label: "Overview", icon: "home" },
        { href: "/signal", label: "Creative library", icon: "grid", exact: true, alsoActiveOn: ["/signal/report"] },
        { href: "/signal/insights", label: "Insights", icon: "chart" },
      ],
    },
    {
      // Used less often, and reached in context as well: a comparison starts from selecting creatives in the library or from a report.
      label: "Workspace tools",
      items: [
        { href: "/signal/compare", label: "Comparisons", icon: "copy" },
        { href: "/signal/opportunities", label: "Creative opportunities", icon: "layers" as const },
        { href: "/signal/brand", label: "Brand profile", icon: "file" },
      ],
    },
    {
      label: "Organisation",
      items: [
        ...(showOverview ? [{ href: "/signal/overview", label: "All workspaces", icon: "folder" as const }] : []),
        { href: "/signal/integrations", label: "Integrations", icon: "external" as const },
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
  showOverview = false,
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
      groups={groupsFor(showOverview)}
      scope={scope ? <Suspense fallback={null}><ScopeSwitcher {...scope} limits={limits} /></Suspense> : null}
      usage={usage}
      user={{ name, email, initials }}
      showOutlier={Boolean(showOutlier)}
      initialCollapsed={initialCollapsed}
      canAnalyse={canAnalyse}
      newAnalysisHref={newAnalysisHref}
      scopeKey={`${scope?.orgId ?? "none"}:${scope?.scope ?? "none"}`}
      contextLabel={scope ? (scope.clients.find((c) => c.id === scope.scope)?.name ?? scope.orgName) : undefined}
    >
      {children}
    </AppShell>
  );
}
