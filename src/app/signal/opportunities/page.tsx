import type { Metadata } from "next";
import { AppMain, PageHeader } from "@/components/app/ui";
import { getClientScope } from "@/lib/signal/scope";
import { redirectToWelcomeIfNew } from "@/lib/signal/onboarding";
import { filterByClient } from "../data";
import { getClients, getLibrary } from "../live-data";
import { OpportunityView } from "./opportunity-view";

export const metadata: Metadata = { title: "Creative opportunities — Signal", robots: { index: false, follow: false } };

export default async function OpportunitiesPage(props: PageProps<"/signal/opportunities">) {
  const { client } = await props.searchParams;
  const filter = await getClientScope(client);
  await redirectToWelcomeIfNew();
  const [live, clients] = await Promise.all([getLibrary(), getClients()]);
  const workspace = clients.find((c) => c.id === filter.key)?.name ?? null;
  return (
    <AppMain>
      <PageHeader eyebrow={workspace ?? "Workspace"} line1="Creative opportunities" sub="Which messaging angles and creative formats this workspace has used, and where it has not. A gap is a hypothesis to test, not a finding." />
      <OpportunityView assets={filterByClient(live.assets, filter.clientId)} />
    </AppMain>
  );
}
