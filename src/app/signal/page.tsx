import type { Metadata } from "next";
import { AppMain, Button, Card } from "@/components/app/ui";
import { Icon } from "@/components/app/icons";
import { getActiveOrg } from "@/lib/signal/org";
import { getClientScope } from "@/lib/signal/scope";
import { can } from "@/lib/signal/roles";
import { redirectToWelcomeIfNew } from "@/lib/signal/onboarding";
import { getUser } from "@/lib/supabase/data";
import { filterByClient } from "./data";
import { getClients, getLibrary } from "./live-data";
import { LibraryHead, LibraryView } from "./library-view";
import l from "./library-view.module.css";

export const metadata: Metadata = {
  title: "Creative library — Signal",
  robots: { index: false, follow: false },
};

export default async function LibraryPage(props: PageProps<"/signal">) {
  const { client: clientParam } = await props.searchParams;
  const filter = await getClientScope(clientParam);
  await redirectToWelcomeIfNew();

  const [live, clients, org, viewer] = await Promise.all([getLibrary(filter.clientId ?? "all"), getClients(), getActiveOrg(), getUser()]);
  // Who may delete what, as the delete route decides: an admin anything in the workspace, a member what they uploaded, a viewer nothing.
  const deleter = !viewer || !live.isLive || (org && !can.upload(org.role)) ? null : { viewerId: viewer.id, any: org ? can.deleteAnything(org.role) : false };
  const canUpload = org ? can.upload(org.role) : true;
  const assets = filterByClient(live.assets, filter.clientId);
  const analyseHref = filter.clientId ? `/signal/analyze?client=${encodeURIComponent(filter.clientId)}` : "/signal/analyze";
  const clientNames = Object.fromEntries(clients.map((c) => [c.id, c.name]));

  return (
    <AppMain>
      <div className={l.page} data-appbar="inset">
        <LibraryHead canUpload={canUpload && live.isLive} analyseHref={analyseHref} />
        {assets.length === 0 ? (
          <Card style={{ maxWidth: 520, padding: 32, gap: 14, alignItems: "flex-start", marginTop: 24 }}>
            <span style={{ width: 44, height: 44, borderRadius: "var(--ws-radius-sm)", background: "var(--ws-surface-header)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Icon name="upload" size={20} />
            </span>
            <span style={{ fontSize: 18, fontWeight: 700 }}>{live.isLive ? "Analyse your first creative" : "Signal isn’t connected to a database yet"}</span>
            <span style={{ fontSize: 14, color: "var(--ws-ink-60)", lineHeight: 1.5 }}>
              {live.isLive ? "Upload a video or static ad to see how ready it is, and what to change. Up to 500 MB per file." : "Results will show up here once it is."}
            </span>
            {live.isLive && canUpload && (
              <Button variant="primary" icon="upload" href={analyseHref}>
                Analyse creative
              </Button>
            )}
          </Card>
        ) : (
          <LibraryView rows={assets.map((asset) => ({ asset }))} clientNames={clientNames} deleter={deleter} />
        )}
      </div>
    </AppMain>
  );
}
