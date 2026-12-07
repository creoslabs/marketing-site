import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireOrg } from "@/lib/signal/org";
import { can } from "@/lib/signal/roles";
import { cleanName, MAX_CLIENT_NAME } from "@/app/signal/data";

// Renames a client.
export async function PATCH(request: Request, ctx: RouteContext<"/api/signal/clients/[id]">) {
  const auth = await requireOrg("member");
  if (!auth.ok) return auth.response;
  if (!auth.org) return NextResponse.json({ error: "Workspaces aren't set up yet." }, { status: 409 });
  if (!can.manageClients(auth.role)) return NextResponse.json({ error: "You can't rename clients." }, { status: 403 });

  const { id } = await ctx.params;
  const body = await request.json().catch(() => null);
  const name = cleanName(body?.name, MAX_CLIENT_NAME);
  if (!name) return NextResponse.json({ error: "Give the client a name." }, { status: 400 });

  const admin = createAdminClient();
  // Scoped to the caller's workspace, so another workspace's id is just "not found".
  const { data, error } = await admin.from("signal_clients").update({ name }).eq("id", id).eq("org_id", auth.org.id).select("id, name").maybeSingle();
  if (error) {
    return NextResponse.json({ error: error.code === "23505" ? "A client with that name already exists." : error.message }, { status: error.code === "23505" ? 409 : 500 });
  }
  if (!data) return NextResponse.json({ error: "Client not found." }, { status: 404 });
  return NextResponse.json({ client: data });
}

// Removes a client. Its assets are kept and simply become "no client".
export async function DELETE(_request: Request, ctx: RouteContext<"/api/signal/clients/[id]">) {
  const auth = await requireOrg("admin");
  if (!auth.ok) return auth.response;
  if (!auth.org) return NextResponse.json({ error: "Workspaces aren't set up yet." }, { status: 409 });
  if (!can.deleteAnything(auth.role)) return NextResponse.json({ error: "Only admins can delete clients." }, { status: 403 });

  const { id } = await ctx.params;
  const admin = createAdminClient();
  const { count: assets } = await admin.from("signal_assets").select("id", { count: "exact", head: true }).eq("client_id", id).eq("org_id", auth.org.id);
  if ((assets ?? 0) > 0) return NextResponse.json({ error: "This workspace still has creative in it. Delete that first." }, { status: 409 });
  const { data, error } = await admin.from("signal_clients").delete().eq("id", id).eq("org_id", auth.org.id).select("id").maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Client not found." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
