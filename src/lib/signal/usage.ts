import type { SupabaseClient } from "@supabase/supabase-js";
import { isOrgPlan, type OrgPlan } from "@/app/signal/report-branding";
import { PLAN_ANALYSIS_LIMIT, workspaceLimitFor } from "./plans";

// How much an agency account may use, across all of its client workspaces. Every analysis spends real money (a model call
// per file), so the limit is enforced on the server before any work starts, and
// the same numbers drive the usage meter people see. Plans set the default; a
// account can be given its own (organisations.monthly_analysis_limit).
//
// Re-analysing a file that was analysed before costs nothing (the answer is
// reused), so those don't count.

export { PLAN_ANALYSIS_LIMIT };

// At most this many analyses may be in progress at once for one account, so
// a burst of uploads can't run up cost before the monthly count catches up.
export const MAX_CONCURRENT = 5;
// A "processing" row older than this is a crashed run, not a running one.
const STALE_MINUTES = 10;

export function limitFor(plan: OrgPlan, override: number | null | undefined): number {
  return typeof override === "number" && override >= 0 ? override : PLAN_ANALYSIS_LIMIT[plan];
}

export function monthStartUtc(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

export function nextMonthStartUtc(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
}

export type Allowance = {
  plan: OrgPlan;
  limit: number;
  used: number;
  remaining: number;
  resetsOn: string;
  // Share of the allowance used, 0-1.
  fraction: number;
  state: "ok" | "warning" | "exhausted";
};

export function allowanceOf(plan: OrgPlan, override: number | null | undefined, used: number, now: Date): Allowance {
  const limit = limitFor(plan, override);
  const remaining = Math.max(0, limit - used);
  const fraction = limit === 0 ? 1 : Math.min(1, used / limit);
  return {
    plan,
    limit,
    used,
    remaining,
    resetsOn: nextMonthStartUtc(now).toISOString(),
    fraction,
    state: used >= limit ? "exhausted" : fraction >= 0.8 ? "warning" : "ok",
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- this project doesn't generate a Database type for the Supabase client.
type Db = SupabaseClient<any>;

// This month's counted analyses for an account (every client workspace together). Failed runs and reused answers
// are free. Read errors (a database without the latest migration) count as zero
// rather than blocking people.
export async function getAllowance(admin: Db, orgId: string, now = new Date()): Promise<Allowance> {
  const { data: org } = await admin.from("organisations").select("plan, monthly_analysis_limit").eq("id", orgId).maybeSingle();
  const plan: OrgPlan = isOrgPlan(org?.plan) ? org.plan : "brand";
  const since = monthStartUtc(now).toISOString();
  const base = () => admin.from("signal_assets").select("id", { count: "exact", head: true }).eq("org_id", orgId).gte("created_at", since).neq("status", "failed");
  const [{ count: total }, { count: reused }] = await Promise.all([base(), base().eq("analysis_meta->>cached", "true")]);
  return allowanceOf(plan, org?.monthly_analysis_limit, Math.max(0, (total ?? 0) - (reused ?? 0)), now);
}

// Whether one more analysis may start right now, and if not, a plain-words reason.
export async function checkAllowance(admin: Db, orgId: string, now = new Date()): Promise<{ ok: true; allowance: Allowance } | { ok: false; reason: string; allowance: Allowance }> {
  const allowance = await getAllowance(admin, orgId, now);
  if (allowance.state === "exhausted") {
    const resets = new Date(allowance.resetsOn).toLocaleDateString("en-US", { month: "long", day: "numeric" });
    return { ok: false, allowance, reason: `This account has used all ${allowance.limit} analyses for the month. The allowance resets on ${resets}. Contact us to raise it.` };
  }
  const since = new Date(now.getTime() - STALE_MINUTES * 60_000).toISOString();
  const { count } = await admin.from("signal_assets").select("id", { count: "exact", head: true }).eq("org_id", orgId).eq("status", "processing").gte("created_at", since);
  if ((count ?? 0) >= MAX_CONCURRENT) {
    return { ok: false, allowance, reason: "Several analyses are already running for this account. Wait for a few to finish, then try again." };
  }
  return { ok: true, allowance };
}

export type WorkspaceAllowance = { plan: OrgPlan; used: number; limit: number | null; canAdd: boolean };

// How many client workspaces the account has against its plan's cap. A read
// error (a database without migration 0029) means no cap is applied, rather
// than blocking people from adding a client.
export async function getWorkspaceAllowance(admin: Db, orgId: string): Promise<WorkspaceAllowance> {
  const [{ data: org, error }, { count }] = await Promise.all([
    admin.from("organisations").select("plan, max_workspaces").eq("id", orgId).maybeSingle(),
    admin.from("signal_clients").select("id", { count: "exact", head: true }).eq("org_id", orgId),
  ]);
  const plan: OrgPlan = isOrgPlan(org?.plan) ? org.plan : "brand";
  const used = count ?? 0;
  if (error || !org) return { plan, used, limit: null, canAdd: true };
  const limit = workspaceLimitFor(plan, org.max_workspaces);
  return { plan, used, limit, canAdd: limit === null || used < limit };
}
