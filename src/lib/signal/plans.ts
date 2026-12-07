import type { OrgPlan } from "@/app/signal/report-branding";

// What each plan includes, in one place. The marketing page, the usage meter,
// the billing page and the server-side checks all read these numbers, so what is
// advertised is what is enforced.

// Analyses an agency account may run per month, shared across all its workspaces.
export const PLAN_ANALYSIS_LIMIT: Record<OrgPlan, number> = { trial: 10, brand: 100, agency: 400, agency_pro: 1000, enterprise: 1000 };

// Client (brand) workspaces an account may have. Null means no cap: an
// enterprise account is set per customer.
export const PLAN_WORKSPACE_LIMIT: Record<OrgPlan, number | null> = { trial: 1, brand: 1, agency: 5, agency_pro: 15, enterprise: null };

// The number of client workspaces allowed, honouring a per-account override.
export function workspaceLimitFor(plan: OrgPlan, override: number | null | undefined): number | null {
  return typeof override === "number" && override >= 0 ? override : PLAN_WORKSPACE_LIMIT[plan];
}
