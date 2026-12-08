import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getVerifiedUser } from "@/lib/supabase/data";
import { setOrgCookie } from "@/lib/signal/org";
import { isInviteToken } from "@/lib/signal/team";

// Accepts an invitation. The person must be signed in with the very address the
// invitation was sent to, so a forwarded link can't be used by someone else.
export async function POST(request: Request, ctx: RouteContext<"/api/invites/[token]/accept">) {
  const user = await getVerifiedUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const { token } = await ctx.params;
  if (!isInviteToken(token)) return NextResponse.json({ error: "This invitation isn't valid." }, { status: 404 });

  const admin = createAdminClient();
  const { data: invite } = await admin.from("organisation_invites").select("id, org_id, email, role, expires_at, accepted_at").eq("token", token).maybeSingle();
  if (!invite || invite.accepted_at || new Date(invite.expires_at).getTime() < Date.now()) {
    return NextResponse.json({ error: "This invitation has expired or was already used." }, { status: 410 });
  }
  if ((user.email ?? "").trim().toLowerCase() !== invite.email) {
    return NextResponse.json({ error: `This invitation was sent to ${invite.email}. Sign in with that address to accept it.` }, { status: 403 });
  }

  // Already a member (say, invited twice): keep whatever role they have.
  const { data: existing } = await admin.from("organisation_members").select("role").eq("org_id", invite.org_id).eq("user_id", user.id).maybeSingle();
  if (!existing) {
    const { error } = await admin.from("organisation_members").insert({ org_id: invite.org_id, user_id: user.id, role: invite.role });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  }
  await admin.from("organisation_invites").update({ accepted_at: new Date().toISOString() }).eq("id", invite.id);

  const response = NextResponse.json({ ok: true });
  setOrgCookie(response, invite.org_id, request.headers.get("host"));
  return response;
}
