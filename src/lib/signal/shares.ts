import { randomBytes } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { siteUrl } from "@/lib/integrations/config";

// Read-only report links a team can send to a client. The token is the only
// thing that grants access, so it is long and random; links can be switched off
// at any time or set to expire. Everything here uses the service role: the
// share tables have no browser-facing access at all.

export type ShareState = {
  token: string;
  url: string;
  createdAt: string;
  expiresAt: string | null;
  views: number;
  lastViewedAt: string | null;
};

type ShareRow = { token: string; created_at: string; expires_at: string | null; views: number | null; last_viewed_at: string | null };

const COLUMNS = "token, created_at, expires_at, views, last_viewed_at";

export const shareUrl = (token: string) => `${siteUrl()}/share/signal/${token}`;

// 24 URL-safe characters from 18 random bytes: 144 bits, not guessable.
export function newShareToken(): string {
  return randomBytes(18).toString("base64url");
}

export function isShareToken(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{20,64}$/.test(value);
}

function toState(row: ShareRow): ShareState {
  return { token: row.token, url: shareUrl(row.token), createdAt: row.created_at, expiresAt: row.expires_at, views: row.views ?? 0, lastViewedAt: row.last_viewed_at };
}

function isLive(row: { expires_at: string | null }, now = Date.now()): boolean {
  return row.expires_at === null || new Date(row.expires_at).getTime() > now;
}

// The link currently switched on for an asset, if any. Null when there is none
// — and also before migration 0024, when the table doesn't exist yet.
export async function getActiveShare(assetId: string): Promise<ShareState | null> {
  try {
    const admin = createAdminClient();
    const { data, error } = await admin.from("signal_shares").select(COLUMNS).eq("asset_id", assetId).is("revoked_at", null).order("created_at", { ascending: false }).returns<ShareRow[]>();
    if (error || !data) return null;
    const live = data.find((row) => isLive(row));
    return live ? toState(live) : null;
  } catch {
    return null;
  }
}

// Turns a link on. If one is already on it is returned as it is, so clicking
// Share twice doesn't mint two links to the same report.
export async function createShare(args: { assetId: string; orgId: string | null; userId: string; expiresInDays: number | null }): Promise<ShareState> {
  const existing = await getActiveShare(args.assetId);
  if (existing) return existing;

  const admin = createAdminClient();
  const expiresAt = args.expiresInDays ? new Date(Date.now() + args.expiresInDays * 24 * 60 * 60 * 1000).toISOString() : null;
  const { data, error } = await admin
    .from("signal_shares")
    .insert({ token: newShareToken(), asset_id: args.assetId, org_id: args.orgId, created_by: args.userId, expires_at: expiresAt })
    .select(COLUMNS)
    .single<ShareRow>();
  if (error || !data) throw new Error(error?.message ?? "Couldn't create the link.");
  return toState(data);
}

// Turns every link for an asset off. Anyone holding one gets the "no longer
// available" page from then on.
export async function revokeShares(assetId: string): Promise<void> {
  const admin = createAdminClient();
  const { error } = await admin.from("signal_shares").update({ revoked_at: new Date().toISOString() }).eq("asset_id", assetId).is("revoked_at", null);
  if (error) throw new Error(error.message);
}

export type ResolvedShare = { assetId: string; orgId: string | null };

// Looks a token up for the public page. Null for anything unknown, switched
// off, or expired — the caller shows the same page for all three, so a visitor
// can't tell which tokens ever existed. A successful lookup counts as a view.
export async function resolveShare(token: string, opts: { count?: boolean } = {}): Promise<ResolvedShare | null> {
  if (!isShareToken(token)) return null;
  try {
    const admin = createAdminClient();
    const { data } = await admin.from("signal_shares").select("id, asset_id, org_id, expires_at, revoked_at, views").eq("token", token).maybeSingle();
    if (!data || data.revoked_at || !isLive(data)) return null;
    // Best effort: a failed counter update must never hide the report. Only the
    // page itself counts a view; metadata and icon requests just look.
    if (opts.count !== false) await admin
      .from("signal_shares")
      .update({ views: (data.views ?? 0) + 1, last_viewed_at: new Date().toISOString() })
      .eq("id", data.id);
    return { assetId: data.asset_id, orgId: data.org_id };
  } catch {
    return null;
  }
}
