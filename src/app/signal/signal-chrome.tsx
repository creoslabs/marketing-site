"use client";

import { AppHeader, type AppTab } from "@/components/app/AppHeader";
import { ScopeSwitcher } from "./scope-switcher";
import type { Role } from "@/lib/signal/roles";

// Analysing is a button, not a tab: it is the thing you do most, and it sits at
// the right of the header (or in the bar under it on narrow screens).
const TABS: AppTab[] = [
  { href: "/signal", label: "Library", exact: true },
  { href: "/signal/team", label: "Settings" },
];

export type ScopeData = {
  orgId: string | null;
  orgName: string;
  role: Role;
  accounts: { id: string; name: string; role: Role }[];
  clients: { id: string; name: string; assetCount: number }[];
  scope: string;
  totalCount: number;
  noClientCount: number;
};

export function SignalChrome({ name, email, initials, scope }: { name: string; email: string; initials: string; scope: ScopeData | null }) {
  return (
    <AppHeader
      product="signal"
      tabs={TABS}
      user={{ name, email, initials }}
      workspace={scope ? <ScopeSwitcher {...scope} /> : undefined}
      context={scope ? <ScopeSwitcher {...scope} /> : undefined}
    />
  );
}
