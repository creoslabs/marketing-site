import { randomBytes } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { getDisplayName } from "@/lib/supabase/data";
import { siteUrl } from "@/lib/integrations/config";
import { sendResend } from "@/lib/integrations/adapters/email";
import { isRole, ROLE_LABEL, type Role } from "./roles";

// Members and invitations for a workspace. Service role throughout: membership
// and invite tables are only written by the server, and invite tokens must
// never reach the browser except to the admins who sent them.

export type Member = { userId: string; name: string; email: string; role: Role; joinedAt: string };
export type PendingInvite = { id: string; email: string; role: Exclude<Role, "owner">; expiresAt: string; link: string };

export const inviteLink = (token: string) => `${siteUrl()}/invite/${token}`;

export function newInviteToken(): string {
  return randomBytes(24).toString("base64url");
}

export function isInviteToken(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{20,64}$/.test(value);
}

export function normaliseEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

// Everyone in a workspace, owners first. Names and emails live on the auth
// user, so each is looked up (a handful of calls — teams are small).
export async function listMembers(orgId: string): Promise<Member[]> {
  const admin = createAdminClient();
  const { data } = await admin.from("organisation_members").select("user_id, role, created_at").eq("org_id", orgId);
  const rows = (data ?? []).filter((r) => isRole(r.role));
  const members = await Promise.all(
    rows.map(async (r): Promise<Member> => {
      const { data: user } = await admin.auth.admin.getUserById(r.user_id);
      const email = user?.user?.email ?? "";
      return { userId: r.user_id, name: getDisplayName(user?.user ?? null), email, role: r.role as Role, joinedAt: r.created_at };
    })
  );
  const order: Record<Role, number> = { owner: 0, admin: 1, member: 2, viewer: 3 };
  return members.sort((a, b) => order[a.role] - order[b.role] || a.joinedAt.localeCompare(b.joinedAt));
}

// Invitations that can still be accepted.
export async function listPendingInvites(orgId: string): Promise<PendingInvite[]> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("organisation_invites")
    .select("id, email, role, token, expires_at")
    .eq("org_id", orgId)
    .is("accepted_at", null)
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false });
  return (data ?? []).map((r) => ({ id: r.id, email: r.email, role: r.role, expiresAt: r.expires_at, link: inviteLink(r.token) }));
}

// The invitation email. Returns false rather than throwing when email isn't
// set up (or the provider refuses): the invite still exists, and the person
// who sent it is shown the link to pass on themselves.
export async function sendInviteEmail(args: { to: string; link: string; orgName: string; inviterName: string; role: Role }): Promise<boolean> {
  const { to, link, orgName, inviterName, role } = args;
  const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const subject = `${inviterName} invited you to ${orgName} on Signal`;
  const text = `${inviterName} invited you to join ${orgName} on Signal as ${ROLE_LABEL[role].toLowerCase()}.\n\nAccept the invitation: ${link}\n\nThe link works for 14 days. If you weren't expecting this, you can ignore it.`;
  const html = `<!doctype html><html><body style="margin:0;background:#f4f2ec;font-family:Helvetica,Arial,sans-serif;color:#0b0b0a;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px;"><table role="presentation" width="520" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:20px;padding:32px;"><tr><td style="font-size:24px;font-weight:700;letter-spacing:-0.02em;line-height:1.2;padding-bottom:12px;">Join ${esc(orgName)} on Signal</td></tr><tr><td style="font-size:15px;line-height:1.5;color:#2b2a27;padding-bottom:22px;">${esc(inviterName)} invited you as a <b>${esc(ROLE_LABEL[role].toLowerCase())}</b>. You'll see the team's creative scores, reports and clients.</td></tr><tr><td style="padding-bottom:22px;"><a href="${esc(link)}" style="display:inline-block;background:#0b0b0a;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:12px 22px;border-radius:999px;">Accept invitation</a></td></tr><tr><td style="font-size:12px;line-height:1.5;color:#77746d;border-top:1px solid #dad7cf;padding-top:16px;">The link works for 14 days. If you weren't expecting this, you can ignore it.</td></tr></table></td></tr></table></body></html>`;
  try {
    await sendResend(to, { subject, html, text });
    return true;
  } catch {
    return false;
  }
}
