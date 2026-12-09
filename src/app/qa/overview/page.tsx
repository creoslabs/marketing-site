import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { AppMain } from "@/components/app/ui";
import { DashboardView } from "@/app/signal/dashboard/dashboard-view";
import { SignalFrame } from "../signal-frame";
import { FIXTURE_CAMPAIGNS, fixtureAssets, fixtureWeaknesses } from "../signal-fixture";

export const metadata: Metadata = { title: "Overview fixture", robots: { index: false, follow: false } };

// The Overview on synthetic data, inside the real shell, with no session or database. Development only: 404 in production.
export default function OverviewFixture() {
  if (process.env.NODE_ENV === "production") notFound();
  const assets = fixtureAssets().filter((a) => a.clientId === "c1");
  return (
    <SignalFrame>
      <AppMain>
        <DashboardView assets={assets} weaknesses={fixtureWeaknesses()} pending={0} workspace="Client A" filters={{ range: "all", campaign: null, campaigns: FIXTURE_CAMPAIGNS }} filtered={false} />
      </AppMain>
    </SignalFrame>
  );
}
