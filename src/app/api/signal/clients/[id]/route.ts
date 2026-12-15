import { NextResponse } from "next/server";
import { getWorkspaceAllowance } from "@/lib/signal/usage";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireOrg } from "@/lib/signal/org";
import { can } from "@/lib/signal/roles";
import { cleanName, MAX_CLIENT_NAME } from "@/app/signal/data";
import { publicError } from "@/lib/signal/public-error";

// Renames a client, or archives or restores it. Archiving keeps everything in the
// workspace and takes it out of the switcher and off the plan's count.
export async function PATCH(request: Request, ctx: RouteContext<"/api/signal/clients/[id]">) {
  const auth = await requireOrg("member");
  if (!auth.ok) return auth.response;
  if (!auth.org) return NextResponse.json({ error: "Workspaces aren't set up yet." }, { status: 409 });
  if (!can.manageClients(auth.role)) return NextResponse.json({ error: "You can't rename clients." }, { status: 403 });

  const { id } = await ctx.params;
  const body = await request.json().catch(() => null);

  if (typeof body?.archived === "boolean") {
    const db = createAdminClient();
    if (body.archived === false) {
      // Restoring brings it back against the plan's workspace limit.
      const room = await getWorkspaceAllowance(db, auth.org.id);
      if (!room.canAdd) return NextResponse.json({ error: `Your plan includes ${room.limit} brand workspace${room.limit === 1 ? "" : "s"}, and all of them are in use. Archive another first.`, limit: true }, { status: 403 });
    }
    const { data: updated, error: archiveError } = await db
      .from("signal_clients")
      .update({ archived_at: body.archived ? new Date().toISOString() : null })
      .eq("id", id)
      .eq("org_id", auth.org.id)
      .select("id")
      .maybeSingle();
    if (archiveError) {
      const missing = /archived_at/i.test(archiveError.message);
      return NextResponse.json({ error: missing ? "Archiving needs the latest database migration (0031)." : archiveError.message }, { status: missing ? 409 : 500 });
    }
    if (!updated) return NextResponse.json({ error: "Client not found." }, { status: 404 });
    return NextResponse.json({ ok: true, archived: body.archived });
  }

  const name = cleanName(body?.name, MAX_CLIENT_NAME);
  if (!name) return NextResponse.json({ error: "Give the client a name." }, { status: 400 });

  const admin = createAdminClient();
  // Scoped to the caller's workspace, so another workspace's id is just "not found".
  const { data, error } = await admin.from("signal_clients").update({ name }).eq("id", id).eq("org_id", auth.org.id).select("id, name").maybeSingle();
  if (error) {
    return NextResponse.json({ error: error.code === "23505" ? "A client with that name already exists." : publicError(error, "Couldn't save the client. Try again in a moment.", "clients/update") }, { status: error.code === "23505" ? 409 : 500 });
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
  if (error) return NextResponse.json({ error: publicError(error, "Couldn't remove the client. Try again in a moment.", "clients/delete") }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Client not found." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
