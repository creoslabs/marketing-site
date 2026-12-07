"use client";

import { AppHeader, type AppTab } from "@/components/app/AppHeader";
import { ScopeSwitcher } from "./scope-switcher";
import type { Role } from "@/lib/signal/roles";

// Analyse comes first: it is the thing you do most. It is a plain nav item like
// the others, not a button.
// Analyse is first and always there. Overview appears only for accounts that include
// the portfolio overview; Insights is for everyone (an account without it sees what it adds).
function tabsFor(showOverview: boolean): AppTab[] {
  return [
    { href: "/signal/analyze", label: "Analyse" },
    ...(showOverview ? [{ href: "/signal/overview", label: "Overview" }] : []),
    { href: "/signal", label: "Library", exact: true },
    { href: "/signal/insights", label: "Insights" },
    { href: "/signal/team", label: "Settings" },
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

export function SignalChrome({ name, email, initials, scope, showOutlier, showOverview = false }: { name: string; email: string; initials: string; scope: ScopeData | null; showOutlier?: boolean; showOverview?: boolean }) {
  return (
    <AppHeader
      product="signal"
      tabs={tabsFor(showOverview)}
      user={{ name, email, initials }}
      showOutlier={showOutlier}
      workspace={scope ? <ScopeSwitcher {...scope} /> : undefined}
      context={scope ? <ScopeSwitcher {...scope} /> : undefined}
    />
  );
}
