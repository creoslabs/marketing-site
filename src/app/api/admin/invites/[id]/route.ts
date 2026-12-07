import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requirePlatformAdmin } from "@/lib/platform-admin";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Operator only: withdraw an invitation that hasn't been used. A used one is
// history and stays.
export async function DELETE(_request: Request, ctx: RouteContext<"/api/admin/invites/[id]">) {
  const auth = await requirePlatformAdmin();
  if (!auth.ok) return auth.response;
  const { id } = await ctx.params;
  if (!UUID.test(id)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const { error } = await createAdminClient().from("customer_invites").delete().eq("id", id).is("accepted_at", null);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
