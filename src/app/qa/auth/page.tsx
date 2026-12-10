import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { LoginFixture } from "./login-fixture";
import { ForgotScreen } from "@/components/auth/forgot-screen";
import { ResetScreen } from "@/components/auth/reset-screen";
import { CustomerInviteSignup, InviteUnavailable, TeamInviteAccept, TeamInviteSignup, TeamInviteWrongAccount } from "@/components/auth/invite-views";

export const metadata: Metadata = { title: "Auth fixtures", robots: { index: false, follow: false } };

const ROLE = { roleLabel: "Member", roleBlurb: "Members can analyse creative and see reports." };

// The public sign-in, reset and invitation screens with made-up data and no session or database: /qa/auth?view=<name>.
// Submitting a form here talks to whatever Supabase the dev environment has; do not enter real credentials. Development only.
export default async function AuthFixture({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { view = "login" } = await searchParams;
  switch (view) {
    case "forgot":
      return <ForgotScreen />;
    case "forgot-sent":
      return <ForgotScreen initialSent />;
    case "reset":
      return <ResetScreen previewReady />;
    case "reset-wait":
      return <ResetScreen previewReady={false} />;
    case "invite":
      return <TeamInviteSignup token="fixture" orgName="Northline Studio" email="priya@northline.co" {...ROLE} />;
    case "invite-accept":
      return <TeamInviteAccept token="fixture" orgName="Northline Studio" {...ROLE} />;
    case "invite-wrong":
      return <TeamInviteWrongAccount orgName="Northline Studio" invitedEmail="priya@northline.co" signedInEmail="alex@northline.co" />;
    case "invite-unavailable":
      return <InviteUnavailable kind="team" />;
    case "customer":
      return <CustomerInviteSignup token="fixture" email="sam@brightside.agency" planLabel="Pro" defaultWorkspaceName="Brightside Agency" />;
    case "customer-unavailable":
      return <InviteUnavailable kind="customer" />;
    default:
      return <LoginFixture />;
  }
}
