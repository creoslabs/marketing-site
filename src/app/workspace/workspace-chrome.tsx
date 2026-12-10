"use client";

import { AppShell, type SidebarGroup } from "@/components/app/AppSidebar";
import { OrgSelector } from "./org-selector";
import type { Role } from "@/lib/signal/roles";

// The same shell Signal uses, framing the parent workspace: one navigation
// system, so the two stay consistent. Only destinations that exist are listed;
// Admin appears for the platform operator alone (the page and its APIs check
// that again on the server).
function groupsFor(isAdmin: boolean): SidebarGroup[] {
  return [
    {
      label: "Organisation",
      items: [
        { href: "/workspace", label: "Overview", icon: "home", exact: true },
        { href: "/workspace/products", label: "Products", icon: "grid" },
        { href: "/workspace/team", label: "Team", icon: "users" },
        { href: "/workspace/billing", label: "Billing and subscriptions", icon: "card" },
      ],
    },
    {
      label: "Account",
      items: [
        { href: "/workspace/account", label: "Settings", icon: "sliders" },
        { href: "/workspace/integrations", label: "Integrations", icon: "external" as const },
        ...(isAdmin ? [{ href: "/workspace/admin", label: "Admin", icon: "layers" as const }] : []),
      ],
    },
  ];
}

export type OrgScope = { orgId: string | null; orgName: string; role: Role | null; accounts: { id: string; name: string; role: Role }[] };

export function WorkspaceChrome({
  name,
  email,
  initials,
  isAdmin,
  showOutlier,
  org,
  initialCollapsed,
  children,
}: {
  name: string;
  email: string;
  initials: string;
  isAdmin: boolean;
  showOutlier: boolean;
  org: OrgScope | null;
  initialCollapsed: boolean;
  children: React.ReactNode;
}) {
  return (
    <AppShell
      groups={groupsFor(isAdmin)}
      scope={org ? <OrgSelector {...org} /> : null}
      usage={null}
      user={{ name, email, initials }}
      showOutlier={showOutlier}
      initialCollapsed={initialCollapsed}
      newAnalysisHref="/signal/analyze"
      canAnalyse={false}
      scopeKey={org?.orgId ?? "none"}
      product={{ key: "workspace", name: "Creos Labs", helpSubject: "Creos Labs support" }}
      footItem={null}
    >
      {children}
    </AppShell>
  );
}
