import type { Metadata } from "next";
import { AnalyzeDropzone } from "./analyze-dropzone";
import { AppMain, Card, PageHeader } from "@/components/app/ui";
import { getActiveOrg } from "@/lib/signal/org";
import { can } from "@/lib/signal/roles";
import { getCampaigns, getClients } from "../live-data";
import { getAllowance } from "@/lib/signal/usage";
import { createAdminClient } from "@/lib/supabase/admin";
import { UsageMeter } from "@/components/app/usage-meter";

export const metadata: Metadata = {
  title: "Analyze — Signal",
  robots: { index: false, follow: false },
};

export default async function AnalyzePage(props: PageProps<"/signal/analyze">) {
  const { client: clientParam } = await props.searchParams;
  const [org, clients, campaigns] = await Promise.all([getActiveOrg(), getClients(), getCampaigns()]);
  const requestedClient = typeof clientParam === "string" ? clientParam : null;
  // Read failures (say, before the latest migration) just hide the meter.
  const allowance = org ? await getAllowance(createAdminClient(), org.org.id).catch(() => null) : null;

  // Before workspaces exist (org is null) everyone can upload, as they always
  // could; afterwards viewers can only look.
  const canUpload = org ? can.upload(org.role) : true;
  const canCreateClients = org ? can.manageClients(org.role) : false;

  return (
    <AppMain>
      <div style={{ maxWidth: 860, width: "100%", margin: "0 auto", display: "flex", flexDirection: "column", gap: 28 }}>
        <PageHeader eyebrow="01 / Analyse" line1="Analyse new creative." sub="Format is detected on upload — the right criteria set is applied automatically." />
        {allowance && (
          <Card style={{ padding: 18 }}>
            <UsageMeter allowance={allowance} compact />
          </Card>
        )}
        {canUpload && allowance?.state !== "exhausted" ? (
          <AnalyzeDropzone
            workspaceReady={Boolean(org)}
            clients={clients}
            campaigns={campaigns}
            canCreateClients={canCreateClients}
            defaultClientId={requestedClient && clients.some((c) => c.id === requestedClient) ? requestedClient : null}
          />
        ) : canUpload ? (
          <Card style={{ padding: 24, gap: 8 }}>
            <span style={{ fontSize: 16, fontWeight: 700 }}>This workspace has used its analyses for the month</span>
            <span style={{ fontSize: 14, color: "var(--ws-ink-60)", lineHeight: 1.5 }}>
              Your existing reports are still available. The allowance resets at the start of next month, or <a href="mailto:hello@creos-labs.com?subject=Signal%20usage%20limit" style={{ fontWeight: 600 }}>contact us</a> to raise it.
            </span>
          </Card>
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
