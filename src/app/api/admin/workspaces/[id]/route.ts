import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requirePlatformAdmin } from "@/lib/platform-admin";
import { isOrgPlan } from "@/app/signal/report-branding";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_LIMIT = 100_000;

// Operator only: change a workspace's plan and/or its monthly analysis limit.
// A null limit goes back to the plan's default.
export async function PATCH(request: Request, ctx: RouteContext<"/api/admin/workspaces/[id]">) {
  const auth = await requirePlatformAdmin();
  if (!auth.ok) return auth.response;
  const { id } = await ctx.params;
  if (!UUID.test(id)) return NextResponse.json({ error: "Not found." }, { status: 404 });

  const body = await request.json().catch(() => null);
  const updates: { plan?: string; monthly_analysis_limit?: number | null } = {};
  if (body && "plan" in body) {
    if (!isOrgPlan(body.plan)) return NextResponse.json({ error: "Unknown plan." }, { status: 400 });
    updates.plan = body.plan;
  }
  if (body && "monthlyLimit" in body) {
    if (body.monthlyLimit === null) updates.monthly_analysis_limit = null;
    else if (Number.isInteger(body.monthlyLimit) && body.monthlyLimit >= 0 && body.monthlyLimit <= MAX_LIMIT) updates.monthly_analysis_limit = body.monthlyLimit;
    else return NextResponse.json({ error: `Limit must be a whole number from 0 to ${MAX_LIMIT}.` }, { status: 400 });
  }
  if (Object.keys(updates).length === 0) return NextResponse.json({ error: "Nothing to change." }, { status: 400 });

  const { data, error } = await createAdminClient().from("organisations").update(updates).eq("id", id).select("id");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data || data.length === 0) return NextResponse.json({ error: "Workspace not found." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
