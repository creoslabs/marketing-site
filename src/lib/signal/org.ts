import { getCookieDomain } from "@/lib/supabase/cookie-domain";
import { cache } from "react";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUser, getVerifiedUser } from "@/lib/supabase/data";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { atLeast, DEFAULT_WORKSPACE_NAME, isRole, type Role } from "./roles";

// Workspaces: which one the signed-in person is working in, and what they may
// do there. A person can belong to several (their own, plus an agency they've
// been invited to); the one in use is remembered in a cookie.

export const ORG_COOKIE = "signal_org";

export type OrgSummary = { id: string; name: string; logoPath: string | null };
export type OrgContext = { org: OrgSummary; role: Role };
type Membership = OrgContext & { joinedAt: string };

type MembershipRow = {
  role: string;
  created_at: string;
  organisations: { id: string; name: string; logo_path: string | null } | { id: string; name: string; logo_path: string | null }[] | null;
};

function toMemberships(rows: MembershipRow[]): Membership[] {
  const out: Membership[] = [];
  for (const row of rows) {
    const org = Array.isArray(row.organisations) ? row.organisations[0] : row.organisations;
    if (!org || !isRole(row.role)) continue;
    out.push({ org: { id: org.id, name: org.name, logoPath: org.logo_path }, role: row.role, joinedAt: row.created_at });
  }
  return out;
}

// The workspace to use: the one chosen in the cookie if the person is still in
// it, otherwise the one they've been in longest (their own, normally).
export function pickActiveMembership<T extends { org: { id: string }; joinedAt: string }>(memberships: T[], cookieOrgId: string | null | undefined): T | null {
  if (memberships.length === 0) return null;
  const chosen = cookieOrgId ? memberships.find((m) => m.org.id === cookieOrgId) : undefined;
  if (chosen) return chosen;
  return [...memberships].sort((a, b) => a.joinedAt.localeCompare(b.joinedAt))[0];
}

const MEMBERSHIP_SELECT = "role, created_at, organisations(id, name, logo_path)";

// A workspace for someone who has none yet (a brand-new account). Created with
// the service role because the new tables are read-only from the browser.
async function createPersonalWorkspace(userId: string): Promise<Membership | null> {
  try {
    const admin = createAdminClient();
    const { data: org, error } = await admin.from("organisations").insert({ name: DEFAULT_WORKSPACE_NAME, created_by: userId }).select("id, name, logo_path").single();
    if (error || !org) return null;
    const { error: memberError } = await admin.from("organisation_members").insert({ org_id: org.id, user_id: userId, role: "owner" });
    if (memberError) return null;
    return { org: { id: org.id, name: org.name, logoPath: org.logo_path }, role: "owner", joinedAt: new Date().toISOString() };
  } catch {
    return null;
  }
}

async function readCookieOrg(): Promise<string | null> {
  try {
    return (await cookies()).get(ORG_COOKIE)?.value ?? null;
  } catch {
    return null;
  }
}

// Every workspace the signed-in person belongs to. Null means workspaces
// aren't set up in the database yet (migration 0024 hasn't been run), in which
// case Signal behaves as it always did: one person, one library. A brand-new
// account with no workspace gets one created here.
const loadMemberships = cache(async (): Promise<Membership[] | null> => {
  const user = await getUser();
  if (!user) return null;
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.from("organisation_members").select(MEMBERSHIP_SELECT).eq("user_id", user.id).returns<MembershipRow[]>();
    if (error) return null;
    const memberships = toMemberships(data ?? []);
    if (memberships.length > 0) return memberships.sort((a, b) => a.joinedAt.localeCompare(b.joinedAt));
    const created = await createPersonalWorkspace(user.id);
    return created ? [created] : null;
  } catch {
    return null;
  }
});

export const getMemberships = cache(async (): Promise<OrgContext[] | null> => {
  const memberships = await loadMemberships();
  return memberships ? memberships.map(({ org, role }) => ({ org, role })) : null;
});

// The workspace the pages should show, or null before migration 0024.
export const getActiveOrg = cache(async (): Promise<OrgContext | null> => {
  const memberships = await loadMemberships();
  if (!memberships) return null;
  const active = pickActiveMembership(memberships, await readCookieOrg());
  return active ? { org: active.org, role: active.role } : null;
});

export type ApiOrgResult =
  | { ok: true; user: NonNullable<Awaited<ReturnType<typeof getVerifiedUser>>>; org: OrgSummary | null; role: Role }
  | { ok: false; response: NextResponse };

// For API routes. Uses the cryptographically verified user and looks
// membership up with the service role, because these routes act with the
// service role too — this check is the only thing between one workspace's data
// and another's. `org` is null only before migration 0024, when every person is
// effectively the owner of their own library.
const isMissingTable = (e: { code?: string; message?: string }) => ["42P01", "PGRST205"].includes(String(e.code)) || /relation .* does not exist|could not find the table/i.test(e.message ?? "");

export async function requireOrg(minimum: Role): Promise<ApiOrgResult> {
  const user = await getVerifiedUser();
  if (!user) return { ok: false, response: NextResponse.json({ error: "Not signed in." }, { status: 401 }) };

  let admin;
  try {
    admin = createAdminClient();
  } catch (err) {
    return { ok: false, response: NextResponse.json({ error: err instanceof Error ? err.message : "Not configured." }, { status: 503 }) };
  }

  const { data, error } = await admin.from("organisation_members").select(MEMBERSHIP_SELECT).eq("user_id", user.id).returns<MembershipRow[]>();
  if (error) {
    // Only a database that has never had workspaces set up behaves as before. Any other error (a timeout, a dropped connection)
    // must not fall back to "owner with no organisation", which would skip the role, allowance and plan checks: say it failed.
    if (isMissingTable(error)) return { ok: true, user, org: null, role: "owner" };
    return { ok: false, response: NextResponse.json({ error: "Couldn't check your access just now. Try again in a moment." }, { status: 503 }) };
  }

  const memberships = toMemberships(data ?? []);
  let active = pickActiveMembership(memberships, await readCookieOrg());
  if (!active) active = await createPersonalWorkspace(user.id);
  if (!active) return { ok: false, response: NextResponse.json({ error: "Couldn't find your workspace." }, { status: 500 }) };

  if (!atLeast(active.role, minimum)) {
    return { ok: false, response: NextResponse.json({ error: "You don't have permission to do that in this organisation." }, { status: 403 }) };
  }
  return { ok: true, user, org: active.org, role: active.role };
}

// A short-lived link to a workspace's logo, for the UI and the PDFs. The
// service role signs it because teammates didn't upload the file themselves.
export async function signedLogoUrl(logoPath: string | null, expiresInSeconds = 60 * 60): Promise<string | null> {
  if (!logoPath) return null;
  try {
    const admin = createAdminClient();
    const { data } = await admin.storage.from("signal-assets").createSignedUrl(logoPath, expiresInSeconds);
    return data?.signedUrl ?? null;
  } catch {
    return null;
  }
}

// Remembers which workspace the person is working in. HttpOnly: the browser
// never needs to read it, and the server re-checks membership on every request,
// so a hand-edited cookie can't reach a workspace the person isn't in.
export function setOrgCookie(response: NextResponse, orgId: string, host?: string | null) {
  response.cookies.set(ORG_COOKIE, orgId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    // On the production domain the choice is shared with Signal and Outlier, which live on subdomains; elsewhere it stays host-only.
    domain: getCookieDomain(host),
    maxAge: 60 * 60 * 24 * 365,
  });
}
