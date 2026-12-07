import { NextResponse } from "next/server";
import { getVerifiedUser } from "@/lib/supabase/data";

// The platform operator: the person (or few people) who run Creos Labs and may
// invite customers and manage every workspace. This is separate from a
// workspace "admin", who only manages their own workspace.
//
// Set PLATFORM_ADMIN_EMAILS to a comma-separated list of addresses. With it
// unset, nobody is an operator, so the safe default is no access.

export function isPlatformAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const allowed = (process.env.PLATFORM_ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(email.trim().toLowerCase());
}

type Verified = { id: string; email: string };

// For API routes and pages. Uses the verified session (checked with Supabase,
// not just the cookie), requires a confirmed address, and answers 404 rather
// than 403 so these routes don't announce themselves to anyone else.
export async function requirePlatformAdmin(): Promise<{ ok: true; user: Verified } | { ok: false; response: NextResponse }> {
  const user = await getVerifiedUser();
  if (!user?.email || !user.email_confirmed_at || !isPlatformAdminEmail(user.email)) {
    return { ok: false, response: NextResponse.json({ error: "Not found." }, { status: 404 }) };
  }
  return { ok: true, user: { id: user.id, email: user.email } };
}
