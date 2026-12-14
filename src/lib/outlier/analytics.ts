import type { SupabaseClient } from "@supabase/supabase-js";
import { analyticsEnabled, track, type AnalyticsEvent } from "@/lib/analytics";

// Outlier's server-side analytics: pulls and post analyses. These run where no browser is involved (the daily cron) or
// on behalf of a signed-in person, so who they belong to is looked up from the handle's owner:
//  - the organisation is the person's oldest membership (their own workspace, normally). Outlier's data belongs to the
//    person, not to an organisation, so this is the closest match and the same one the app picks with no workspace chosen;
//  - the email is read only so operator accounts are left out, as everywhere else. It is never sent.
// Nothing here can fail or slow the work it describes by more than the lookup: every error is swallowed.

export type PullSurface = "manual" | "scheduled";
export type AnalysisSurface = "manual" | "auto";

type Who = { email: string | null; orgId: string | null };
const TTL_MS = 10 * 60 * 1000;
const known = new Map<string, { at: number; who: Who }>();

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- this project doesn't generate a Database type for the Supabase client.
async function whoIs(admin: SupabaseClient<any>, userId: string): Promise<Who> {
  const hit = known.get(userId);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.who;
  let email: string | null = null;
  let orgId: string | null = null;
  try {
    email = (await admin.auth.admin.getUserById(userId)).data.user?.email ?? null;
  } catch {
    // Only used to leave operator accounts out.
  }
  try {
    const { data } = await admin.from("organisation_members").select("org_id").eq("user_id", userId).order("created_at", { ascending: true }).limit(1);
    orgId = (data?.[0]?.org_id as string | undefined) ?? null;
  } catch {
    // Counted without an organisation.
  }
  const who = { email, orgId };
  known.set(userId, { at: Date.now(), who });
  return who;
}

// A coarse cause, never the message itself (it can name an account or a post).
export function analysisErrorClass(message: string): string {
  if (/downloadable video/i.test(message)) return "no_video";
  if (/groq|transcri/i.test(message)) return "transcription";
  if (/apify|usage limit|monthly usage|quota/i.test(message)) return "fetch";
  if (/anthropic|claude|overloaded|rate limit|\b429\b|\b529\b/i.test(message)) return "model";
  return "other";
}

export async function trackOutlier(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  admin: SupabaseClient<any>,
  userId: string | undefined,
  event: Extract<AnalyticsEvent, `outlier_${string}`>,
  properties: Record<string, unknown>,
  dedupe?: string[]
): Promise<void> {
  if (!userId || !analyticsEnabled()) return;
  try {
    const who = await whoIs(admin, userId);
    track({ event, userId, orgId: who.orgId, email: who.email, properties, dedupe });
  } catch {
    // Analytics is best effort.
  }
}
