import { WorkspaceChrome } from "@/app/workspace/workspace-chrome";
import { WsUIProvider } from "@/components/ws-ui-provider";

// The real workspace shell (sidebar, header) in the Signal skin around a page, with a made-up person and no session. Development only:
// every route that uses it returns 404 in production.
export function WorkspaceFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="ws ws-signal" style={{ minHeight: "100vh" }}>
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
