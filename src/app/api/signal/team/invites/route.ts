import { NextResponse } from "next/server";
import { track } from "@/lib/analytics";
import { createAdminClient } from "@/lib/supabase/admin";
import { getDisplayName } from "@/lib/supabase/data";
import { requireOrg } from "@/lib/signal/org";
import { invitableRoles, isRole } from "@/lib/signal/roles";
import { inviteLink, newInviteToken, normaliseEmail, sendInviteEmail } from "@/lib/signal/team";
import { publicError } from "@/lib/signal/public-error";

// Invites someone to the workspace by email. Admins can invite members and
// viewers; only an owner can invite another admin. The link is returned too,
// so it can be passed on by hand if the email doesn't arrive.
export async function POST(request: Request) {
  const auth = await requireOrg("admin");
  if (!auth.ok) return auth.response;
  if (!auth.org) return NextResponse.json({ error: "Workspaces aren't set up yet." }, { status: 409 });

  const body = await request.json().catch(() => null);
  const email = normaliseEmail(body?.email);
  if (!email) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  if (!isRole(body?.role) || !invitableRoles(auth.role).includes(body.role) || body.role === "owner") {
    return NextResponse.json({ error: "You can't invite someone with that role." }, { status: 403 });
  }
  const role = body.role as "admin" | "member" | "viewer";

  const admin = createAdminClient();
  const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();

  // One live invite per address: asking again re-uses it (and updates the role
  // and expiry) rather than leaving two valid links around.
  const { data: existing } = await admin.from("organisation_invites").select("id, token").eq("org_id", auth.org.id).eq("email", email).is("accepted_at", null).maybeSingle();
  let token: string;
  let id: string;
  if (existing) {
    const { error } = await admin.from("organisation_invites").update({ role, expires_at: expiresAt, invited_by: auth.user.id }).eq("id", existing.id);
    if (error) return NextResponse.json({ error: publicError(error, "Couldn't send the invitation. Try again in a moment.", "team/invites") }, { status: 500 });
    token = existing.token;
    id = existing.id;
  } else {
    token = newInviteToken();
    const { data, error } = await admin
      .from("organisation_invites")
      .insert({ org_id: auth.org.id, email, role, token, invited_by: auth.user.id, expires_at: expiresAt })
      .select("id")
      .single();
    if (error || !data) return NextResponse.json({ error: error?.message ?? "Couldn't create the invite." }, { status: 500 });
    id = data.id;
  }

  const link = inviteLink(token);
  const emailSent = await sendInviteEmail({ to: email, link, orgName: auth.org.name, inviterName: getDisplayName(auth.user), role });
  track({ event: "team_member_invited", userId: auth.user.id, orgId: auth.org.id, email: auth.user.email ?? null, properties: { role }, dedupe: [id] });
  return NextResponse.json({ invite: { id, email, role, expiresAt, link }, emailSent });
}
