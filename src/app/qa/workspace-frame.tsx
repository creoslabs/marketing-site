import { WorkspaceChrome } from "@/app/workspace/workspace-chrome";
import { cookies } from "next/headers";
import { THEME_COOKIE, parseTheme } from "@/components/app/theme-pref";
import { WsUIProvider } from "@/components/ws-ui-provider";

// The real workspace shell (sidebar, header) in the Signal skin around a page, with a made-up person and no session. Development only:
// every route that uses it returns 404 in production.
export async function WorkspaceFrame({ children }: { children: React.ReactNode }) {
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <div className="ws ws-signal" data-theme={theme} style={{ minHeight: "100vh" }}>
      <WsUIProvider showOutlier>
        <WorkspaceChrome
          name="Alex Morgan"
          email="alex@northline.co"
          initials="AM"
          isAdmin
          showOutlier
          org={{ orgId: "fixture-org", orgName: "Northline Studio", role: "owner", accounts: [{ id: "fixture-org", name: "Northline Studio", role: "owner" }] }}
          initialCollapsed={false}
        >
          {children}
        </WorkspaceChrome>
      </WsUIProvider>
    </div>
  );
}
