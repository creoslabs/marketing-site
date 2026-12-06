import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireOrg } from "@/lib/signal/org";
import { canChangeRole, canRemoveMember, isRole, type Role } from "@/lib/signal/roles";

async function targetMembership(orgId: string, userId: string) {
  const admin = createAdminClient();
  const { data } = await admin.from("organisation_members").select("role").eq("org_id", orgId).eq("user_id", userId).maybeSingle();
  return data && isRole(data.role) ? { admin, role: data.role as Role } : null;
}

// Changes someone's role. Admins can move people between member and viewer;
// only an owner can create or change admins and owners. Nobody changes their
// own role, so a workspace can't be left without an owner by a mis-click.
export async function PATCH(request: Request, ctx: RouteContext<"/api/signal/team/members/[userId]">) {
  const auth = await requireOrg("admin");
  if (!auth.ok) return auth.response;
  if (!auth.org) return NextResponse.json({ error: "Workspaces aren't set up yet." }, { status: 409 });

  const { userId } = await ctx.params;
  const body = await request.json().catch(() => null);
  if (!isRole(body?.role)) return NextResponse.json({ error: "Choose a role." }, { status: 400 });

  const target = await targetMembership(auth.org.id, userId);
  if (!target) return NextResponse.json({ error: "That person isn't in this workspace." }, { status: 404 });
  if (!canChangeRole(auth.role, target.role, body.role, userId === auth.user.id)) {
    return NextResponse.json({ error: "You can't change that role." }, { status: 403 });
  }

  const { error } = await target.admin.from("organisation_members").update({ role: body.role }).eq("org_id", auth.org.id).eq("user_id", userId);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

// Removes someone from the workspace — or, for yourself, leaves it. Their work
// stays with the workspace. The last owner can't leave.
export async function DELETE(_request: Request, ctx: RouteContext<"/api/signal/team/members/[userId]">) {
  const auth = await requireOrg("viewer");
  if (!auth.ok) return auth.response;
  if (!auth.org) return NextResponse.json({ error: "Workspaces aren't set up yet." }, { status: 409 });

  const { userId } = await ctx.params;
  const isSelf = userId === auth.user.id;
  const target = await targetMembership(auth.org.id, userId);
  if (!target) return NextResponse.json({ error: "That person isn't in this workspace." }, { status: 404 });
  if (!canRemoveMember(auth.role, target.role, isSelf)) return NextResponse.json({ error: "You can't remove that person." }, { status: 403 });

  if (target.role === "owner") {
    const { count } = await target.admin.from("organisation_members").select("user_id", { count: "exact", head: true }).eq("org_id", auth.org.id).eq("role", "owner");
    if ((count ?? 0) <= 1) {
      return NextResponse.json({ error: "A workspace needs an owner. Make someone else an owner first." }, { status: 400 });
    }
  }

  const { error } = await target.admin.from("organisation_members").delete().eq("org_id", auth.org.id).eq("user_id", userId);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
