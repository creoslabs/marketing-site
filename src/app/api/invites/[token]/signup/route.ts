import { NextResponse } from "next/server";
import { track } from "@/lib/analytics";
import { createAdminClient } from "@/lib/supabase/admin";
import { isInviteToken } from "@/lib/signal/team";
import { isRole } from "@/lib/signal/roles";
import { validatePassword } from "@/lib/auth-rules";
import { createConfirmedUser } from "@/lib/auth-signup";
import { parseSignupDetails, saveProfile } from "@/lib/signal/profile";

// Creates the account for someone invited to a workspace who doesn't have one
// yet. The address comes from the invitation, never from the request. The
// browser then signs in and accepts the invitation as usual, which is what adds
// them to the workspace.
export async function POST(request: Request, ctx: RouteContext<"/api/invites/[token]/signup">) {
  const { token } = await ctx.params;
  const notAvailable = NextResponse.json({ error: "This invitation isn't available. It may have expired or been used." }, { status: 410 });
  if (!isInviteToken(token)) return notAvailable;

  const body = await request.json().catch(() => null);
  const pw = validatePassword(body?.password);
  if (!pw.ok) return NextResponse.json({ error: pw.error }, { status: 400 });

  const details = parseSignupDetails(body);
  if (!details.ok) return NextResponse.json({ error: details.error }, { status: 400 });

  const admin = createAdminClient();
  const { data: invite } = await admin.from("organisation_invites").select("email, role, expires_at, accepted_at").eq("token", token).maybeSingle();
  if (!invite || invite.accepted_at || new Date(invite.expires_at).getTime() < Date.now() || !isRole(invite.role)) return notAvailable;

  const created = await createConfirmedUser(admin, invite.email, pw.password, details.fullName);
  if (!created.ok) return NextResponse.json({ error: created.error }, { status: created.status });
  await saveProfile(admin, created.userId, { fullName: details.fullName, acceptedTerms: true });
  track({ event: "account_created", userId: created.userId, properties: { role: "invited" }, dedupe: [created.userId] });
  return NextResponse.json({ ok: true, email: invite.email });
}
