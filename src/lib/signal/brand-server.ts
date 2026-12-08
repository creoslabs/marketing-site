import type { SupabaseClient } from "@supabase/supabase-js";
import { sanitiseFields, INFERABLE, filled, type BrandFields } from "./brand";

// Reading and writing brand profiles, with the service role, after the route has established who the person is and which
// organisation they are in. Every call re-checks that the workspace (client) belongs to that organisation.

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- this project doesn't generate a Database type for the Supabase client.
type Db = SupabaseClient<any>;

export type ProfileRow = {
  id: string;
  version: number;
  status: "draft" | "approved" | "superseded";
  website: string | null;
  fields: BrandFields;
  inferred: string[];
  sources: { kind: "website" | "document" | "manual"; url?: string; retrieved_at?: string }[];
  approved_at: string | null;
  created_at: string;
};

// A person may only have a few automatic extractions a day per workspace: each is a website fetch and a model call.
export const MAX_EXTRACTIONS_PER_DAY = 5;

export async function clientInOrg(admin: Db, orgId: string, clientId: string): Promise<boolean> {
  const { data } = await admin.from("signal_clients").select("id").eq("id", clientId).eq("org_id", orgId).maybeSingle();
  return Boolean(data);
}

const toRow = (r: Record<string, unknown>): ProfileRow => ({
  id: r.id as string,
  version: r.version as number,
  status: r.status as ProfileRow["status"],
  website: (r.website as string | null) ?? null,
  fields: sanitiseFields(r.fields),
  inferred: Array.isArray(r.inferred) ? (r.inferred as string[]) : [],
  sources: Array.isArray(r.sources) ? (r.sources as ProfileRow["sources"]) : [],
  approved_at: (r.approved_at as string | null) ?? null,
  created_at: r.created_at as string,
});

export async function listProfiles(admin: Db, clientId: string): Promise<ProfileRow[]> {
  const { data } = await admin.from("signal_brand_profiles").select("id, version, status, website, fields, inferred, sources, approved_at, created_at").eq("client_id", clientId).order("version", { ascending: false });
  return (data ?? []).map(toRow);
}

export async function approvedProfile(admin: Db, clientId: string): Promise<ProfileRow | null> {
  const { data } = await admin.from("signal_brand_profiles").select("id, version, status, website, fields, inferred, sources, approved_at, created_at").eq("client_id", clientId).eq("status", "approved").maybeSingle();
  return data ? toRow(data) : null;
}

// How many website retrievals this workspace has had in the last day. Refreshing updates the open draft rather than adding a row, so
// the count comes from the retrievals recorded in the profiles' sources, not from the number of profiles.
export async function extractionsToday(admin: Db, clientId: string): Promise<number> {
  const since = Date.now() - 86_400_000;
  const { data } = await admin.from("signal_brand_profiles").select("sources").eq("client_id", clientId).order("version", { ascending: false }).limit(20);
  let n = 0;
  for (const row of data ?? []) for (const s of (Array.isArray(row.sources) ? row.sources : []) as { kind?: string; retrieved_at?: string }[]) if (s.kind === "website" && s.retrieved_at && Date.parse(s.retrieved_at) >= since) n++;
  return n;
}

// Save a draft: update the open draft if there is one, otherwise start the next version. `inferred` lists the fields that came from a
// website or document rather than from a person; a field a person has changed is no longer inferred.
export async function saveDraft(admin: Db, args: { orgId: string; userId: string; clientId: string; website: string | null; fields: unknown; inferred: string[]; sources: ProfileRow["sources"]; appendSources?: boolean }): Promise<ProfileRow | null> {
  const fields = sanitiseFields(args.fields);
  const have = new Set<string>(filled(fields));
  // Requirements and prohibitions are only ever a person's; whatever the caller says, they are never marked inferred.
  const inferred = [...new Set(args.inferred)].filter((k) => (INFERABLE as string[]).includes(k) && have.has(k));
  const existing = await listProfiles(admin, args.clientId);
  const draft = existing.find((p) => p.status === "draft");
  // When a draft is refreshed from a website, the earlier retrievals stay on record (the daily limit counts them).
  const sources = args.appendSources && draft ? [...draft.sources, ...args.sources].slice(-30) : args.sources;
  const payload = { website: args.website, fields, inferred, sources };
  if (draft) {
    const { data } = await admin.from("signal_brand_profiles").update(payload).eq("id", draft.id).select("id, version, status, website, fields, inferred, sources, approved_at, created_at").maybeSingle();
    return data ? toRow(data) : null;
  }
  const version = (existing[0]?.version ?? 0) + 1;
  const { data } = await admin
    .from("signal_brand_profiles")
    .insert({ client_id: args.clientId, org_id: args.orgId, version, status: "draft", created_by: args.userId, ...payload })
    .select("id, version, status, website, fields, inferred, sources, approved_at, created_at")
    .maybeSingle();
  return data ? toRow(data) : null;
}

// Approve a draft: the previous approved version is kept as superseded, and the draft becomes the one assessments use.
export async function approveDraft(admin: Db, args: { orgId: string; userId: string; clientId: string; profileId: string }): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data: p } = await admin.from("signal_brand_profiles").select("id, status, client_id, org_id").eq("id", args.profileId).maybeSingle();
  if (!p || p.client_id !== args.clientId || p.org_id !== args.orgId) return { ok: false, error: "Profile not found." };
  if (p.status !== "draft") return { ok: false, error: "Only a draft can be approved." };
  await admin.from("signal_brand_profiles").update({ status: "superseded" }).eq("client_id", args.clientId).eq("status", "approved");
  const { error } = await admin.from("signal_brand_profiles").update({ status: "approved", approved_by: args.userId, approved_at: new Date().toISOString() }).eq("id", args.profileId);
  return error ? { ok: false, error: "Couldn't approve it." } : { ok: true };
}

export async function listDocuments(admin: Db, clientId: string): Promise<{ id: string; filename: string; chars: number; created_at: string }[]> {
  const { data } = await admin.from("signal_brand_documents").select("id, filename, text_content, created_at").eq("client_id", clientId).order("created_at", { ascending: false }).limit(20);
  return (data ?? []).map((d) => ({ id: d.id, filename: d.filename, chars: String(d.text_content).length, created_at: d.created_at }));
}

export async function documentTexts(admin: Db, clientId: string): Promise<string[]> {
  const { data } = await admin.from("signal_brand_documents").select("text_content").eq("client_id", clientId).order("created_at", { ascending: false }).limit(5);
  return (data ?? []).map((d) => String(d.text_content));
}

export type BrandReportData = { version: number; approvedAt: string | null; result: import("./brand").AlignmentResult | null; checkedAt: string | null };

// For a report: the workspace's approved profile (null when there is none, and then the report has no brand section) and the latest
// alignment made against exactly that version.
export async function brandForReport(admin: Db, clientId: string | null, assetId: string): Promise<BrandReportData | null> {
  if (!clientId) return null;
  const profile = await approvedProfile(admin, clientId).catch(() => null);
  if (!profile) return null;
  const { data } = await admin.from("signal_brand_alignments").select("result, created_at").eq("asset_id", assetId).eq("profile_id", profile.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
  return { version: profile.version, approvedAt: profile.approved_at, result: (data?.result as BrandReportData["result"]) ?? null, checkedAt: data?.created_at ?? null };
}
