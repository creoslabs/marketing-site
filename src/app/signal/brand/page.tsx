import type { Metadata } from "next";
import { createAdminClient } from "@/lib/supabase/admin";
import { getActiveOrg } from "@/lib/signal/org";
import { getClientScope } from "@/lib/signal/scope";
import { atLeast } from "@/lib/signal/roles";
import { redirectToWelcomeIfNew } from "@/lib/signal/onboarding";
import { listDocuments, listProfiles } from "@/lib/signal/brand-server";
import { brandSchemaReady, MIGRATION_MESSAGE } from "@/lib/signal/brand-run";
import { getClients } from "../live-data";
import { BrandScreen } from "./brand-screen";

export const metadata: Metadata = { title: "Brand profile — Signal", robots: { index: false, follow: false } };

export default async function BrandPage(props: PageProps<"/signal/brand">) {
  const { client } = await props.searchParams;
  const filter = await getClientScope(client);
  await redirectToWelcomeIfNew();
  const [org, clients] = await Promise.all([getActiveOrg(), getClients()]);
  const current = clients.find((c) => c.id === filter.clientId);
  if (!org || !current) return <BrandScreen state="no-client" />;
  const admin = createAdminClient();
  const ready = await brandSchemaReady(admin);
  const [profiles, documents] = await Promise.all([listProfiles(admin, current.id).catch(() => []), listDocuments(admin, current.id).catch(() => [])]);
  return <BrandScreen state="ready" clientId={current.id} clientName={current.name} schemaReady={ready} migrationMessage={MIGRATION_MESSAGE} profiles={profiles} documents={documents} canEdit={atLeast(org.role, "member")} />;
}
