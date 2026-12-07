import { redirect } from "next/navigation";
import { getUser, getDisplayName } from "@/lib/supabase/data";
import { SignalChrome, type ScopeData } from "./signal-chrome";
import { getActiveOrg, getMemberships } from "@/lib/signal/org";
import { can } from "@/lib/signal/roles";
import { getAssetCounts, getClients } from "./live-data";
import { getClientScope } from "@/lib/signal/scope";
import { WsUIProvider } from "@/components/ws-ui-provider";

function deriveInitials(name: string) {
  return (
    name
      .split(" ")
      .filter(Boolean)
      .map((part) => part[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "?"
  );
}

export default async function SignalLayout({ children }: { children: React.ReactNode }) {
  const user = await getUser();
  if (!user) {
    redirect("/login");
  }
  const name = getDisplayName(user);
  const email = user?.email ?? "";
  const initials = deriveInitials(name);

  // The workspace and client shown in the bar under the header. Null before
  // workspaces exist, when there is nothing to switch between.
  const [org, memberships, clients, scope, counts] = await Promise.all([getActiveOrg(), getMemberships(), getClients(), getClientScope(), getAssetCounts()]);
  const scopeData: ScopeData | null = org
    ? {
        orgId: org.org.id,
        orgName: org.org.name,
        role: org.role,
        accounts: (memberships ?? []).map((m) => ({ id: m.org.id, name: m.org.name, role: m.role })),
        clients,
        scope: scope.key,
        totalCount: counts.total,
        noClientCount: counts.noClient,
        canUpload: can.upload(org.role),
      }
    : null;

  return (
    <div className="ws">
      <WsUIProvider>
        <SignalChrome name={name} email={email} initials={initials} scope={scopeData} />
        {children}
      </WsUIProvider>
    </div>
  );
}
