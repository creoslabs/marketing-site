"use client";

import { AppHeader, type AppTab } from "@/components/app/AppHeader";
import { ScopeSwitcher } from "./scope-switcher";
import type { Role } from "@/lib/signal/roles";

// Analyse comes first: it is the thing you do most. It is a plain nav item like
// the others, not a button.
const TABS: AppTab[] = [
  { href: "/signal/analyze", label: "Analyse" },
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
