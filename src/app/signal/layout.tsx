import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { getUser, getDisplayName } from "@/lib/supabase/data";
import { outlierVisible } from "@/lib/outlier-access";
import { SignalChrome, type ScopeData } from "./signal-chrome";
import { getActiveOrg, getMemberships } from "@/lib/signal/org";
import { getClients } from "./live-data";
import { getClientScope } from "@/lib/signal/scope";
import { can } from "@/lib/signal/roles";
import { getOrgEntitlements } from "@/lib/signal/entitlements-server";
import { WsUIProvider } from "@/components/ws-ui-provider";
import type { SidebarUsage } from "@/components/app/AppSidebar";
import { SIDEBAR_COOKIE } from "@/components/app/sidebar-pref";
import { THEME_COOKIE, parseTheme } from "@/components/app/theme-pref";
import { getAllowance, getWorkspaceAllowance } from "@/lib/signal/usage";
import { createAdminClient } from "@/lib/supabase/admin";
import { PLAN_LABEL } from "@/app/signal/report-branding";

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
  const [org, memberships, clients, scope] = await Promise.all([getActiveOrg(), getMemberships(), getClients(), getClientScope()]);
  const scopeData: ScopeData | null = org
    ? {
        orgId: org.org.id,
        orgName: org.org.name,
        role: org.role,
        accounts: (memberships ?? []).map((m) => ({ id: m.org.id, name: m.org.name, role: m.role })),
        clients,
        scope: scope.key,
      }
    : null;

  // The portfolio overview is for owners and admins of an account that includes it.
  const loadedEntitlements = org ? await getOrgEntitlements(org.org.id) : null;
  const showOverview = org && loadedEntitlements && can.manageTeam(org.role) ? loadedEntitlements.entitlements.portfolioIntelligence : false;

  // This month's analyses, from the same backend allowance as the billing page: shared by every workspace in the organisation.
  // A read failure hides the block rather than showing a made-up number.
  const adminDb = createAdminClient();
  const [allowance, wsAllowance] = org ? await Promise.all([getAllowance(adminDb, org.org.id, new Date(), loadedEntitlements ?? undefined).catch(() => null), getWorkspaceAllowance(adminDb, org.org.id, loadedEntitlements ?? undefined).catch(() => null)]) : [null, null];
  const usage: SidebarUsage | null = allowance
    ? { planLabel: PLAN_LABEL[allowance.plan], used: allowance.used, limit: allowance.unlimited ? null : allowance.limit, remaining: allowance.unlimited ? null : allowance.remaining, resetsOn: allowance.resetsOn, state: allowance.state }
    : null;
  const jar = await cookies();
  const initialCollapsed = jar.get(SIDEBAR_COOKIE)?.value === "collapsed";
  const theme = parseTheme(jar.get(THEME_COOKIE)?.value);

  return (
    <div className="ws ws-signal" data-theme={theme}>
      <WsUIProvider showOutlier={outlierVisible(email)}>
        <SignalChrome name={name} email={email} initials={initials} scope={scopeData} showOutlier={outlierVisible(email)} showOverview={showOverview} usage={usage} initialCollapsed={initialCollapsed} canAnalyse={org ? can.upload(org.role) : true} newAnalysisHref="/signal/analyze" limits={wsAllowance ? { used: wsAllowance.used, limit: wsAllowance.limit, canAdd: wsAllowance.canAdd } : null}>
          {children}
        </SignalChrome>
      </WsUIProvider>
    </div>
  );
}
