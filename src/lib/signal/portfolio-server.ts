import { completenessOfRow } from "./completeness";
import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { assetTitle } from "@/app/signal/presentation";
import { getAllowance, getWorkspaceAllowance } from "./usage";
import { summarisePortfolio, type PAsset, type PClient, type PCriterion, type PReviewEvent, type PShare, type Portfolio, type Range } from "./portfolio";

// Reads for the organisation dashboard: a fixed, small number of scoped queries however many workspaces there are (never one per
// workspace), light columns only (no frames, media or full analyses), and all aggregation in the pure module that is tested against
// fixtures. Everything is filtered by the organisation id, and reads use the same canonical analysis rows the library and reports do.

const MAX_ASSETS = 5000;
// The most recent creatives in the period whose criteria are read for recurring weaknesses. Criteria are read in small batches
// because the API returns at most 1,000 rows a request.
const WEAKNESS_BASIS = 400;
const CRITERIA_BATCH = 40;
const MAX_EVENTS = 2000;

type Row = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v : null);

function monthStartUtc(now: Date) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

async function criteriaFor(admin: ReturnType<typeof createAdminClient>, ids: string[]): Promise<PCriterion[]> {
  const batches: string[][] = [];
  for (let i = 0; i < ids.length; i += CRITERIA_BATCH) batches.push(ids.slice(i, i + CRITERIA_BATCH));
  const parts = await Promise.all(batches.map((b) => admin.from("signal_criteria").select("asset_id, name, verdict").in("asset_id", b)));
  return parts.flatMap((p) => (p.data ?? []) as { asset_id: string; name: string; verdict: string }[]).map((r) => ({ assetId: r.asset_id, name: r.name, verdict: r.verdict }));
}

export type CapacityShare = { clientId: string | null; name: string; used: number };

export type PortfolioData = {
  portfolio: Portfolio;
  truncated: boolean;
  capacity: {
    allowance: { used: number; limit: number; unlimited: boolean; remaining: number; resetsOn: string; plan: string } | null;
    workspaces: { used: number; limit: number | null; canAdd: boolean } | null;
    byClient: CapacityShare[];
  };
  // How long the read and the aggregation took on the server, in milliseconds, for the page footer and the validation report.
  timings: { read: number; aggregate: number };
};

export async function loadPortfolio(orgId: string, range: Range, now = new Date()): Promise<PortfolioData> {
  const admin = createAdminClient();
  const t0 = Date.now();

  const monthStart = monthStartUtc(now).toISOString();
  const [clientRes, assetRes, eventRes, firstEventRes, shareRes, usageRes, allowance, workspaces] = await Promise.all([
    admin.from("signal_clients").select("id, name, created_at, logo_path, archived_at").eq("org_id", orgId).is("archived_at", null).order("name"),
    admin
      .from("signal_assets")
      .select("id, client_id, filename, display_name, created_at, score, review_status, archived_at, revision_of, recommendation_status, methodology_version, objective, platforms, user_id, completeness:analysis_meta->completeness, v3Coverage:analysis_meta->v3->coverage, v3StrategyScore:analysis_meta->v3->strategyScore, v3Offering:analysis_meta->v3->understanding->>offeringLabel")
      .eq("org_id", orgId)
      .eq("status", "done")
      .order("created_at", { ascending: false })
      .limit(MAX_ASSETS),
    admin.from("signal_review_events").select("asset_id, actor_id, kind, from_value, to_value, created_at").eq("org_id", orgId).gte("created_at", range.from.toISOString()).lt("created_at", range.to.toISOString()).order("created_at", { ascending: false }).limit(MAX_EVENTS),
    admin.from("signal_review_events").select("created_at").eq("org_id", orgId).in("kind", ["approval", "status"]).order("created_at", { ascending: true }).limit(1),
    admin.from("signal_shares").select("asset_id, created_by, created_at").eq("org_id", orgId).gte("created_at", range.from.toISOString()).lt("created_at", range.to.toISOString()).order("created_at", { ascending: false }).limit(500),
    // This month's counted analyses by workspace, on the same rules as the allowance: failed runs and reused answers are free.
    admin.from("signal_assets").select("client_id, cached:analysis_meta->>cached").eq("org_id", orgId).gte("created_at", monthStart).neq("status", "failed").limit(MAX_ASSETS),
    getAllowance(admin, orgId, now).catch(() => null),
    getWorkspaceAllowance(admin, orgId).catch(() => null),
  ]);

  const clientRows = (clientRes.data ?? []) as { id: string; name: string; created_at: string; logo_path: string | null }[];

  // Logos are signed in one request, not one per workspace. A workspace without one falls back to its initials.
  const logoPaths = clientRows.map((c) => c.logo_path).filter((p): p is string => Boolean(p));
  const logoByPath = new Map<string, string>();
  if (logoPaths.length) {
    const { data } = await admin.storage.from("signal-assets").createSignedUrls(logoPaths, 60 * 60).catch(() => ({ data: null }));
    for (const item of data ?? []) if (item.path && item.signedUrl) logoByPath.set(item.path, item.signedUrl);
  }
  const clients: PClient[] = clientRows.map((c) => ({ id: c.id, name: c.name, createdAt: c.created_at, logoUrl: c.logo_path ? logoByPath.get(c.logo_path) ?? null : null }));

  const rows = (assetRes.data ?? []) as Row[];
  const assets: PAsset[] = rows.map((r) => ({
    id: String(r.id),
    clientId: str(r.client_id),
    title: assetTitle({ filename: str(r.filename) ?? "Untitled", displayName: str(r.display_name) }),
    createdAt: String(r.created_at),
    // An analysis that could not be scored has no score here (lib/signal/completeness.ts): every figure already skips a null one.
    score: typeof r.score === "number" && completenessOfRow({ methodologyVersion: str(r.methodology_version), stored: r.completeness, v3Coverage: r.v3Coverage, v3StrategyScore: r.v3StrategyScore, v3Offering: r.v3Offering, v3Present: r.v3StrategyScore !== undefined }).scored ? r.score : null,
    reviewStatus: str(r.review_status) ?? "in_progress",
    archivedAt: str(r.archived_at),
    revisionOf: str(r.revision_of),
    recStatus: r.recommendation_status && typeof r.recommendation_status === "object" ? (r.recommendation_status as Record<string, string>) : {},
    methodologyVersion: str(r.methodology_version),
    objective: str(r.objective),
    platforms: Array.isArray(r.platforms) ? (r.platforms as string[]) : [],
    uploadedBy: str(r.user_id),
  }));

  // Criteria for recurring weaknesses (the period's most recent creatives) and for the originals and revisions behind revision pairs.
  const inPeriod = assets.filter((a) => !a.archivedAt && a.clientId && a.createdAt >= range.from.toISOString() && a.createdAt < range.to.toISOString());
  const byId = new Map(assets.map((a) => [a.id, a]));
  const pairIds = new Set<string>();
  for (const a of inPeriod) if (a.revisionOf && byId.has(a.revisionOf)) { pairIds.add(a.id); pairIds.add(a.revisionOf); }
  const [criteria, pairCriteria] = await Promise.all([criteriaFor(admin, inPeriod.slice(0, WEAKNESS_BASIS).map((a) => a.id)), criteriaFor(admin, [...pairIds])]);

  // The earliest review event ever recorded (not only inside the range) tells the chart where "not recorded" ends.
  const reviewEvents: PReviewEvent[] = ((eventRes.data ?? []) as { asset_id: string; actor_id: string | null; kind: string; from_value: string | null; to_value: string | null; created_at: string }[]).map((e) => ({ assetId: e.asset_id, actorId: e.actor_id, kind: e.kind, from: e.from_value, to: e.to_value, createdAt: e.created_at }));
  const shares: PShare[] = ((shareRes.data ?? []) as { asset_id: string; created_by: string | null; created_at: string }[]).map((s) => ({ assetId: s.asset_id, createdBy: s.created_by, createdAt: s.created_at }));

  // Names for the people recorded on events: one read.
  const ids = [...new Set([...reviewEvents.map((e) => e.actorId), ...shares.map((s) => s.createdBy), ...assets.slice(0, 60).map((a) => a.uploadedBy)].filter((x): x is string => Boolean(x)))];
  const people: Record<string, string> = {};
  if (ids.length) {
    const { data } = await admin.from("profiles").select("user_id, display_name").in("user_id", ids.slice(0, 200));
    for (const p of (data ?? []) as { user_id: string; display_name: string | null }[]) if (p.display_name) people[p.user_id] = p.display_name.split(" ")[0];
  }

  const read = Date.now() - t0;
  const t1 = Date.now();
  const reviewsRecordedSince = ((firstEventRes.data ?? [])[0] as { created_at: string } | undefined)?.created_at ?? null;
  const portfolio = summarisePortfolio({ clients, assets, criteria, pairCriteria, reviewEvents, reviewsRecordedSince, shares, people, range, now });
  const aggregate = Date.now() - t1;

  const counts = new Map<string | null, number>();
  for (const u of (usageRes.data ?? []) as { client_id: string | null; cached: string | null }[]) {
    if (u.cached === "true") continue;
    counts.set(u.client_id, (counts.get(u.client_id) ?? 0) + 1);
  }
  const nameOf = new Map(clients.map((c) => [c.id, c.name]));
  const byClient: CapacityShare[] = [...counts.entries()]
    .map(([clientId, used]) => ({ clientId, name: clientId ? nameOf.get(clientId) ?? "Archived workspace" : "Not in a workspace", used }))
    .sort((a, b) => b.used - a.used || a.name.localeCompare(b.name));

  return {
    portfolio,
    truncated: rows.length >= MAX_ASSETS,
    capacity: {
      allowance: allowance ? { used: allowance.used, limit: allowance.limit, unlimited: allowance.unlimited, remaining: allowance.remaining, resetsOn: allowance.resetsOn, plan: String(allowance.plan) } : null,
      workspaces: workspaces ? { used: workspaces.used, limit: workspaces.limit, canAdd: workspaces.canAdd } : null,
      byClient,
    },
    timings: { read, aggregate },
  };
}
