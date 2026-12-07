import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requirePlatformAdmin } from "@/lib/platform-admin";
import { customerInviteLink, newCustomerToken, sendCustomerInviteEmail } from "@/lib/auth-signup";
import { normaliseEmail } from "@/lib/signal/team";
import { isOrgPlan } from "@/app/signal/report-branding";
import { cleanName } from "@/app/signal/data";

// Operator only: invite a new customer. They get a link to create their account
// and a workspace of their own on the plan chosen here.
export async function POST(request: Request) {
  const auth = await requirePlatformAdmin();
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const email = normaliseEmail(body?.email);
  if (!email) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  const plan = isOrgPlan(body?.plan) ? body.plan : "trial";
  const days = [7, 14, 30].includes(Number(body?.days)) ? Number(body.days) : 14;
  const workspaceName = cleanName(body?.workspaceName, 60);

  const admin = createAdminClient();
  // One live invitation per address: re-inviting replaces the old link.
  await admin.from("customer_invites").delete().eq("email", email).is("accepted_at", null);

  const token = newCustomerToken();
  const { data, error } = await admin
    .from("customer_invites")
    .insert({ token, email, plan, workspace_name: workspaceName, expires_at: new Date(Date.now() + days * 86_400_000).toISOString() })
    .select("id")
    .single();
  if (error || !data) {
    return NextResponse.json({ error: /customer_invites/i.test(error?.message ?? "") ? "Run migration 0027 first." : (error?.message ?? "Couldn't create the invitation.") }, { status: 500 });
  }

  const link = customerInviteLink(token);
  const emailed = body?.send === true ? await sendCustomerInviteEmail(email, link, days) : false;
  return NextResponse.json({ ok: true, id: data.id, link, emailed });
}
