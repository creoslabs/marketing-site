import type { Metadata } from "next";
import { AnalyzeDropzone } from "./analyze-dropzone";
import { AppMain, Card, PageHeader } from "@/components/app/ui";
import { getActiveOrg } from "@/lib/signal/org";
import { can } from "@/lib/signal/roles";
import { getCampaigns, getClients } from "../live-data";
import { getAllowance } from "@/lib/signal/usage";
import { getClientScope } from "@/lib/signal/scope";
import { createAdminClient } from "@/lib/supabase/admin";
import { redirectToWelcomeIfNew } from "@/lib/signal/onboarding";
import { UsageMeter } from "@/components/app/usage-meter";

export const metadata: Metadata = {
  title: "Analyse creative — Signal",
  robots: { index: false, follow: false },
};

export default async function AnalyzePage(props: PageProps<"/signal/analyze">) {
  await redirectToWelcomeIfNew();
  const { client: clientParam } = await props.searchParams;
  const [org, clients, campaigns] = await Promise.all([getActiveOrg(), getClients(), getCampaigns()]);
  const scope = await getClientScope(clientParam);
  // A client chosen in the header, or in the address, is where uploads go by default.
  const requestedClient = scope.clientId ?? null;
  const scopeName = clients.find((c) => c.id === scope.clientId)?.name ?? null;
  // Read failures (say, before the latest migration) just hide the meter.
  const allowance = org ? await getAllowance(createAdminClient(), org.org.id).catch(() => null) : null;

  // Before workspaces exist (org is null) everyone can upload, as they always
  // could; afterwards viewers can only look.
  const canUpload = org ? can.upload(org.role) : true;
  const canCreateClients = org ? can.manageClients(org.role) : false;

  return (
    <AppMain>
      <div style={{ maxWidth: 1180, width: "100%", margin: "0 auto", display: "flex", flexDirection: "column", gap: 22 }}>
        <PageHeader
          actions={allowance ? <div style={{ width: 260 }}><UsageMeter allowance={allowance} compact /></div> : undefined}
          line1="Analyse creative"
          sub={[org?.org.name, scopeName, "The format is detected from the file, and each placement is assessed against its own requirements."].filter(Boolean).join(" · ")}
        />
        {canUpload && allowance?.state !== "exhausted" ? (
          <AnalyzeDropzone
            workspaceReady={Boolean(org)}
            workspaceId={org?.org.id ?? null}
            remaining={allowance ? allowance.remaining : null}
            clients={clients}
            campaigns={campaigns}
            canCreateClients={canCreateClients}
            defaultClientId={requestedClient && clients.some((c) => c.id === requestedClient) ? requestedClient : null}
          />
        ) : canUpload ? (
          <Card style={{ padding: 24, gap: 8 }}>
            <span style={{ fontSize: 16, fontWeight: 700 }}>This organisation has used its analyses for the month</span>
            <span style={{ fontSize: 14, color: "var(--ws-ink-60)", lineHeight: 1.5 }}>
              Your existing reports are still available. The allowance resets at the start of next month, or <a href="mailto:hello@creos-labs.com?subject=Signal%20usage%20limit" style={{ fontWeight: 600 }}>contact us</a> to raise it.
            </span>
          </Card>
        ) : (
          <Card style={{ padding: 24, gap: 8 }}>
            <span style={{ fontSize: 16, fontWeight: 700 }}>You have view-only access to this organisation</span>
            <span style={{ fontSize: 14, color: "var(--ws-ink-60)", lineHeight: 1.5 }}>Ask an admin to make you a member if you need to upload and analyse creative here.</span>
          </Card>
        )}
      </div>
    </AppMain>
  );
}
