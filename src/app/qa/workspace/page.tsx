import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { WorkspaceHome } from "@/app/workspace/workspace-home";
import { PRODUCT_DEFS, type ProductCardData } from "@/lib/workspace/overview-model";
import type { WorkspaceOverview } from "@/lib/workspace/overview-server";
import { WorkspaceFrame } from "../workspace-frame";

export const metadata: Metadata = { title: "Workspace home fixture", robots: { index: false, follow: false } };

// Module-level so render stays pure.
const inDays = (d: number) => new Date(Date.now() + d * 86400000).toISOString();

function card(key: "signal" | "outlier", over: Partial<ProductCardData>): ProductCardData {
  const def = PRODUCT_DEFS.find((d) => d.key === key)!;
  return { key, name: def.name, positioning: def.positioning, description: def.description, state: "active", plan: null, stats: [], usage: null, empty: null, home: def.home, shortcut: def.shortcut, unavailable: false, ...over };
}

// The workspace home on made-up data in the workspace palette, with no session or database:
// /qa/workspace?state=ready|warn|empty|unavailable|soon (soon = Outlier as people who are not allowed in see it). Development only: 404 in production.
export default async function WorkspaceFixture({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { state = "ready" } = await searchParams;
  const empty = state === "empty";
  const overview: WorkspaceOverview = {
    org: { id: "o1", name: "Northline Studio" },
    role: "owner",
    signalPlan: { id: "agency", custom: false },
    notices:
      state === "warn"
        ? [
            { id: "usage", tone: "warn", title: "Signal analyses used up", body: "All 100 analyses for this month are used. They reset on 1 Jan.", href: { target: "root", path: "/workspace/billing" }, action: "View plan" },
            { id: "invites", tone: "info", title: "2 invitations waiting", body: "Sent but not yet accepted.", href: { target: "root", path: "/workspace/team" }, action: "Manage team" },
          ]
        : [],
    products: [
      card("signal", {
        plan: "Agency plan",
        usage: empty ? null : { used: state === "warn" ? 100 : 42, limit: 100, remaining: state === "warn" ? 0 : 58, resetsOn: inDays(20), state: state === "warn" ? "exhausted" : "ok" },
        stats: empty ? [] : [{ label: "Client workspaces", value: "3 of 10" }, { label: "Creatives analysed", value: "28" }, { label: "Needs attention", value: "5" }],
        empty: empty ? "No creative analysed yet. Upload one to see its readiness here." : null,
        unavailable: state === "unavailable",
      }),
      state === "soon" ? card("outlier", { state: "coming_soon", shortcut: null }) : card("outlier", { state: "early_access", plan: "Early access", stats: [{ label: "Creators tracked", value: "12" }, { label: "Posts this week", value: "86" }] }),
    ],
    activity: empty
      ? []
      : [
          { id: "a1", at: "", ago: "2 hours ago", product: "signal", text: "Spring serum 15s v2 was analysed", href: { target: "signal", path: "/report/a1" } },
          { id: "a2", at: "", ago: "Yesterday", product: "outlier", text: "Added creator @solace.skin", href: { target: "outlier", path: "/creators" } },
          { id: "a3", at: "", ago: "3 days ago", product: "account", text: "Priya Shah joined the organisation", href: null },
        ],
  };
  return (
    <WorkspaceFrame>
      <WorkspaceHome overview={overview} greeting="Good afternoon, Alex." hrefOf={(_t, p) => p || "/"} homeOf={(k) => `/${k}`} />
    </WorkspaceFrame>
  );
}
