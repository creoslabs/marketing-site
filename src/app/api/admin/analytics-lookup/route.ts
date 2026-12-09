import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requirePlatformAdmin } from "@/lib/platform-admin";
import { opaqueId } from "@/lib/analytics";

// Platform operator only: turns the ids seen in PostHog back into who they are. PostHog holds one-way
// ids, so this works the other way round: it computes the id for each account here and matches them.
// Nothing is stored, nothing is sent to PostHog, and only the fields an operator needs are returned.
export const runtime = "nodejs";

const MAX_IDS = 50;
const PAGE = 200;
const MAX_PAGES = 10; // 2,000 accounts; the answer says so if there are more

type Match =
  | { kind: "person"; id: string; email: string | null; name: string | null; createdAt: string | null; memberships: { organisation: string; role: string }[] }
  | { kind: "organisation"; id: string; name: string; plan: string | null; members: number }
  | { kind: "unknown"; id: string };

export async function POST(request: Request) {
  const auth = await requirePlatformAdmin();
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const raw = typeof body?.ids === "string" ? body.ids : Array.isArray(body?.ids) ? body.ids.join("\n") : "";
  const ids = [...new Set(raw.split(/[\s,]+/).map((s: string) => s.trim()).filter(Boolean))].slice(0, MAX_IDS) as string[];
  if (ids.length === 0) return NextResponse.json({ error: "Paste one or more ids from PostHog." }, { status: 400 });

  let admin;
  try {
    admin = createAdminClient();
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Not configured." }, { status: 503 });
  }

  const wanted = new Set(ids);
  const people = new Map<string, { userId: string; email: string | null; name: string | null; createdAt: string | null }>();
  let truncated = false;
  for (let page = 1; page <= MAX_PAGES && people.size < wanted.size; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: PAGE });
    if (error) return NextResponse.json({ error: "Couldn't read accounts." }, { status: 502 });
    for (const u of data.users) {
      const hashed = opaqueId(u.id);
      if (wanted.has(hashed) || wanted.has(u.id)) {
        const meta = u.user_metadata as Record<string, unknown> | null;
        people.set(wanted.has(hashed) ? hashed : u.id, { userId: u.id, email: u.email ?? null, name: typeof meta?.full_name === "string" ? meta.full_name : null, createdAt: u.created_at ?? null });
      }
    }
    if (data.users.length < PAGE) break;
    if (page === MAX_PAGES) truncated = true;
  }

  const { data: orgRows } = await admin.from("organisations").select("id, name, plan").limit(2000).returns<{ id: string; name: string; plan: string | null }[]>();
  const orgs = new Map<string, { id: string; name: string; plan: string | null }>();
  for (const o of orgRows ?? []) {
    const hashed = opaqueId(o.id);
    if (wanted.has(hashed)) orgs.set(hashed, o);
    else if (wanted.has(o.id)) orgs.set(o.id, o);
  }

  const userIds = [...people.values()].map((p) => p.userId);
  const { data: memberRows } = userIds.length
    ? await admin.from("organisation_members").select("user_id, role, organisations(name)").in("user_id", userIds).returns<{ user_id: string; role: string; organisations: { name: string } | { name: string }[] | null }[]>()
    : { data: [] as { user_id: string; role: string; organisations: { name: string } | { name: string }[] | null }[] };
  const orgNameOf = (o: { name: string } | { name: string }[] | null) => (Array.isArray(o) ? o[0]?.name : o?.name) ?? "Unnamed";
  const memberships = new Map<string, { organisation: string; role: string }[]>();
  for (const m of memberRows ?? []) memberships.set(m.user_id, [...(memberships.get(m.user_id) ?? []), { organisation: orgNameOf(m.organisations), role: m.role }]);

  const orgIds = [...orgs.values()].map((o) => o.id);
  const { data: countRows } = orgIds.length ? await admin.from("organisation_members").select("org_id").in("org_id", orgIds) : { data: [] as { org_id: string }[] };
  const counts = new Map<string, number>();
  for (const r of countRows ?? []) counts.set(r.org_id, (counts.get(r.org_id) ?? 0) + 1);

  const results: Match[] = ids.map((id) => {
    const p = people.get(id);
    if (p) return { kind: "person", id, email: p.email, name: p.name, createdAt: p.createdAt, memberships: memberships.get(p.userId) ?? [] };
    const o = orgs.get(id);
    if (o) return { kind: "organisation", id, name: o.name, plan: o.plan, members: counts.get(o.id) ?? 0 };
    return { kind: "unknown", id };
  });

  return NextResponse.json({ results, truncated, limit: MAX_IDS }, { headers: { "cache-control": "no-store" } });
}
