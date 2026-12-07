import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { isOrgPlan, type OrgPlan } from "@/app/signal/report-branding";
import { resolveEntitlements, type Entitlements } from "./entitlements";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- this project doesn't generate a Database type for the Supabase client.
type Db = SupabaseClient<any>;

export type OrgEntitlements = { plan: OrgPlan; entitlements: Entitlements; overridden: boolean };

// Reads an account's plan and settings and resolves them into what it may do.
// Reads as much as the database has: before migration 0030 there is no
// entitlements column, before 0029 no workspace cap, and in those cases the plan's
// own defaults apply. An account that can't be read at all gets Brand's defaults,
// so a failure never opens up more than a plan includes.
export async function loadOrgEntitlements(admin: Db, orgId: string): Promise<OrgEntitlements> {
  const attempts = ["plan, monthly_analysis_limit, max_workspaces, entitlements", "plan, monthly_analysis_limit, max_workspaces", "plan, monthly_analysis_limit", "plan"];
  for (const columns of attempts) {
    const { data, error } = await admin.from("organisations").select(columns).eq("id", orgId).maybeSingle();
    if (error) continue;
    if (!data) break;
    const row = data as unknown as { plan?: unknown; monthly_analysis_limit?: number | null; max_workspaces?: number | null; entitlements?: unknown };
    const plan: OrgPlan = isOrgPlan(row.plan) ? row.plan : "brand";
    const overrides = row.entitlements && typeof row.entitlements === "object" ? row.entitlements : {};
    return {
      plan,
      entitlements: resolveEntitlements({ plan, monthlyLimitColumn: row.monthly_analysis_limit ?? null, workspaceCapColumn: row.max_workspaces ?? null, overrides }),
      overridden: Object.keys(overrides).length > 0 || row.monthly_analysis_limit != null || row.max_workspaces != null,
    };
  }
  return { plan: "brand", entitlements: resolveEntitlements({ plan: "brand" }), overridden: false };
}

// The same, with the service role, shared across one request.
export const getOrgEntitlements = cache(async (orgId: string): Promise<OrgEntitlements> => loadOrgEntitlements(createAdminClient(), orgId));
