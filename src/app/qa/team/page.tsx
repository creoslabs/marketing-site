import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { TeamScreen } from "@/app/workspace/team/team-screen";
import { WorkspaceFrame } from "../workspace-frame";

export const metadata: Metadata = { title: "Team fixture", robots: { index: false, follow: false } };

// Module-level so render stays pure.
const inDays = (d: number) => new Date(Date.now() + d * 86400000).toISOString();

// The workspace Team page on made-up people inside the real workspace shell: /qa/team. Buttons call the real API and will fail.
// Development only: 404 in production.
export default async function TeamFixture() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <WorkspaceFrame>
      <TeamScreen
        org={{ id: "fixture-org", name: "Northline Studio" }}
        role="owner"
        userId="u1"
        logoUrl={null}
        organisations={[{ id: "fixture-org", name: "Northline Studio" }]}
        members={[
          { userId: "u1", name: "Alex Morgan", email: "alex@northline.co", role: "owner", joinedAt: "2026-01-12" },
          { userId: "u2", name: "Priya Shah", email: "priya@northline.co", role: "admin", joinedAt: "2026-02-03" },
          { userId: "u3", name: "Jonas Weber", email: "jonas@northline.co", role: "member", joinedAt: "2026-03-18" },
        ]}
        pending={[{ id: "i1", email: "sam@brightside.agency", role: "member", expiresAt: inDays(5), link: "http://localhost:3000/invite/fixture" }]}
      />
    </WorkspaceFrame>
  );
}
