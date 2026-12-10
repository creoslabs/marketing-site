import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AppMain, PageHeader } from "@/components/app/ui";
import { BackLink } from "@/components/signal/signal-ui";
import { serverProductHref } from "@/lib/product-links";
import { getActiveOrg } from "@/lib/signal/org";
import { can } from "@/lib/signal/roles";
import { getOrgEntitlements } from "@/lib/signal/entitlements-server";
import { loadPortfolio } from "@/lib/signal/portfolio-server";
import { resolveRange } from "@/lib/signal/portfolio";
import { UpgradeCard } from "../upgrade-card";
import { PortfolioView } from "./portfolio-view";

export const metadata: Metadata = {
  title: "Portfolio overview — Signal",
  robots: { index: false, follow: false },
};

export default async function OverviewPage(props: PageProps<"/signal/overview">) {
  const org = await getActiveOrg();
  if (!org) redirect("/signal");
  // Oversight of every client is for owners and admins.
  if (!can.manageTeam(org.role)) redirect("/signal");

  const { entitlements } = await getOrgEntitlements(org.org.id);
  if (!entitlements.portfolioIntelligence) {
    return (
      <AppMain>
        <BackLink href="/signal/team?tab=workspaces">Settings</BackLink>
        <PageHeader line1="Portfolio overview" sub="Monitor creative readiness, review activity and client workspaces across your organisation." />
        <div style={{ maxWidth: 560 }}>
          <UpgradeCard
            upgradeTo="Agency Pro"
            title="See every client at a glance."
            body="The portfolio overview shows what needs attention, review activity and recurring weaknesses across all your client workspaces, with Signal Agency Pro."
          />
        </div>
      </AppMain>
    );
  }

  const sp = await props.searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? null;
  const now = new Date();
  const range = resolveRange({ range: one(sp.range), from: one(sp.from), to: one(sp.to) }, now);
  const data = await loadPortfolio(org.org.id, range, now);
  const keep = new URLSearchParams();
  for (const k of ["range", "from", "to"]) if (one(sp[k])) keep.set(k, String(one(sp[k])));

  return (
    <PortfolioView
      orgName={org.org.name}
      data={data}
      range={range}
      now={now}
      billingHref={serverProductHref(await headers(), "root", "/workspace/billing")}
      canCreate={can.manageClients(org.role)}
      canAnalyse={can.upload(org.role)}
      keep={keep}
      showTimings={one(sp.debug) === "1"}
    />
  );
}
