import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { getUser, getDisplayName } from "@/lib/supabase/data";
import { outlierVisible } from "@/lib/outlier-access";
import { WorkspaceChrome, type OrgScope } from "./workspace-chrome";
import { WsUIProvider } from "@/components/ws-ui-provider";
import { isPlatformAdminEmail } from "@/lib/platform-admin";
import { getActiveOrg, getMemberships } from "@/lib/signal/org";
import { SIDEBAR_COOKIE } from "@/components/app/sidebar-pref";
import { THEME_COOKIE, parseTheme } from "@/components/app/theme-pref";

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

export default async function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getUser();

  if (!user) {
    redirect("/login");
  }

  const email = user?.email ?? "";
  const name = getDisplayName(user);
  const initials = deriveInitials(name);

  const [active, memberships, jar] = await Promise.all([getActiveOrg().catch(() => null), getMemberships().catch(() => null), cookies()]);
  // Null before organisations exist (migration 0024), when there is nothing to choose between.
  const org: OrgScope | null = active
    ? { orgId: active.org.id, orgName: active.org.name, role: active.role, accounts: (memberships ?? []).map((m) => ({ id: m.org.id, name: m.org.name, role: m.role })) }
    : null;

  return (
    <div className="ws ws-signal" data-theme={parseTheme(jar.get(THEME_COOKIE)?.value)}>
      <WsUIProvider showOutlier={outlierVisible(email)}>
        <WorkspaceChrome name={name} email={email} initials={initials} isAdmin={isPlatformAdminEmail(email)} showOutlier={outlierVisible(email)} org={org} initialCollapsed={jar.get(SIDEBAR_COOKIE)?.value === "collapsed"}>
          {children}
        </WorkspaceChrome>
      </WsUIProvider>
    </div>
  );
}
