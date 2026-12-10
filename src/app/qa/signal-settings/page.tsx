import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { SettingsView, parseTab, type SettingsData } from "@/app/signal/team/settings-view";
import { SignalFrame } from "../signal-frame";

export const metadata: Metadata = { title: "Settings fixture", robots: { index: false, follow: false } };

// Module-level so render stays pure.
const inDays = (n: number) => new Date(Date.now() + n * 24 * 60 * 60 * 1000).toISOString();

const DATA: SettingsData = {
  org: { id: "fixture-org", name: "Northline Studio" },
  role: "owner",
  userId: "u1",
  logoUrl: null,
  organisations: [{ id: "fixture-org", name: "Northline Studio" }],
  members: [
    { userId: "u1", name: "Alex Morgan", email: "alex@northline.co", role: "owner", joinedAt: "2026-01-12" },
    { userId: "u2", name: "Priya Shah", email: "priya@northline.co", role: "admin", joinedAt: "2026-02-03" },
    { userId: "u3", name: "Jonas Weber", email: "jonas@northline.co", role: "member", joinedAt: "2026-03-18" },
    { userId: "u4", name: "Mia Torres", email: "mia@northline.co", role: "viewer", joinedAt: "2026-04-02" },
  ],
  pending: [{ id: "i1", email: "sam@brightside.agency", role: "member", expiresAt: inDays(5), link: "http://localhost:3000/invite/fixture" }],
  clients: [
    { id: "c1", name: "Solace Skincare", assetCount: 12 },
    { id: "c2", name: "Fall Capsule", assetCount: 7 },
    { id: "c3", name: "Brightside Agency", assetCount: 0 },
  ],
  archivedClients: [{ id: "c9", name: "Old Harbour Coffee", assetCount: 4 }],
  workspaceLimit: 10,
  workspacesUsed: 3,
  report: { prefs: { mode: "signal", accent: null, footer: null, contact: null, linkPreview: "private" }, plan: "agency", allowedModes: ["signal", "co_branded"] },
  allowance: { plan: "agency", limit: 100, unlimited: false, used: 42, remaining: 58, resetsOn: "2099-01-01", fraction: 0.42, state: "ok" },
  customArrangement: false,
};

// Settings on made-up data inside the real shell, with no session or database: /qa/signal-settings?tab=general|workspaces|team|branding|billing.
// ?state=empty removes the people, workspaces and invitations. Buttons here call the real API routes and will fail: nothing is saved.
// Development only: 404 in production.
export default async function SettingsFixture({ searchParams }: { searchParams: Promise<{ tab?: string; state?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { tab, state } = await searchParams;
  const data: SettingsData = state === "empty" ? { ...DATA, members: DATA.members.slice(0, 1), pending: [], clients: [], archivedClients: [], workspacesUsed: 0 } : DATA;
  return (
    <SignalFrame>
      <SettingsView data={data} tab={parseTab(tab ?? "team")} basePath="/qa/signal-settings" />
    </SignalFrame>
  );
}
