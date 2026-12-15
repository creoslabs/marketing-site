import { NextResponse } from "next/server";
import { track } from "@/lib/analytics";
import { createAdminClient } from "@/lib/supabase/admin";
import { getWorkspaceAllowance } from "@/lib/signal/usage";
import { requireOrg } from "@/lib/signal/org";
import { can } from "@/lib/signal/roles";
import { cleanName, MAX_CLIENT_NAME } from "@/app/signal/data";
import { publicError } from "@/lib/signal/public-error";

// Adds a client (brand) to the workspace.
export async function POST(request: Request) {
  const ctx = await requireOrg("member");
  if (!ctx.ok) return ctx.response;
  if (!ctx.org) return NextResponse.json({ error: "Workspaces aren't set up yet — run the latest database migration first." }, { status: 409 });
  if (!can.manageClients(ctx.role)) return NextResponse.json({ error: "You can't add clients." }, { status: 403 });

  const body = await request.json().catch(() => null);
  const name = cleanName(body?.name, MAX_CLIENT_NAME);
  if (!name) return NextResponse.json({ error: "Give the client a name." }, { status: 400 });

  const admin = createAdminClient();
  // The plan's cap on client workspaces. Asking again for a name that already
  // exists is allowed through below (it just returns that workspace).
  const room = await getWorkspaceAllowance(admin, ctx.org.id);
  if (!room.canAdd) {
    const { data: same } = await admin.from("signal_clients").select("id, name").eq("org_id", ctx.org.id).ilike("name", name).maybeSingle();
    if (same) return NextResponse.json({ client: { id: same.id, name: same.name, assetCount: 0 }, existed: true });
    return NextResponse.json({ error: `Your plan includes ${room.limit} brand workspace${room.limit === 1 ? "" : "s"}. Talk to us to add more.`, limit: true }, { status: 403 });
  }
  const { data, error } = await admin.from("signal_clients").insert({ org_id: ctx.org.id, name, created_by: ctx.user.id }).select("id, name").single();
  if (error) {
    // 23505 = unique violation: the same name (ignoring case) already exists.
    if (error.code === "23505") {
      const { data: existing } = await admin.from("signal_clients").select("id, name").eq("org_id", ctx.org.id).ilike("name", name).maybeSingle();
      if (existing) return NextResponse.json({ client: { id: existing.id, name: existing.name, assetCount: 0 }, existed: true });
    }
    return NextResponse.json({ error: publicError(error, "Couldn't create the client. Try again in a moment.", "clients/create") }, { status: 500 });
  }
  track({ event: "workspace_created", userId: ctx.user.id, orgId: ctx.org.id, email: ctx.user.email ?? null, properties: { workspaces: room.used + 1 }, dedupe: [data.id] });
  return NextResponse.json({ client: { id: data.id, name: data.name, assetCount: 0 } });
}
