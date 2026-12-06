import type { Metadata } from "next";
import { AnalyzeDropzone } from "./analyze-dropzone";
import { AppMain, Card, PageHeader } from "@/components/app/ui";
import { getActiveOrg } from "@/lib/signal/org";
import { can } from "@/lib/signal/roles";
import { getCampaigns, getClients } from "../live-data";

export const metadata: Metadata = {
  title: "Analyze — Signal",
  robots: { index: false, follow: false },
};

export default async function AnalyzePage(props: PageProps<"/signal/analyze">) {
  const { client: clientParam } = await props.searchParams;
  const [org, clients, campaigns] = await Promise.all([getActiveOrg(), getClients(), getCampaigns()]);
  const requestedClient = typeof clientParam === "string" ? clientParam : null;

  // Before workspaces exist (org is null) everyone can upload, as they always
  // could; afterwards viewers can only look.
  const canUpload = org ? can.upload(org.role) : true;
  const canCreateClients = org ? can.manageClients(org.role) : false;

  return (
    <AppMain>
      <div style={{ maxWidth: 860, width: "100%", margin: "0 auto", display: "flex", flexDirection: "column", gap: 28 }}>
        <PageHeader eyebrow="01 / Analyse" line1="Analyse new creative." sub="Format is detected on upload — the right criteria set is applied automatically." />
        {canUpload ? (
          <AnalyzeDropzone
            workspaceReady={Boolean(org)}
            clients={clients}
            campaigns={campaigns}
            canCreateClients={canCreateClients}
            defaultClientId={requestedClient && clients.some((c) => c.id === requestedClient) ? requestedClient : null}
          />
        ) : (
          <Card style={{ padding: 24, gap: 8 }}>
            <span style={{ fontSize: 16, fontWeight: 700 }}>You have view-only access to this workspace</span>
            <span style={{ fontSize: 14, color: "var(--ws-ink-60)", lineHeight: 1.5 }}>Ask an admin to make you a member if you need to upload and analyse creative here.</span>
          </Card>
        )}
      </div>
    </AppMain>
  );
}
