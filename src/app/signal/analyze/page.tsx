import type { Metadata } from "next";
import { AnalyzeDropzone } from "./analyze-dropzone";
import { AppMain, Card } from "@/components/app/ui";
import { AnalyzeHeader } from "./analyze-header";
import a from "./analyze.module.css";
import { getActiveOrg } from "@/lib/signal/org";
import { can } from "@/lib/signal/roles";
import { carouselsEnabled } from "@/lib/signal/carousel";
import { getClients } from "../live-data";
import { getAllowance } from "@/lib/signal/usage";
import { getClientScope } from "@/lib/signal/scope";
import { createAdminClient } from "@/lib/supabase/admin";
import { redirectToWelcomeIfNew } from "@/lib/signal/onboarding";

export const metadata: Metadata = {
  title: "Analyse creative — Signal",
  robots: { index: false, follow: false },
};

export default async function AnalyzePage(props: PageProps<"/signal/analyze">) {
  await redirectToWelcomeIfNew();
  const { client: clientParam } = await props.searchParams;
  const [org, clients] = await Promise.all([getActiveOrg(), getClients()]);
  const scope = await getClientScope(clientParam);
  // A client chosen in the header, or in the address, is where uploads go by default.
  const requestedClient = scope.clientId ?? null;
  // Read failures (say, before the latest migration) just hide the meter.
  const allowance = org ? await getAllowance(createAdminClient(), org.org.id).catch(() => null) : null;

  // Before workspaces exist (org is null) everyone can upload, as they always
  // could; afterwards viewers can only look.
  const canUpload = org ? can.upload(org.role) : true;

  return (
    <AppMain>
      <div className={a.page} data-appbar="inset">
        <AnalyzeHeader />
        {canUpload && allowance?.state !== "exhausted" ? (
          <AnalyzeDropzone
            workspaceId={org?.org.id ?? null}
            remaining={allowance ? allowance.remaining : null}
            carousels={carouselsEnabled()}
            defaultClientId={requestedClient && clients.some((c) => c.id === requestedClient) ? requestedClient : null}
          />
        ) : canUpload ? (
          <Card style={{ padding: 24, gap: 8, marginTop: 24, maxWidth: 930, width: "100%" }}>
            <span style={{ fontSize: 16, fontWeight: 700 }}>This organisation has used its analyses for the month</span>
            <span style={{ fontSize: 14, color: "var(--ws-ink-60)", lineHeight: 1.5 }}>
              Your existing reports are still available. The allowance resets at the start of next month, or <a href="mailto:hello@creos-labs.com?subject=Signal%20usage%20limit" style={{ fontWeight: 600 }}>contact us</a> to raise it.
            </span>
          </Card>
        ) : (
          <Card style={{ padding: 24, gap: 8, marginTop: 24, maxWidth: 930, width: "100%" }}>
            <span style={{ fontSize: 16, fontWeight: 700 }}>You have view-only access to this organisation</span>
            <span style={{ fontSize: 14, color: "var(--ws-ink-60)", lineHeight: 1.5 }}>Ask an admin to make you a member if you need to upload and analyse creative here.</span>
          </Card>
        )}
      </div>
    </AppMain>
  );
}
