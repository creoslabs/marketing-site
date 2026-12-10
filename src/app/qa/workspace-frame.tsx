import { WsUIProvider } from "@/components/ws-ui-provider";

// The workspace palette (the shared .ws theme, not Signal's) with the toasts and confirmations the pages use, but no sidebar or session.
// Development only: every route that uses it returns 404 in production.
export function WorkspaceFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="ws" style={{ minHeight: "100vh" }}>
      <WsUIProvider>{children}</WsUIProvider>
    </div>
  );
}
