import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { getUser, getDisplayName } from "@/lib/supabase/data";
import { outlierVisible } from "@/lib/outlier-access";
import { OutlierChrome } from "./outlier-chrome";
import { WsUIProvider } from "@/components/ws-ui-provider";
import { SIDEBAR_COOKIE } from "@/components/app/sidebar-pref";
import { THEME_COOKIE, parseTheme } from "@/components/app/theme-pref";
import { getJobs } from "./live-data";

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

// Outlier wears Signal's look (Signal Design File v2, dark and light): the owner's decision of 2026-12-13, docs/outlier-design-audit.md.
export default async function OutlierLayout({ children }: { children: React.ReactNode }) {
  const [user, { jobs }, jar] = await Promise.all([getUser(), getJobs(), cookies()]);
  if (!user) {
    redirect("/login");
  }
  // Not offered to customers yet.
  if (!outlierVisible(user.email)) redirect("/workspace");

  const runningCount = jobs.filter((j) => j.state === "running").length;
  const name = getDisplayName(user);
  const email = user?.email ?? "";

  return (
    <div className="ws ws-signal" data-theme={parseTheme(jar.get(THEME_COOKIE)?.value)}>
      <WsUIProvider showOutlier>
        <OutlierChrome runningCount={runningCount} name={name} email={email} initials={deriveInitials(name)} showOutlier initialCollapsed={jar.get(SIDEBAR_COOKIE)?.value === "collapsed"}>
          {children}
        </OutlierChrome>
      </WsUIProvider>
    </div>
  );
}
