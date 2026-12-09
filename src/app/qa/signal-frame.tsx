import { SignalChrome } from "@/app/signal/signal-chrome";
import { WsUIProvider } from "@/components/ws-ui-provider";
import { FIXTURE_CLIENTS } from "./signal-fixture";

// The real Signal shell (sidebar, header, workspace switcher) around a screen, with made-up workspace and usage data and no session.
// Development only: every route that uses it returns 404 in production.
export function SignalFrame({ children, bare = false }: { children: React.ReactNode; bare?: boolean }) {
  return (
    <div className="ws ws-signal" style={{ minHeight: "100vh" }}>
      <WsUIProvider>
        {bare ? (
          children
        ) : (
          <SignalChrome
            name="Fixture User"
            email="fixture@example.com"
            initials="FU"
            scope={{
              orgId: "fixture-org",
              orgName: "Fixture Agency",
              role: "owner",
              accounts: [{ id: "fixture-org", name: "Fixture Agency", role: "owner" }],
              clients: FIXTURE_CLIENTS,
              scope: "c1",
            }}
            showOverview
            usage={{ planLabel: "Agency Pro", used: 42, limit: 1000, remaining: 958, resetsOn: "1 Jan", state: "ok" }}
            initialCollapsed={false}
            canAnalyse
            newAnalysisHref="/qa/analyze"
          >
            {children}
          </SignalChrome>
        )}
      </WsUIProvider>
    </div>
  );
}
