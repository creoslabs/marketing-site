import type { Metadata } from "next";
import { getUser } from "@/lib/supabase/data";
import { createAdminClient } from "@/lib/supabase/admin";
import { isInviteToken } from "@/lib/signal/team";
import { ROLE_BLURB, ROLE_LABEL, isRole } from "@/lib/signal/roles";
import { InviteUnavailable, TeamInviteAccept, TeamInviteSignup, TeamInviteWrongAccount } from "@/components/auth/invite-views";

// Public path (the sign-in proxy leaves it alone) so that someone who isn't
// signed in can land here from an email and be sent to log in and come back.
export const dynamic = "force-dynamic";

// Module-level so render stays pure (the lint rule flags Date.now() inside a component).
const nowMs = () => Date.now();

export const metadata: Metadata = {
  title: "Join a workspace — Signal",
  robots: { index: false, follow: false, nocache: true },
};

export default async function InvitePage(props: PageProps<"/invite/[token]">) {
  const { token } = await props.params;

  const user = await getUser();

  const notAvailable = <InviteUnavailable kind="team" />;
  if (!isInviteToken(token)) return notAvailable;

  const admin = createAdminClient();
  const { data: invite } = await admin.from("organisation_invites").select("org_id, email, role, expires_at, accepted_at").eq("token", token).maybeSingle();
  if (!invite || invite.accepted_at || new Date(invite.expires_at).getTime() < nowMs() || !isRole(invite.role)) return notAvailable;

  const { data: org } = await admin.from("organisations").select("name").eq("id", invite.org_id).maybeSingle();
  const orgName = org?.name ?? "a workspace";
  const roleLabel = ROLE_LABEL[invite.role];
  const roleBlurb = ROLE_BLURB[invite.role];

  // Not signed in: an invitation is how a new person gets an account, so offer
  // to create one for the invited address (or sign in if they already have one).
  if (!user) return <TeamInviteSignup token={token} orgName={orgName} email={invite.email} roleLabel={roleLabel} roleBlurb={roleBlurb} />;

  // The invitation is for one address; someone signed in as another can't use it.
  const signedInAs = (user.email ?? "").trim().toLowerCase();
  if (signedInAs !== invite.email) return <TeamInviteWrongAccount orgName={orgName} invitedEmail={invite.email} signedInEmail={user.email ?? ""} />;

  return <TeamInviteAccept token={token} orgName={orgName} roleLabel={roleLabel} roleBlurb={roleBlurb} />;
}
