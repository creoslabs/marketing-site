import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireOrg } from "@/lib/signal/org";
import { SCOPE_COOKIE, isScopeValue } from "@/lib/signal/scope";

// Remembers which client the person is working in. A specific client has to be
// one of the active workspace's own, so the cookie can't point anywhere else.
export async function POST(request: Request) {
  const auth = await requireOrg("viewer");
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const client = body?.client;
  if (!isScopeValue(client)) return NextResponse.json({ error: "Choose a client." }, { status: 400 });

  if (client !== "all" && client !== "none") {
    if (!auth.org) return NextResponse.json({ error: "Clients need a workspace." }, { status: 409 });
    const { data } = await createAdminClient().from("signal_clients").select("id").eq("id", client).eq("org_id", auth.org.id).maybeSingle();
    if (!data) return NextResponse.json({ error: "That client isn't in this workspace." }, { status: 404 });
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(SCOPE_COOKIE, client, { path: "/", sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 60 * 60 * 24 * 365 });
  return response;
}
