import type { ReactNode } from "react";
import { AuthIntro, AuthLink, AuthLinks, AuthNote, AuthShell } from "@/components/signal/auth";
import { InviteSignup } from "@/components/invite-signup";
import { AcceptInvite } from "@/app/invite/[token]/accept-invite";

// The screens of the invitation flow as plain views, so the pages (which read the database) and the design fixture (which cannot)
// render exactly the same thing.

export function InviteUnavailable({ kind }: { kind: "team" | "customer" }) {
  return (
    <AuthShell>
      <AuthIntro title="This invitation isn’t available" lede={kind === "team" ? "It may have expired, been cancelled, or already been used. Ask whoever invited you to send a new one." : "It may have expired or already been used. Ask whoever invited you for a new one."} />
      <AuthLinks>{kind === "team" ? <AuthLink href="/workspace" strong>Go to your workspace →</AuthLink> : <AuthLink href="/login" strong>Sign in →</AuthLink>}</AuthLinks>
    </AuthShell>
  );
}

function RoleLine({ roleLabel, roleBlurb, extra }: { roleLabel: string; roleBlurb: string; extra?: ReactNode }) {
  return (
    <>
      You’ve been invited as a <b>{roleLabel.toLowerCase()}</b>. {roleBlurb} {extra}
    </>
  );
}

// Not signed in: an invitation is how a new person gets an account, so offer to create one for the invited address.
export function TeamInviteSignup({ token, orgName, email, roleLabel, roleBlurb }: { token: string; orgName: string; email: string; roleLabel: string; roleBlurb: string }) {
  return (
    <AuthShell>
      <AuthIntro kicker="Invitation" title={`Join ${orgName} on Signal`} lede={<RoleLine roleLabel={roleLabel} roleBlurb={roleBlurb} extra="Create your account to accept." />} />
      <InviteSignup kind="team" token={token} email={email} orgName={orgName} />
      <AuthNote>
        Already have an account? <AuthLink href={`/login?next=${encodeURIComponent(`/invite/${token}`)}`} strong>Sign in</AuthLink>
      </AuthNote>
    </AuthShell>
  );
}

// The invitation is for one address; someone signed in as another can't use it.
export function TeamInviteWrongAccount({ orgName, invitedEmail, signedInEmail }: { orgName: string; invitedEmail: string; signedInEmail: string }) {
  return (
    <AuthShell>
      <AuthIntro title={`Sign in as ${invitedEmail}`} lede={`This invitation to ${orgName} was sent to ${invitedEmail}, but you’re signed in as ${signedInEmail}. Sign out and sign back in with the invited address to accept it.`} />
    </AuthShell>
  );
}

export function TeamInviteAccept({ token, orgName, roleLabel, roleBlurb }: { token: string; orgName: string; roleLabel: string; roleBlurb: string }) {
  return (
    <AuthShell>
      <AuthIntro kicker="Invitation" title={`Join ${orgName} on Signal`} lede={<RoleLine roleLabel={roleLabel} roleBlurb={roleBlurb} />} />
      <AcceptInvite token={token} orgName={orgName} />
    </AuthShell>
  );
}

export function CustomerInviteSignup({ token, email, planLabel, defaultWorkspaceName }: { token: string; email: string; planLabel: string; defaultWorkspaceName: string }) {
  return (
    <AuthShell>
      <AuthIntro
        kicker="Invitation"
        title="Create your Signal account"
        lede={
          <>
            You’ve been invited to Signal on the <b>{planLabel}</b> plan. This creates your own agency account. You’ll add a workspace for each client, and your team, clients and reports stay private to you.
          </>
        }
      />
      <InviteSignup kind="customer" token={token} email={email} defaultWorkspaceName={defaultWorkspaceName} />
    </AuthShell>
  );
}
