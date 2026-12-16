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
  // "cleared" marks a version whose brand information was removed by Clear brand profile.
  sources: { kind: "website" | "document" | "manual" | "cleared"; url?: string; retrieved_at?: string }[];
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

// Clear brand profile: the workspace goes back to having no brand information, as a new workspace starts.
//  - Every version of this workspace's profile (approved, draft and superseded) loses its fields, website and inferred marks, and
//    stops being in use. The rows stay, holding no brand information, so version numbers keep rising, a cache keyed on an old version
//    can never match a new profile, and the website retrievals the daily limit counts (kind and time only, no address) stay counted.
//  - Its guideline documents are deleted, so the next "Draft from website" cannot draw on them.
//  - Brand alignment results made against those versions are deleted: they compared creative with information that no longer exists,
//    and a report only ever shows the alignment for the approved version, so none of them could be shown again.
//  - Analyses are not touched. Their scores and recommendations stay exactly as they were made.
// Only rows of this workspace in this organisation are read or written.
export async function clearProfile(admin: Db, args: { orgId: string; clientId: string; now?: () => Date }): Promise<{ ok: true; versions: number; documents: number } | { ok: false; error: string }> {
  const at = (args.now?.() ?? new Date()).toISOString();
  const { data: rows, error: readError } = await admin.from("signal_brand_profiles").select("id, status, sources").eq("client_id", args.clientId).eq("org_id", args.orgId);
  if (readError) return { ok: false, error: "Couldn't clear the brand profile. Nothing was changed; try again." };
  const list = (rows ?? []) as { id: string; status: ProfileRow["status"]; sources: unknown }[];
  // Stop using the approved version first, so a failure part-way never leaves a half-cleared profile in use.
  if (list.some((r) => r.status === "approved")) {
    const { error } = await admin.from("signal_brand_profiles").update({ status: "superseded" }).eq("client_id", args.clientId).eq("org_id", args.orgId).eq("status", "approved");
    if (error) return { ok: false, error: "Couldn't clear the brand profile. Nothing was changed; try again." };
  }
  for (const r of list) {
    const before = (Array.isArray(r.sources) ? r.sources : []) as ProfileRow["sources"];
    const kept = before.map((s) => ({ kind: s.kind, ...(s.retrieved_at ? { retrieved_at: s.retrieved_at } : {}) }));
    const sources = kept.some((s) => s.kind === "cleared") ? kept : [...kept, { kind: "cleared" as const, retrieved_at: at }];
    const { error } = await admin
      .from("signal_brand_profiles")
      .update({ status: "superseded", fields: {}, website: null, inferred: [], sources })
      .eq("id", r.id)
      .eq("client_id", args.clientId)
      .eq("org_id", args.orgId);
    if (error) return { ok: false, error: "The profile is no longer in use, but some of its information couldn't be removed. Try Clear again." };
  }
  const ids = list.map((r) => r.id);
  if (ids.length) await admin.from("signal_brand_alignments").delete().in("profile_id", ids).eq("org_id", args.orgId);
  const { data: docs } = await admin.from("signal_brand_documents").delete().eq("client_id", args.clientId).eq("org_id", args.orgId).select("id");
  return { ok: true, versions: list.length, documents: (docs ?? []).length };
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
