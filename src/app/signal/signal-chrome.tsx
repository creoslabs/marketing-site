"use client";

import { AppHeader, type AppTab } from "@/components/app/AppHeader";
import { ScopeSwitcher } from "./scope-switcher";

const TABS: AppTab[] = [
  { href: "/signal/analyze", label: "Analyse" },
  { href: "/signal", label: "Library", exact: true },
  { href: "/signal/benchmarks", label: "Benchmarks" },
  { href: "/signal/compare", label: "Compare" },
  { href: "/signal/team", label: "Settings" },
];

export type ScopeData = {
  orgId: string | null;
  workspaces: { id: string; name: string }[];
  clients: { id: string; name: string; assetCount: number }[];
  scope: string;
  totalCount: number;
  noClientCount: number;
  canUpload: boolean;
};

export function SignalChrome({ name, email, initials, scope }: { name: string; email: string; initials: string; scope: ScopeData | null }) {
  return <AppHeader product="signal" tabs={TABS} user={{ name, email, initials }} context={scope ? <ScopeSwitcher {...scope} /> : undefined} />;
}
