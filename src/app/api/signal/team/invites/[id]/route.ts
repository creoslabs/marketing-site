import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireOrg } from "@/lib/signal/org";
import { publicError } from "@/lib/signal/public-error";

// Cancels a pending invitation; its link stops working at once.
export async function DELETE(_request: Request, ctx: RouteContext<"/api/signal/team/invites/[id]">) {
  const auth = await requireOrg("admin");
  if (!auth.ok) return auth.response;
  if (!auth.org) return NextResponse.json({ error: "Workspaces aren't set up yet." }, { status: 409 });

  const { id } = await ctx.params;
  const admin = createAdminClient();
  // Scoped to the caller's workspace, so another workspace's invite is "not found".
  const { data, error } = await admin.from("organisation_invites").delete().eq("id", id).eq("org_id", auth.org.id).select("id").maybeSingle();
  if (error) return NextResponse.json({ error: publicError(error, "Couldn't update the invitation. Try again in a moment.", "team/invites/id") }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Invite not found." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
