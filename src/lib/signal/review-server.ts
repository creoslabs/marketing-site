import { createClient } from "@/lib/supabase/server";
import { listMembers } from "./team";
import { normaliseStatus, type ReviewStatus } from "./review";
import { combineClassifications, readStoredClassification, resolveClassification, type Resolved } from "./taxonomy";
import type { CreativeLabels } from "./label-edits";

// What the report's status panel shows for one creative: whether its analysis is marked complete, the history of that, internal
// notes, tags, and how the creative was classified (inferred, and any correction). Reads go through the
// person's own session (row-level security limits them to their organisation); every table is read as "none yet" when
// migration 0032 has not been run, so a report never fails because of it.

export type ReviewData = {
  status: ReviewStatus;
  events: { id: string; kind: string; from: string | null; to: string | null; note: string | null; actor: string; at: string }[];
  notes: { id: string; body: string; internal: boolean; author: string; at: string }[];
  tags: string[];
  classification: Partial<Record<string, Resolved>>;
  // Whether anything has been inferred at all (older analyses have no classification).
  classified: boolean;
};

export async function getReviewData(assetId: string, orgId: string | null): Promise<ReviewData> {
  const supabase = await createClient();
  const [asset, events, notes, tags, overrides, members, backfill] = await Promise.all([
    supabase.from("signal_assets").select("review_status, classification:analysis_meta->classification").eq("id", assetId).maybeSingle(),
    supabase.from("signal_review_events").select("id, kind, from_value, to_value, note, actor_id, created_at").eq("asset_id", assetId).order("created_at", { ascending: false }).limit(50),
    supabase.from("signal_asset_notes").select("id, body, internal, author_id, created_at").eq("asset_id", assetId).order("created_at", { ascending: false }).limit(50),
    supabase.from("signal_asset_tags").select("tag").eq("asset_id", assetId),
    supabase.from("signal_classification_overrides").select("dimension, value").eq("asset_id", assetId),
    orgId ? listMembers(orgId).catch(() => []) : Promise.resolve([]),
    // Labels from classifying the kept frames (migration 0034), filling only what the analysis left without a label, as in the library.
    supabase.from("signal_asset_classifications").select("classification").eq("asset_id", assetId).maybeSingle(),
  ]);
  const name = (id: string | null) => members.find((m) => m.userId === id)?.name ?? "Someone";
  const stored = combineClassifications(readStoredClassification((asset.data as { classification?: unknown } | null)?.classification), readStoredClassification((backfill.data as { classification?: unknown } | null)?.classification));
  const over: Record<string, string | null> = {};
  for (const o of overrides.data ?? []) over[o.dimension] = o.value;
  return {
    status: normaliseStatus(asset.data?.review_status),
    events: (events.data ?? []).filter((e) => e.kind !== "reviewer" && normaliseStatus(e.from_value) !== normaliseStatus(e.to_value)).map((e) => ({ id: e.id, kind: e.kind, from: e.from_value, to: e.to_value, note: e.note, actor: name(e.actor_id), at: e.created_at })),
    notes: (notes.data ?? []).map((n) => ({ id: n.id, body: n.body, internal: n.internal, author: name(n.author_id), at: n.created_at })),
    tags: (tags.data ?? []).map((t) => t.tag).sort(),
    classification: resolveClassification(stored, over),
    classified: Boolean(stored),
  };
}

// How one creative is described (its labels), for the report's Overview: the analysis's own classification, else the one from classifying
// earlier creative, with any correction applied, the same rules the library and the opportunity map use. Null when it cannot be read.
export async function getCreativeLabels(assetId: string): Promise<CreativeLabels | null> {
  const supabase = await createClient();
  const [asset, backfill, overrides] = await Promise.all([
    supabase.from("signal_assets").select("classification:analysis_meta->classification").eq("id", assetId).maybeSingle(),
    supabase.from("signal_asset_classifications").select("classification").eq("asset_id", assetId).maybeSingle(),
    supabase.from("signal_classification_overrides").select("dimension, value").eq("asset_id", assetId),
  ]);
  if (asset.error) return null;
  const stored = combineClassifications(readStoredClassification((asset.data as { classification?: unknown } | null)?.classification), readStoredClassification((backfill.data as { classification?: unknown } | null)?.classification));
  const over: Record<string, string | null> = {};
  for (const o of (overrides.data ?? []) as { dimension: string; value: string | null }[]) over[o.dimension] = o.value;
  const inferred = Object.fromEntries(Object.entries(stored?.inferred ?? {}).flatMap(([k, v]) => (v ? [[k, v.value]] : [])));
  return { resolved: resolveClassification(stored, over), inferred, overrides: over };
}

// Just the status, for the report's header. Read as "in progress" when the column cannot be read (before migration 0032).
export async function getAnalysisStatus(assetId: string): Promise<ReviewStatus> {
  const supabase = await createClient();
  const { data } = await supabase.from("signal_assets").select("review_status").eq("id", assetId).maybeSingle();
  return normaliseStatus(data?.review_status);
}
