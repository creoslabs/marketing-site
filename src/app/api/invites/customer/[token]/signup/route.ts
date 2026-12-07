import { NextResponse } from "next/server";
import { track } from "@/lib/analytics";
import { createAdminClient } from "@/lib/supabase/admin";
import { cleanName } from "@/app/signal/data";
import { validatePassword } from "@/lib/auth-rules";
import { createConfirmedUser, customerWorkspaceName, getCustomerInvite } from "@/lib/auth-signup";
import { parseSignupDetails, saveProfile } from "@/lib/signal/profile";

const MAX_WORKSPACE_NAME = 60;

// Creates an invited customer's account and a brand-new workspace of their own,
// with the plan the invitation names. They are the owner of it, and they are
// never added to anyone else's workspace. The address and plan come from the
// invitation, never from the request.
export async function POST(request: Request, ctx: RouteContext<"/api/invites/customer/[token]/signup">) {
  const { token } = await ctx.params;
  const invite = await getCustomerInvite(token);
  if (!invite) return NextResponse.json({ error: "This invitation isn't available. It may have expired or been used." }, { status: 410 });

  const body = await request.json().catch(() => null);
  const pw = validatePassword(body?.password);
  if (!pw.ok) return NextResponse.json({ error: pw.error }, { status: 400 });
  const details = parseSignupDetails(body);
  if (!details.ok) return NextResponse.json({ error: details.error }, { status: 400 });
  const chosen = cleanName(body?.workspaceName, MAX_WORKSPACE_NAME);

  const admin = createAdminClient();
  // Claim the invitation first so it can only ever be used once, even if two
  // requests arrive together.
  const { data: claimed } = await admin.from("customer_invites").update({ accepted_at: new Date().toISOString() }).eq("id", invite.id).is("accepted_at", null).select("id");
  if (!claimed || claimed.length === 0) return NextResponse.json({ error: "This invitation has already been used." }, { status: 410 });

  const release = () => admin.from("customer_invites").update({ accepted_at: null }).eq("id", invite.id);

  const created = await createConfirmedUser(admin, invite.email, pw.password, details.fullName);
  if (!created.ok) {
    await release();
    return NextResponse.json({ error: created.error }, { status: created.status });
  }

  const { data: org, error: orgError } = await admin
    .from("organisations")
    .insert({ name: customerWorkspaceName(invite, chosen), plan: invite.plan, created_by: created.userId })
    .select("id")
    .single();
  if (orgError || !org) {
    await admin.auth.admin.deleteUser(created.userId);
    await release();
    return NextResponse.json({ error: "Couldn't set up the workspace. Try again in a moment." }, { status: 500 });
  }
  const { error: memberError } = await admin.from("organisation_members").insert({ org_id: org.id, user_id: created.userId, role: "owner" });
  if (memberError) {
    await admin.from("organisations").delete().eq("id", org.id);
    await admin.auth.admin.deleteUser(created.userId);
    await release();
    return NextResponse.json({ error: "Couldn't set up the workspace. Try again in a moment." }, { status: 500 });
  }
  await saveProfile(admin, created.userId, { fullName: details.fullName, acceptedTerms: true });
  track({ event: "account_created", userId: created.userId, orgId: org.id, properties: { plan: invite.plan, role: "owner" }, dedupe: [created.userId] });
  await admin.from("customer_invites").update({ accepted_by: created.userId }).eq("id", invite.id);
  return NextResponse.json({ ok: true, email: invite.email });
}
