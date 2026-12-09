import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { SignalChrome } from "@/app/signal/signal-chrome";
import { WsUIProvider } from "@/components/ws-ui-provider";
import { ReportFixtureBody, fixtureVersions } from "../report/page";

export const metadata: Metadata = { title: "Shell fixture", robots: { index: false, follow: false } };

// The real Signal shell (sidebar, header, workspace switcher) around the report fixture, with made-up workspace and usage data and no session.
// Development only: 404 in production.
export default async function ShellFixture({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { versions } = await searchParams;
  return (
    <div className="ws ws-signal">
      <WsUIProvider>
        <SignalChrome
          name="Fixture User"
          email="fixture@example.com"
          initials="FU"
          scope={{
            orgId: "fixture-org",
            orgName: "Fixture Agency",
            role: "owner",
            accounts: [{ id: "fixture-org", name: "Fixture Agency", role: "owner" }],
            clients: [
              { id: "c1", name: "Client A", assetCount: 5 },
              { id: "c2", name: "Client B", assetCount: 2 },
            ],
            scope: "c1",
          }}
          showOverview
          usage={{ planLabel: "Agency Pro plan", used: 5, limit: 1000, remaining: 995, resetsOn: "1 Jan" } as never}
          initialCollapsed={false}
          canAnalyse
          newAnalysisHref="/qa/shell"
        >
          <ReportFixtureBody versions={fixtureVersions(versions)} />
        </SignalChrome>
      </WsUIProvider>
    </div>
  );
}
