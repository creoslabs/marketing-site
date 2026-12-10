import { cache } from "react";
import { getActiveOrg } from "@/lib/signal/org";
import { getAllowance, getWorkspaceAllowance } from "@/lib/signal/usage";
import { getOrgEntitlements } from "@/lib/signal/entitlements-server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { can, type Role } from "@/lib/signal/roles";
import { listPendingInvites } from "@/lib/signal/team";
import { PLAN_LABEL } from "@/app/signal/report-branding";
import { readableTitle } from "@/app/signal/presentation";
import { getCreators, getJobs, getTopPosts } from "@/app/outlier/live-data";
import { relativeTime } from "@/lib/relative-time";
import {
  PRODUCT_DEFS,
  mergeActivity,
  noticesFor,
  stateFor,
  type ActivityEvent,
  type Notice,
  type ProductCardData,
  type ProductDef,
} from "./overview-model";

// The parent workspace reads the products' own sources and adds none of its
// own: Signal's allowance, assets and brand workspaces for the active
// organisation, and Outlier's creators and pulls for the signed-in person.
// A source that fails to read leaves its card saying so and its events out,
// instead of showing zeros or inventing activity.

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const nowMs = () => Date.now();
const fmt = (n: number) => n.toLocaleString("en-AU");

export type WorkspaceOverview = {
  org: { id: string; name: string } | null;
  role: Role | null;
  products: ProductCardData[];
  // The organisation's Signal plan id and whether it has a custom arrangement, for the billing view.
  signalPlan: { id: string; custom: boolean } | null;
  activity: (ActivityEvent & { ago: string })[];
  notices: Notice[];
};

async function signalCard(def: ProductDef, orgId: string | null): Promise<{ card: ProductCardData; events: ActivityEvent[]; plan: { id: string; custom: boolean } | null; notice: { allowance: Parameters<typeof noticesFor>[0]["allowance"]; workspaces: Parameters<typeof noticesFor>[0]["workspaces"] } }> {
  const state = stateFor("signal", { hasOrg: !!orgId, outlierVisible: false }) ?? "not_subscribed";
  const base: ProductCardData = { key: "signal", name: def.name, positioning: def.positioning, description: def.description, state, plan: null, stats: [], usage: null, empty: null, home: def.home, shortcut: def.shortcut, unavailable: false };
  if (!orgId) return { card: { ...base, empty: "Create or join an organisation to start using Signal." }, events: [], plan: null, notice: { allowance: null, workspaces: null } };

  const admin = createAdminClient();
  try {
    const loaded = await getOrgEntitlements(orgId);
    const [allowance, workspaces, assets, clients] = await Promise.all([
      getAllowance(admin, orgId, new Date(), loaded),
      getWorkspaceAllowance(admin, orgId, loaded),
      // display_name exists from migration 0034; before it the filename stands in.
      admin.from("signal_assets").select("id, filename, display_name, created_at").eq("org_id", orgId).eq("status", "done").order("created_at", { ascending: false }).limit(6),
      admin.from("signal_clients").select("id, name, created_at").eq("org_id", orgId).is("archived_at", null).order("created_at", { ascending: false }).limit(4),
    ]);
    let rows = assets.data as { id: string; filename: string; display_name?: string | null; created_at: string }[] | null;
    if (assets.error) {
      rows = (await admin.from("signal_assets").select("id, filename, created_at").eq("org_id", orgId).eq("status", "done").order("created_at", { ascending: false }).limit(6)).data;
    }
    let clientRows = clients.data;
    if (clients.error) clientRows = (await admin.from("signal_clients").select("id, name, created_at").eq("org_id", orgId).order("created_at", { ascending: false }).limit(4)).data;

    const events: ActivityEvent[] = [
      ...(rows ?? []).map((a) => ({
        id: `asset:${a.id}`,
        at: a.created_at,
        product: "signal" as const,
        text: `Assessment completed: ${a.display_name?.trim() || readableTitle(a.filename)}`,
        href: { target: "signal" as const, path: `/report/${a.id}` },
      })),
      ...(clientRows ?? []).map((c) => ({ id: `client:${c.id}`, at: c.created_at, product: "signal" as const, text: `Brand workspace created: ${c.name}`, href: { target: "signal" as const, path: `/dashboard?client=${encodeURIComponent(c.id)}` } })),
    ];

    const card: ProductCardData = {
      ...base,
      state: allowance.plan === "trial" ? "trial" : state,
      plan: `${PLAN_LABEL[allowance.plan]} plan${loaded.overridden ? " · custom" : ""}`,
      usage: { used: allowance.used, limit: allowance.unlimited ? null : allowance.limit, remaining: allowance.unlimited ? null : allowance.remaining, resetsOn: allowance.resetsOn, state: allowance.state },
      stats: [
        { label: "Brand workspaces", value: workspaces.limit === null ? fmt(workspaces.used) : `${fmt(workspaces.used)} of ${fmt(workspaces.limit)}` },
        { label: "Latest assessment", value: rows?.[0] ? relativeTime(rows[0].created_at) : "None yet" },
      ],
      empty: rows && rows.length === 0 ? "No assessments yet. Upload a creative to see how ready it is." : null,
    };
    return { card, events, plan: { id: allowance.plan, custom: !!loaded.overridden }, notice: { allowance: { state: allowance.state, used: allowance.used, limit: allowance.unlimited ? null : allowance.limit, resetsOn: allowance.resetsOn }, workspaces: { used: workspaces.used, limit: workspaces.limit } } };
  } catch {
    return { card: { ...base, unavailable: true }, events: [], plan: null, notice: { allowance: null, workspaces: null } };
  }
}

async function outlierCard(def: ProductDef): Promise<{ card: ProductCardData; events: ActivityEvent[] }> {
  const base: ProductCardData = { key: "outlier", name: def.name, positioning: def.positioning, description: def.description, state: "early_access", plan: "Early access", stats: [], usage: null, empty: null, home: def.home, shortcut: def.shortcut, unavailable: false };
  try {
    const supabase = await createClient();
    const [creators, posts, { finished }, recent] = await Promise.all([
      getCreators(),
      getTopPosts(100),
      getJobs(),
      supabase.from("outlier_creators").select("id, display_name, created_at").order("created_at", { ascending: false }).limit(4),
    ]);
    const outliers = posts.filter((p) => p.score >= 2 && nowMs() - new Date(p.createdAtIso).getTime() < WEEK_MS);
    const last = finished[0] ?? null;
    const events: ActivityEvent[] = [
      ...(recent.data ?? []).map((c) => ({ id: `creator:${c.id}`, at: c.created_at, product: "outlier" as const, text: `Started tracking ${c.display_name?.trim() || "a creator"}`, href: { target: "outlier" as const, path: `/creators/${c.id}` } })),
      ...finished.filter((j) => j.newPostsCount > 0).slice(0, 3).map((j, i) => ({ id: `pull:${j.finishedAtIso}:${i}`, at: j.finishedAtIso, product: "outlier" as const, text: `${j.newPostsCount} new post${j.newPostsCount === 1 ? "" : "s"} pulled for @${j.handle}`, href: { target: "outlier" as const, path: "/creators" } })),
    ];
    const card: ProductCardData = {
      ...base,
      stats: creators.length === 0 ? [] : [
        { label: "Tracked creators", value: fmt(creators.length) },
        { label: "Outliers this week", value: fmt(outliers.length) },
        { label: "Last refresh", value: last ? relativeTime(last.finishedAtIso) : "Not yet" },
      ],
      empty: creators.length === 0 ? "No creators tracked yet. Add one to start scoring their posts." : null,
    };
    return { card, events };
  } catch {
    return { card: { ...base, unavailable: true }, events: [] };
  }
}

export function comingSoonCard(def: ProductDef): ProductCardData {
  return { key: def.key, name: def.name, positioning: def.positioning, description: def.description, state: "coming_soon", plan: null, stats: [], usage: null, empty: null, home: def.home, shortcut: null, unavailable: false };
}

export const getWorkspaceOverview = cache(async (outlierVisible: boolean): Promise<WorkspaceOverview> => {
  const active = await getActiveOrg().catch(() => null);
  const orgId = active?.org.id ?? null;
  const canManage = active ? can.manageTeam(active.role) : false;

  const [signal, outlier, invites, teamEvents] = await Promise.all([
    signalCard(PRODUCT_DEFS.find((d) => d.key === "signal")!, orgId),
    outlierVisible ? outlierCard(PRODUCT_DEFS.find((d) => d.key === "outlier")!) : Promise.resolve(null),
    orgId && canManage ? listPendingInvites(orgId).catch(() => []) : Promise.resolve([]),
    orgId && canManage
      ? createAdminClient().from("organisation_invites").select("id, email, created_at").eq("org_id", orgId).order("created_at", { ascending: false }).limit(3).then((r) => r.data ?? [], () => [])
      : Promise.resolve([]),
  ]);

  const inviteEvents: ActivityEvent[] = teamEvents.map((i) => ({ id: `invite:${i.id}`, at: i.created_at, product: "account", text: `Team member invited: ${i.email}`, href: { target: "root", path: "/workspace/team" } }));
  const events = mergeActivity([...signal.events, ...(outlier?.events ?? []), ...inviteEvents], 8).map((e) => ({ ...e, ago: relativeTime(e.at) }));

  return {
    org: active ? { id: active.org.id, name: active.org.name } : null,
    role: active?.role ?? null,
    signalPlan: signal.plan,
    // People who are not allowed into Outlier yet still see it, as "coming soon": no data is read for them and the card is not a link.
    products: [signal.card, outlier ? outlier.card : comingSoonCard(PRODUCT_DEFS.find((d) => d.key === "outlier")!)],
    activity: events,
    notices: noticesFor({ allowance: signal.notice.allowance, workspaces: signal.notice.workspaces, pendingInvites: invites.length, canManage }),
  };
});
