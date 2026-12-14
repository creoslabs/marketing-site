import { createHash } from "node:crypto";
import { after } from "next/server";
import { isPlatformAdminEmail } from "@/lib/platform-admin";

// Product analytics, sent from the server to PostHog.
//
// Why from the server: the events that matter (an analysis finished, a PDF was
// made, a workspace was created) are decided here, not in the browser, so they are
// counted once and can't be blocked or forged by the client.
//
// What is sent: an event name, an opaque user id, an opaque organisation id, and a
// short list of non-sensitive numbers and flags. Never anything about the creative or
// the client: no file names, titles, client or workspace names, transcripts, report
// text, notes or brand guidelines. Properties are checked against an allowlist, so a
// careless call can't leak one by accident.
//
// Where it stops: without POSTHOG_KEY it does nothing. Founder, development and
// operator activity is left out, so it doesn't count as customer usage. Usage and cost
// records live in Supabase and billing in Stripe; this is for behaviour only.

export type AnalyticsEvent =
  | "account_created"
  | "workspace_created"
  | "onboarding_completed"
  | "onboarding_dismissed"
  | "analysis_started"
  | "analysis_completed"
  | "analysis_failed"
  | "analysis_retry_started"
  | "analysis_retry_exhausted"
  | "analysis_failure_spike"
  | "report_viewed"
  | "recommendation_resolved"
  | "revision_uploaded"
  | "pdf_exported"
  | "creative_comparison_completed"
  | "team_member_invited"
  | "subscription_started"
  // Outlier's server-side work: pulls (Pull now and the daily schedule) and post analyses (on request and automatic).
  | "outlier_pull_completed"
  | "outlier_pull_failed"
  | "outlier_post_analyzed"
  | "outlier_post_analysis_failed";

// The only properties that may be sent. Values must be a number, boolean or one of a
// small set of short labels (a format, a plan, an error class), never free text.
const ALLOWED = new Set([
  "plan",
  "format",
  "placements",
  "cached",
  "duration_ms",
  "score",
  "report_type",
  "theme",
  "branding_mode",
  "error_class",
  "role",
  "status",
  "workspaces",
  "is_revision",
  "tokens_input",
  "tokens_output",
  "surface",
  "attempt",
  "will_retry",
  "recovered",
  "failed_runs",
  "runs",
  "window_minutes",
  "platform",
  "new_posts",
  "posts_pulled",
  "auto_analyzed",
]);

const LABEL = /^[a-z0-9_.:-]{1,40}$/i;

export function cleanProperties(props: Record<string, unknown> | undefined): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(props ?? {})) {
    if (!ALLOWED.has(key)) continue;
    if (typeof value === "number" && Number.isFinite(value)) out[key] = value;
    else if (typeof value === "boolean") out[key] = value;
    else if (typeof value === "string" && LABEL.test(value)) out[key] = value;
  }
  return out;
}

// A repeatable id for an event that must be counted once (a finished analysis, a
// report opened today), so a retry or a refresh doesn't double it. PostHog treats
// events with the same uuid as one.
export function dedupeId(...parts: string[]): string {
  const h = createHash("sha1").update(parts.join("|")).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

// Opaque, stable ids. A salt, when set, keeps the ids from being matched against the
// database by anyone who only sees analytics.
export function opaqueId(id: string): string {
  const salt = process.env.ANALYTICS_SALT ?? "";
  return salt ? createHash("sha256").update(`${salt}:${id}`).digest("hex").slice(0, 32) : id;
}

type TrackArgs = {
  event: AnalyticsEvent;
  userId: string;
  orgId?: string | null;
  // The person's email is used only to leave internal accounts out. It is never sent.
  email?: string | null;
  properties?: Record<string, unknown>;
  // Counts the event once however many times it is raised.
  dedupe?: string[];
};

// Whether events would be sent at all, so callers can skip work (a database lookup) that only feeds analytics.
export function analyticsEnabled(): boolean {
  return Boolean(process.env.POSTHOG_KEY ?? process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN) && process.env.ANALYTICS_EXCLUDE !== "true";
}

const HOST = () => (process.env.POSTHOG_HOST ?? process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "https://us.i.posthog.com").replace(/\/$/, "");

// Queues the event to be sent after the response, so analytics can never slow a
// request or fail it.
export function track(args: TrackArgs): void {
  const key = process.env.POSTHOG_KEY ?? process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN;
  if (!key) return;
  if (isPlatformAdminEmail(args.email) || process.env.ANALYTICS_EXCLUDE === "true") return;
  const body = {
    api_key: key,
    event: args.event,
    distinct_id: opaqueId(args.userId),
    ...(args.dedupe ? { uuid: dedupeId(args.event, ...args.dedupe) } : {}),
    properties: {
      ...cleanProperties(args.properties),
      ...(args.orgId ? { $groups: { organisation: opaqueId(args.orgId) } } : {}),
      $process_person_profile: false,
    },
    timestamp: new Date().toISOString(),
  };
  const send = async () => {
    try {
      await fetch(`${HOST()}/capture/`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(3000) });
    } catch {
      // Analytics is best effort. A failure here is never the user's problem.
    }
  };
  try {
    after(send);
  } catch {
    // Outside a request (a script or a test): send in the background.
    void send();
  }
}
