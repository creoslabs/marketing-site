import type { SupabaseClient } from "@supabase/supabase-js";
import type { OrgPlan } from "@/app/signal/report-branding";
import { PLAN_ANALYSIS_LIMIT } from "./plans";
import { loadOrgEntitlements, type OrgEntitlements } from "./entitlements-server";
import { staleBefore, startedTooFast, STALE_RUN_ERROR, TOO_FAST_MESSAGE } from "./request-guards";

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
// A "processing" row older than STALE_MINUTES is a crashed run, not a running one (see request-guards.ts).

// The number standing in for "unlimited" so arithmetic and serialisation still work.
export const UNLIMITED = 1_000_000;

// The limit an account has this month, from its resolved entitlements. Null means unlimited.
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
  // True when the account has no monthly cap (an arrangement set by the operator).
  unlimited: boolean;
  used: number;
  remaining: number;
  resetsOn: string;
  // Share of the allowance used, 0-1.
  fraction: number;
  state: "ok" | "warning" | "exhausted";
};

// `monthly` is the account's resolved allowance: a number, or null for unlimited.
export function allowanceOf(plan: OrgPlan, monthly: number | null, used: number, now: Date): Allowance {
  const unlimited = monthly === null;
  const limit = unlimited ? UNLIMITED : monthly;
  const remaining = Math.max(0, limit - used);
  const fraction = unlimited ? 0 : limit === 0 ? 1 : Math.min(1, used / limit);
  return {
    plan,
    limit,
    unlimited,
    used,
    remaining,
    resetsOn: nextMonthStartUtc(now).toISOString(),
    fraction,
    state: unlimited ? "ok" : used >= limit ? "exhausted" : fraction >= 0.8 ? "warning" : "ok",
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- this project doesn't generate a Database type for the Supabase client.
type Db = SupabaseClient<any>;

// This month's counted analyses for an account (every client workspace together). Failed runs, reused answers and
// analyses that could not be scored are free. Read errors (a database without the latest migration) count as zero
// rather than blocking people.
// `loaded` lets a caller that has already read the organisation's entitlements pass them in, so one request doesn't read them again.
export async function getAllowance(admin: Db, orgId: string, now = new Date(), loaded?: OrgEntitlements): Promise<Allowance> {
  const { plan, entitlements } = loaded ?? (await loadOrgEntitlements(admin, orgId));
  const since = monthStartUtc(now).toISOString();
  const base = () => admin.from("signal_assets").select("id", { count: "exact", head: true }).eq("org_id", orgId).gte("created_at", since).neq("status", "failed");
  // Not charged: a reused answer, and an analysis that could not be scored (analysis_meta.creditRefunded, lib/signal/completeness.ts).
  // A row that is both is subtracted once.
  const [{ count: total }, { count: reused }, { count: refunded }] = await Promise.all([
    base(),
    base().eq("analysis_meta->>cached", "true"),
    base().eq("analysis_meta->>creditRefunded", "true").neq("analysis_meta->>cached", "true"),
  ]);
  return allowanceOf(plan, entitlements.monthlyAnalyses, Math.max(0, (total ?? 0) - (reused ?? 0) - (refunded ?? 0)), now);
}

// Whether one more analysis may start right now, and if not, a plain-words reason.
// A run that crashed (the function was stopped, the host restarted) stays "processing" for ever. It would count against
// the month and against the concurrent limit with nothing to show for it, so it is closed as failed: failed runs are
// free (getAllowance), which gives the credit back. Never fatal: a read or write error just leaves the row as it was.
export async function closeStaleRuns(admin: Db, orgId: string, now = new Date()): Promise<void> {
  try {
    await admin
      .from("signal_assets")
      .update({ status: "failed", error: STALE_RUN_ERROR })
      .eq("org_id", orgId)
      .eq("status", "processing")
      .lt("created_at", staleBefore(now).toISOString());
  } catch {
    // Housekeeping only.
  }
}

export async function checkAllowance(admin: Db, orgId: string, now = new Date()): Promise<{ ok: true; allowance: Allowance } | { ok: false; reason: string; allowance: Allowance }> {
  await closeStaleRuns(admin, orgId, now);
  const allowance = await getAllowance(admin, orgId, now);
  if (allowance.state === "exhausted") {
    const resets = new Date(allowance.resetsOn).toLocaleDateString("en-US", { month: "long", day: "numeric" });
    return { ok: false, allowance, reason: `This organisation has used all ${allowance.limit.toLocaleString("en-AU")} analyses for the month. The allowance resets on ${resets}. Contact us to raise it.` };
  }
  const since = staleBefore(now).toISOString();
  const { count } = await admin.from("signal_assets").select("id", { count: "exact", head: true }).eq("org_id", orgId).eq("status", "processing").gte("created_at", since);
  if ((count ?? 0) >= MAX_CONCURRENT) {
    return { ok: false, allowance, reason: "Several analyses are already running for this organisation. Wait for a few to finish, then try again." };
  }
  // How fast new ones may be started, whatever their outcome.
  const lastMinute = new Date(now.getTime() - 60_000).toISOString();
  const { count: recent } = await admin.from("signal_assets").select("id", { count: "exact", head: true }).eq("org_id", orgId).gte("created_at", lastMinute);
  if (startedTooFast(recent ?? 0)) return { ok: false, allowance, reason: TOO_FAST_MESSAGE };
  return { ok: true, allowance };
}

export type WorkspaceAllowance = { plan: OrgPlan; used: number; limit: number | null; canAdd: boolean };

// How many client workspaces the account has against what it is entitled to
// (null: no cap). A read error means no cap is applied, rather than blocking
// people from adding a client.
export async function getWorkspaceAllowance(admin: Db, orgId: string, loaded?: OrgEntitlements): Promise<WorkspaceAllowance> {
  const [{ plan, entitlements }, { count, error }] = await Promise.all([
    loaded ?? loadOrgEntitlements(admin, orgId),
    activeWorkspaceCount(admin, orgId),
  ]);
  const used = count ?? 0;
  if (error) return { plan, used, limit: null, canAdd: true };
  const limit = entitlements.workspaces;
  return { plan, used, limit, canAdd: limit === null || used < limit };
}

// Active workspaces only: an archived one no longer counts against the plan. Before
// migration 0031 there is no archive column, so every workspace is counted.
async function activeWorkspaceCount(admin: Db, orgId: string) {
  const active = await admin.from("signal_clients").select("id", { count: "exact", head: true }).eq("org_id", orgId).is("archived_at", null);
  if (!active.error) return active;
  return admin.from("signal_clients").select("id", { count: "exact", head: true }).eq("org_id", orgId);
}
