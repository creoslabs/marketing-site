import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getVerifiedUser } from "@/lib/supabase/data";
import { setOrgCookie } from "@/lib/signal/org";

// Switches which workspace the person is working in (for someone who belongs
// to more than one). Membership is checked here, so the cookie can only ever
// point at a workspace they're really in.
export async function POST(request: Request) {
  const user = await getVerifiedUser();
  if (!user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });

  const body = await request.json().catch(() => null);
  const orgId = typeof body?.orgId === "string" ? body.orgId : null;
  if (!orgId) return NextResponse.json({ error: "Choose a workspace." }, { status: 400 });

  const admin = createAdminClient();
  const { data } = await admin.from("organisation_members").select("org_id").eq("org_id", orgId).eq("user_id", user.id).maybeSingle();
  if (!data) return NextResponse.json({ error: "You're not in that workspace." }, { status: 403 });

  const response = NextResponse.json({ ok: true });
  setOrgCookie(response, orgId, request.headers.get("host"));
  return response;
}
