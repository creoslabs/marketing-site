import type { Metadata } from "next";
import { AppMain, PageHeader } from "@/components/app/ui";
import { getClientScope } from "@/lib/signal/scope";
import { redirectToWelcomeIfNew } from "@/lib/signal/onboarding";
import { filterByClient } from "../data";
import { getClients, getLibrary } from "../live-data";
import { OpportunityView } from "./opportunity-view";
import o from "./opportunities.module.css";
import { ClassifyPanel } from "./classify-panel";
import { getActiveOrg } from "@/lib/signal/org";
import { atLeast } from "@/lib/signal/roles";
import { uniqueCreatives } from "@/lib/signal/dashboard";
import { classificationGap, classificationState } from "@/lib/signal/library-filter";
import { isV3 } from "@/lib/signal/v3/config";
import { MAX_BACKFILL_PER_DAY } from "@/lib/signal/classify-run";
import { assetTitle } from "../presentation";

export const metadata: Metadata = { title: "Creative opportunities — Signal", robots: { index: false, follow: false } };

export default async function OpportunitiesPage(props: PageProps<"/signal/opportunities">) {
  const { client } = await props.searchParams;
  const filter = await getClientScope(client);
  await redirectToWelcomeIfNew();
  const [live, clients, org] = await Promise.all([getLibrary("none"), getClients(), getActiveOrg()]);
  const workspace = clients.find((c) => c.id === filter.key)?.name ?? null;
  const assets = filterByClient(live.assets, filter.clientId);
  // Creatives with no labels at all, one entry per file.
  // The same definition as the map and the library (classificationState): anything missing its angle or format.
  const unclassified = uniqueCreatives(assets.filter((a) => !a.archivedAt)).filter((a) => classificationState(a) !== "full");
  return (
    <AppMain>
      <div className={o.page}>
      <PageHeader eyebrow={workspace ?? "Workspace"} line1="Creative opportunities" sub="Which messaging angles and creative formats this workspace has used, and where it has not. A gap is a hypothesis to test, not a finding." />
      {unclassified.length > 0 && <ClassifyPanel items={unclassified.map((a) => ({ id: a.id, title: assetTitle(a), gap: classificationGap(a, isV3) ?? "earlier" }))} limit={MAX_BACKFILL_PER_DAY} canEdit={org ? atLeast(org.role, "member") : true} />}
      <OpportunityView assets={assets} />
      </div>
    </AppMain>
  );
}
