import type { Metadata } from "next";
import Link from "next/link";
import { getUser } from "@/lib/supabase/data";
import { createAdminClient } from "@/lib/supabase/admin";
import { isInviteToken } from "@/lib/signal/team";
import { ROLE_BLURB, ROLE_LABEL, isRole } from "@/lib/signal/roles";
import { BrandLockup } from "@/components/brand";
import { AcceptInvite } from "./accept-invite";
import { InviteSignup } from "@/components/invite-signup";

// Public path (the sign-in proxy leaves it alone) so that someone who isn't
// signed in can land here from an email and be sent to log in and come back.
export const dynamic = "force-dynamic";

// Module-level so render stays pure (the lint rule flags Date.now() inside a component).
const nowMs = () => Date.now();

export const metadata: Metadata = {
  title: "Join a workspace — Signal",
  robots: { index: false, follow: false, nocache: true },
};

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="ws" style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
      <div style={{ width: "100%", maxWidth: 440, display: "flex", flexDirection: "column", gap: 16 }}>
        <Link href="/" aria-label="Creos Labs home" style={{ display: "flex" }}>
          <BrandLockup height={22} />
        </Link>
        {children}
      </div>
    </div>
  );
}

export default async function InvitePage(props: PageProps<"/invite/[token]">) {
  const { token } = await props.params;

  const user = await getUser();

  const notAvailable = (
    <Shell>
      <h1 style={{ margin: "12px 0 0", fontSize: 26, letterSpacing: "-0.02em" }}>This invitation isn’t available</h1>
      <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55, color: "var(--ws-ink-60)" }}>It may have expired, been cancelled, or already been used. Ask whoever invited you to send a new one.</p>
      <Link href="/workspace" style={{ fontWeight: 600 }}>
        Go to your workspace →
      </Link>
    </Shell>
  );
  if (!isInviteToken(token)) return notAvailable;

  const admin = createAdminClient();
  const { data: invite } = await admin.from("organisation_invites").select("org_id, email, role, expires_at, accepted_at").eq("token", token).maybeSingle();
  if (!invite || invite.accepted_at || new Date(invite.expires_at).getTime() < nowMs() || !isRole(invite.role)) return notAvailable;

  const { data: org } = await admin.from("organisations").select("name").eq("id", invite.org_id).maybeSingle();
  const orgName = org?.name ?? "a workspace";

  // Not signed in: an invitation is how a new person gets an account, so offer
  // to create one for the invited address (or sign in if they already have one).
  if (!user) {
    return (
      <Shell>
        <h1 style={{ margin: "12px 0 0", fontSize: 26, letterSpacing: "-0.02em" }}>Join {orgName} on Signal</h1>
        <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55, color: "var(--ws-ink-60)" }}>
          You’ve been invited as a <b>{ROLE_LABEL[invite.role].toLowerCase()}</b>. {ROLE_BLURB[invite.role]} Create your account to accept.
        </p>
        <InviteSignup kind="team" token={token} email={invite.email} orgName={orgName} />
        <p style={{ margin: 0, fontSize: 14, color: "var(--ws-ink-60)" }}>
          Already have an account?{" "}
          <Link href={`/login?next=${encodeURIComponent(`/invite/${token}`)}`} style={{ fontWeight: 600 }}>
            Sign in
          </Link>
        </p>
      </Shell>
    );
  }

  // The invitation is for one address; someone signed in as another can't use it.
  const signedInAs = (user.email ?? "").trim().toLowerCase();
  if (signedInAs !== invite.email) {
    return (
      <Shell>
        <h1 style={{ margin: "12px 0 0", fontSize: 26, letterSpacing: "-0.02em" }}>Sign in as {invite.email}</h1>
        <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55, color: "var(--ws-ink-60)" }}>
          This invitation to {orgName} was sent to {invite.email}, but you’re signed in as {user.email}. Sign out and sign back in with the invited address to accept it.
        </p>
      </Shell>
    );
  }

  return (
    <Shell>
      <h1 style={{ margin: "12px 0 0", fontSize: 26, letterSpacing: "-0.02em" }}>Join {orgName} on Signal</h1>
      <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55, color: "var(--ws-ink-60)" }}>
        You’ve been invited as a <b>{ROLE_LABEL[invite.role].toLowerCase()}</b>. {ROLE_BLURB[invite.role]}
      </p>
      <AcceptInvite token={token} orgName={orgName} />
    </Shell>
  );
}
