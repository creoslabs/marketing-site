"use client";

import { AppShell, type SidebarGroup } from "@/components/app/AppSidebar";

// Outlier in the shell Signal and the workspace pages use (Signal Design File v2: sidebar, header, both themes). The file draws no
// Outlier menu, so the groups follow Signal's: the product's pages under "Workspace", connections and help under "Account".
const HELP_HREF = "mailto:hello@creos-labs.com?subject=Outlier%20support";

function groupsFor(runningCount: number): SidebarGroup[] {
  const nav = "/brand/signal/nav";
  return [
    {
      label: "Workspace",
      items: [
        { href: "/outlier", label: "Home", icon: "home", exact: true, alsoActiveOn: ["/outlier/repurpose"], maskIcon: `${nav}/home.svg` },
        { href: "/outlier/feed", label: "Feed", icon: "grid", alsoActiveOn: ["/outlier/video", "/outlier/tags"], maskIcon: `${nav}/library.svg` },
        { href: "/outlier/trends", label: "Trends", icon: "chart", maskIcon: `${nav}/insights.svg` },
        { href: "/outlier/creators", label: "Creators", icon: "users" },
        { href: "/outlier/favourites", label: "Favourites", icon: "folder" },
        // The count of pulls running now, in the row's key-hint box: the one number here a person acts on.
        { href: "/outlier/progress", label: "Progress", icon: "refresh", hint: runningCount > 0 ? String(runningCount) : undefined },
      ],
    },
    {
      label: "Account",
      items: [
        { href: "/outlier/integrations", label: "Integrations", icon: "external" },
        { href: HELP_HREF, label: "Help & resources", icon: "help", maskIcon: `${nav}/help.svg` },
      ],
    },
  ];
}

export function OutlierChrome({
  runningCount,
  name,
  email,
  initials,
  showOutlier,
  initialCollapsed,
  children,
}: {
  runningCount: number;
  name: string;
  email: string;
  initials: string;
  showOutlier: boolean;
  initialCollapsed: boolean;
  children: React.ReactNode;
}) {
  return (
    <AppShell
      groups={groupsFor(runningCount)}
      scope={null}
      usage={null}
      user={{ name, email, initials }}
      showOutlier={showOutlier}
      initialCollapsed={initialCollapsed}
      newAnalysisHref="/outlier/feed"
      canAnalyse={false}
      scopeKey="outlier"
      product={{ key: "outlier", name: "Outlier", helpSubject: "Outlier support" }}
      footItem={null}
    >
      {children}
    </AppShell>
  );
}
