import type { SupabaseClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { siteUrl } from "@/lib/integrations/config";
import { isInviteToken, normaliseEmail } from "@/lib/signal/team";
import { isOrgPlan, type OrgPlan } from "@/app/signal/report-branding";
import { DEFAULT_WORKSPACE_NAME } from "@/lib/signal/roles";
import { sendResend } from "@/lib/integrations/adapters/email";

// Accounts are created only through an invitation. The invitation link went to
// one address, so holding it is the proof of that address: the account is
// created already confirmed, with a password the person chooses on the spot.
// Nobody can create an account without a valid, unused, unexpired token.

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- this project doesn't generate a Database type for the Supabase client.
type Db = SupabaseClient<any>;

export async function createConfirmedUser(admin: Db, email: string, password: string, fullName?: string): Promise<{ ok: true; userId: string } | { ok: false; status: number; error: string }> {
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, ...(fullName ? { user_metadata: { full_name: fullName } } : {}) });
  if (error || !data.user) {
    // An existing account is something the invited person should know: they
    // can sign in instead (the link is theirs, so this reveals nothing to anyone else).
    if (error && (error.status === 422 || /already|registered|exists/i.test(error.message))) {
      return { ok: false, status: 409, error: "An account already exists for this address. Sign in instead." };
    }
    return { ok: false, status: 500, error: "Couldn't create the account. Try again in a moment." };
  }
  return { ok: true, userId: data.user.id };
}

export type CustomerInvite = { id: string; email: string; plan: OrgPlan; workspaceName: string | null; expiresAt: string };

// A customer invitation that can still be used, or null. Looks the same whether
// the token never existed, expired, or was used.
export async function getCustomerInvite(token: unknown): Promise<CustomerInvite | null> {
  if (!isInviteToken(token)) return null;
  const admin = createAdminClient();
  const { data } = await admin.from("customer_invites").select("id, email, plan, workspace_name, expires_at, accepted_at").eq("token", token).maybeSingle();
  if (!data || data.accepted_at || new Date(data.expires_at).getTime() < Date.now()) return null;
  const email = normaliseEmail(data.email);
  if (!email || !isOrgPlan(data.plan)) return null;
  return { id: data.id, email, plan: data.plan, workspaceName: data.workspace_name, expiresAt: data.expires_at };
}

export const customerInviteLink = (token: string) => `${siteUrl()}/invite/customer/${token}`;
export const newCustomerToken = () => randomBytes(24).toString("base64url");
export const customerWorkspaceName = (invite: CustomerInvite, chosen: string | null) => chosen ?? invite.workspaceName ?? DEFAULT_WORKSPACE_NAME;

// The customer invitation email. False (not an error) when email isn't set up:
// the operator is shown the link to send themselves.
export async function sendCustomerInviteEmail(to: string, link: string, days: number): Promise<boolean> {
  try {
    await sendResend(to, {
      subject: "You're invited to Signal",
      text: `You've been invited to Signal by Creos Labs.\n\nCreate your account: ${link}\n\nThe link works for ${days} days. If you weren't expecting this, ignore it.`,
      html: `<p>You've been invited to Signal by Creos Labs.</p><p><a href="${link}">Create your account</a></p><p style="color:#77746d;font-size:12px">The link works for ${days} days. If you weren't expecting this, ignore it.</p>`,
    });
    return true;
  } catch {
    return false;
  }
}
