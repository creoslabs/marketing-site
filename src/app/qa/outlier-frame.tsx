import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { OutlierChrome } from "@/app/outlier/outlier-chrome";
import { WsUIProvider } from "@/components/ws-ui-provider";
import { THEME_COOKIE, parseTheme } from "@/components/app/theme-pref";
import { FIXTURE_JOBS } from "./outlier-fixture";

// The real Outlier shell (sidebar, header, theme control) around a rebuilt screen, with a made-up person and no session.
// Development only: every route that uses it returns 404 in production.
export async function OutlierFrame({ children }: { children: React.ReactNode }) {
  if (process.env.NODE_ENV === "production") notFound();
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <div className="ws ws-signal" data-theme={theme} style={{ minHeight: "100vh" }}>
      <WsUIProvider showOutlier>
        <OutlierChrome runningCount={FIXTURE_JOBS.filter((j) => j.state === "running").length} name="Alex Morgan" email="alex@northline.co" initials="AM" showOutlier initialCollapsed={false}>
          {children}
        </OutlierChrome>
      </WsUIProvider>
    </div>
  );
}
