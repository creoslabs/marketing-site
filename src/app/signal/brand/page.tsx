import type { Metadata } from "next";
import { AppMain, Card, PageHeader } from "@/components/app/ui";
import { createAdminClient } from "@/lib/supabase/admin";
import { getActiveOrg } from "@/lib/signal/org";
import { getClientScope } from "@/lib/signal/scope";
import { atLeast } from "@/lib/signal/roles";
import { redirectToWelcomeIfNew } from "@/lib/signal/onboarding";
import { listDocuments, listProfiles } from "@/lib/signal/brand-server";
import { brandSchemaReady, MIGRATION_MESSAGE } from "@/lib/signal/brand-run";
import { getClients } from "../live-data";
import { BrandEditor } from "./brand-editor";
import { brandEditorKey } from "./brand-editor-key";

export const metadata: Metadata = { title: "Brand profile — Signal", robots: { index: false, follow: false } };

export default async function BrandPage(props: PageProps<"/signal/brand">) {
  const { client } = await props.searchParams;
  const filter = await getClientScope(client);
  await redirectToWelcomeIfNew();
  const [org, clients] = await Promise.all([getActiveOrg(), getClients()]);
  const current = clients.find((c) => c.id === filter.clientId);
  if (!org || !current) {
    return (
      <AppMain>
        <PageHeader eyebrow="Workspace" line1="Brand profile" sub="A brand profile belongs to a client workspace." />
        <Card style={{ maxWidth: 520, padding: 24 }}>
          <span style={{ fontSize: 14, color: "var(--ws-ink-60)", lineHeight: 1.5 }}>Choose a client workspace from the sidebar (or add one in Organisation settings) to set up its brand profile.</span>
        </Card>
      </AppMain>
    );
  }
  const admin = createAdminClient();
  const ready = await brandSchemaReady(admin);
  const [profiles, documents] = await Promise.all([listProfiles(admin, current.id).catch(() => []), listDocuments(admin, current.id).catch(() => [])]);
  const draft = profiles.find((p) => p.status === "draft") ?? null;
  const approved = profiles.find((p) => p.status === "approved") ?? null;
  return (
    <AppMain>
      <PageHeader eyebrow="Workspace" line1="Brand profile" line2={current.name} sub="What Signal knows about this brand. It is context for checking creative against the brand, kept separate from platform readiness and the readiness score." />
      {!ready && (
        <Card style={{ padding: 16, borderColor: "var(--ws-amber)" }}>
          <span style={{ fontSize: 14, lineHeight: 1.5 }}>{MIGRATION_MESSAGE}</span>
        </Card>
      )}
      <BrandEditor key={`${current.id}:${brandEditorKey(draft ?? approved)}`} clientId={current.id} clientName={current.name} draft={draft} approved={approved} versions={profiles} documents={documents} canEdit={atLeast(org.role, "member")} />
    </AppMain>
  );
}
