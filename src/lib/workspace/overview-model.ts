// What the Creos Labs parent workspace shows, as plain data. Pure, so the rules
// (which state a product is in, what counts as a notification, how events are
// ordered) are tested without a database. Nothing here is invented: every
// value is supplied by the loader from an existing source, and an absent value
// stays absent.

import type { ProductTarget } from "@/lib/product-links";

export type ProductKey = "signal" | "outlier";
export type ProductState = "active" | "early_access" | "trial" | "not_subscribed" | "coming_soon";

export const STATE_LABEL: Record<ProductState, string> = {
  active: "Active",
  early_access: "Early access",
  trial: "Trial",
  not_subscribed: "Not subscribed",
  coming_soon: "Coming soon",
};

// One entry per product. A new product is one more entry here and one more
// loader: the cards, navigation and billing rows are all driven from this.
export type ProductDef = {
  key: ProductKey;
  name: string;
  // The category it sits in, in a few words.
  positioning: string;
  description: string;
  // Where the product lives, and the shortcut a card offers.
  home: { target: ProductTarget; path: string };
  shortcut: { label: string; target: ProductTarget; path: string } | null;
};

export const PRODUCT_DEFS: ProductDef[] = [
  {
    key: "signal",
    name: "Signal",
    positioning: "Paid creative intelligence",
    description: "Scores ad creative against platform and format criteria before you spend, and says what to fix first.",
    home: { target: "signal", path: "/dashboard" },
    shortcut: { label: "New analysis", target: "signal", path: "/analyze" },
  },
  {
    key: "outlier",
    name: "Outlier",
    positioning: "Organic content intelligence",
    description: "Tracks creators and scores each post against that creator's own median to surface what is breaking out.",
    home: { target: "outlier", path: "" },
    shortcut: { label: "Add a creator", target: "outlier", path: "/creators" },
  },
];

export type Stat = { label: string; value: string };

export type ProductCardData = {
  key: ProductKey;
  name: string;
  positioning: string;
  description: string;
  state: ProductState;
  // "Brand plan", "Early access" ... only when known.
  plan: string | null;
  stats: Stat[];
  usage: { used: number; limit: number | null; remaining: number | null; resetsOn: string; state: "ok" | "warning" | "exhausted" } | null;
  // One line when there is nothing to show yet, in place of an empty analytics card.
  empty: string | null;
  home: { target: ProductTarget; path: string };
  shortcut: { label: string; target: ProductTarget; path: string } | null;
  // Set when the product's own data could not be read, so the card says so rather than showing zeros.
  unavailable: boolean;
};

export function greetingFor(hour: number): string {
  if (hour < 5) return "Good evening";
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export type ActivityEvent = {
  id: string;
  at: string;
  product: ProductKey | "account";
  text: string;
  href: { target: ProductTarget; path: string } | null;
};

// Newest first, no duplicates, unreadable dates dropped: an event with no
// reliable time can't be placed in a feed.
export function mergeActivity(events: ActivityEvent[], limit = 8): ActivityEvent[] {
  const seen = new Set<string>();
  const kept: ActivityEvent[] = [];
  for (const e of events) {
    if (!Number.isFinite(Date.parse(e.at)) || seen.has(e.id)) continue;
    seen.add(e.id);
    kept.push(e);
  }
  return kept.sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, limit);
}

export type Notice = { id: string; tone: "info" | "warn"; title: string; body: string; href: { target: ProductTarget; path: string } | null; action: string | null };

// Only account and subscription matters: usage nearly or fully used, workspaces
// over what the plan includes, invitations waiting. Operational alerts stay in
// the product they belong to.
export function noticesFor(f: {
  allowance: { state: "ok" | "warning" | "exhausted"; used: number; limit: number | null; resetsOn: string } | null;
  workspaces: { used: number; limit: number | null } | null;
  pendingInvites: number;
  canManage: boolean;
}): Notice[] {
  const out: Notice[] = [];
  const a = f.allowance;
  if (a && a.state !== "ok" && a.limit !== null) {
    const resets = new Date(a.resetsOn).toLocaleDateString("en-AU", { day: "numeric", month: "short" });
    const href = { target: "root" as const, path: "/workspace/billing" };
    out.push(
      a.state === "exhausted"
        ? { id: "usage", tone: "warn", title: "Signal analyses used up", body: `All ${a.limit.toLocaleString("en-AU")} analyses for this month are used. They reset on ${resets}.`, href, action: "View plan" }
        : { id: "usage", tone: "info", title: "Signal analyses running low", body: `${a.used.toLocaleString("en-AU")} of ${a.limit.toLocaleString("en-AU")} analyses used this month. They reset on ${resets}.`, href, action: "View plan" }
    );
  }
  const w = f.workspaces;
  if (w && w.limit !== null && w.used > w.limit) {
    out.push({ id: "workspaces", tone: "info", title: "More brand workspaces than your plan includes", body: `${w.used} in use against ${w.limit} included. Nothing has been removed; adding more needs a plan change.`, href: { target: "root", path: "/workspace/billing" }, action: "View plan" });
  }
  if (f.canManage && f.pendingInvites > 0) {
    out.push({ id: "invites", tone: "info", title: `${f.pendingInvites} invitation${f.pendingInvites === 1 ? "" : "s"} waiting`, body: "Sent but not yet accepted.", href: { target: "root", path: "/workspace/team" }, action: "Manage team" });
  }
  return out;
}

// Which tier a product is in. Signal is a paid product every organisation has a
// plan for. Outlier is offered by invitation only, so it is early access
// wherever it is visible and simply absent where it is not.
export function stateFor(key: ProductKey, f: { hasOrg: boolean; outlierVisible: boolean }): ProductState | null {
  if (key === "signal") return f.hasOrg ? "active" : "not_subscribed";
  return f.outlierVisible ? "early_access" : null;
}
