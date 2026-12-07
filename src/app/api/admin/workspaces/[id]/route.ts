import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requirePlatformAdmin } from "@/lib/platform-admin";
import { isOrgPlan } from "@/app/signal/report-branding";
import { validateOverrides } from "@/lib/signal/entitlements";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_LIMIT = 100_000;

// Operator only: change an account's plan and/or its monthly analysis limit and workspace cap.
// A null limit goes back to the plan's default.
export async function PATCH(request: Request, ctx: RouteContext<"/api/admin/workspaces/[id]">) {
  const auth = await requirePlatformAdmin();
  if (!auth.ok) return auth.response;
  const { id } = await ctx.params;
  if (!UUID.test(id)) return NextResponse.json({ error: "Not found." }, { status: 404 });

  const body = await request.json().catch(() => null);
  const updates: { plan?: string; monthly_analysis_limit?: number | null; max_workspaces?: number | null; entitlements?: Record<string, unknown> } = {};
  if (body && "plan" in body) {
    if (!isOrgPlan(body.plan)) return NextResponse.json({ error: "Unknown plan." }, { status: 400 });
    updates.plan = body.plan;
  }
  if (body && "monthlyLimit" in body) {
    if (body.monthlyLimit === null) updates.monthly_analysis_limit = null;
    else if (Number.isInteger(body.monthlyLimit) && body.monthlyLimit >= 0 && body.monthlyLimit <= MAX_LIMIT) updates.monthly_analysis_limit = body.monthlyLimit;
    else return NextResponse.json({ error: `Limit must be a whole number from 0 to ${MAX_LIMIT}.` }, { status: 400 });
  }
  if (body && "maxWorkspaces" in body) {
    if (body.maxWorkspaces === null) updates.max_workspaces = null;
    else if (Number.isInteger(body.maxWorkspaces) && body.maxWorkspaces >= 0 && body.maxWorkspaces <= 10_000) updates.max_workspaces = body.maxWorkspaces;
    else return NextResponse.json({ error: "Workspace cap must be a whole number, or empty for the plan default." }, { status: 400 });
  }
  // Feature and limit overrides for this account (a founding partner, a development
  // account, an Enterprise customer). Replaces the whole set; an empty object clears it.
  if (body && "entitlements" in body) {
    const parsed = validateOverrides(body.entitlements);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    updates.entitlements = parsed.value;
  }
  if (Object.keys(updates).length === 0) return NextResponse.json({ error: "Nothing to change." }, { status: 400 });

  const { data, error } = await createAdminClient().from("organisations").update(updates).eq("id", id).select("id");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data || data.length === 0) return NextResponse.json({ error: "Account not found." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
