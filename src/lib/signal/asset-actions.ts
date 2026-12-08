import { parseCorrection, recordCorrection, sanitiseStored, type Correction } from "./context-correction";
import type { SupabaseClient } from "@supabase/supabase-js";
import { atLeast, type Role } from "./roles";
import { isReviewStatus, isApproval, reviewCan, validateTransition, type ReviewStatus } from "./review";
import { DIMENSIONS, dimensionOf } from "./taxonomy";

// Everything a person can do to one or more assets from the library or a report, behind one definition so the single and the
// bulk routes check the same things. The route has already established who the person is and which organisation they are
// acting in; nothing here trusts an id from the browser: every asset is looked up and must belong to that organisation (and to
// the active workspace when one is chosen).

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- this project doesn't generate a Database type for the Supabase client.
type Db = SupabaseClient<any>;

export type AssetAction =
  | { type: "status"; status: ReviewStatus; note?: string }
  | { type: "reviewer"; reviewerId: string | null }
  | { type: "campaign"; campaign: string | null }
  // A name for the team's use. Null clears it, so the file name shows again. The file name itself is never changed.
  | { type: "rename"; name: string | null }
  | { type: "tag_add"; tag: string }
  | { type: "tag_remove"; tag: string }
  | { type: "archive" }
  | { type: "restore" }
  | { type: "note"; body: string; internal: boolean }
  // `value: null` records "not known"; `reset` removes the correction so the inferred value shows again.
  | { type: "classification"; dimension: string; value: string | null; reset: boolean }
  // A correction of how Signal read the creative. Recorded with who made it; it takes effect in a reassessment, never on a saved score.
  | { type: "context"; correction: Correction };

export const MAX_BULK = 100;

const isMissingColumn = (e: { code?: string; message?: string }) => ["42703", "PGRST204"].includes(String(e.code)) || /column .* does not exist|schema cache/i.test(e.message ?? "");

const clean = (v: unknown, max: number) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "");

// What came from the browser is checked here and nowhere else trusted. Null with a reason when it is not a valid action.
export function parseAction(raw: unknown): { ok: true; action: AssetAction } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") return { ok: false, error: "Nothing to do." };
  const r = raw as Record<string, unknown>;
  switch (r.type) {
    case "status": {
      if (!isReviewStatus(r.status)) return { ok: false, error: "That isn't a review status." };
      const note = clean(r.note, 1000);
      return { ok: true, action: { type: "status", status: r.status, ...(note ? { note } : {}) } };
    }
    case "reviewer":
      return { ok: true, action: { type: "reviewer", reviewerId: typeof r.reviewerId === "string" && /^[0-9a-f-]{36}$/i.test(r.reviewerId) ? r.reviewerId : null } };
    case "campaign": {
      const campaign = clean(r.campaign, 80);
      return { ok: true, action: { type: "campaign", campaign: campaign || null } };
    }
    case "rename": {
      const name = clean(r.name, 120);
      return { ok: true, action: { type: "rename", name: name || null } };
    }
    case "tag_add":
    case "tag_remove": {
      const tag = clean(r.tag, 40).toLowerCase();
      if (!tag) return { ok: false, error: "A tag can't be empty." };
      return { ok: true, action: { type: r.type, tag } };
    }
    case "archive":
    case "restore":
      return { ok: true, action: { type: r.type } };
    case "note": {
      const body = typeof r.body === "string" ? r.body.trim().slice(0, 4000) : "";
      if (!body) return { ok: false, error: "A note can't be empty." };
      return { ok: true, action: { type: "note", body, internal: r.internal !== false } };
    }
    case "classification": {
      const d = typeof r.dimension === "string" ? dimensionOf(r.dimension) : null;
      if (!d) return { ok: false, error: "That isn't something Signal classifies." };
      if (r.reset === true) return { ok: true, action: { type: "classification", dimension: d.key, value: null, reset: true } };
      if (r.value === null) return { ok: true, action: { type: "classification", dimension: d.key, value: null, reset: false } };
      if (typeof r.value !== "string" || !d.values.some((x) => x.value === r.value)) return { ok: false, error: `That isn't a ${d.label.toLowerCase()} Signal knows.` };
      return { ok: true, action: { type: "classification", dimension: d.key, value: r.value, reset: false } };
    }
    case "context": {
      const c = parseCorrection(r.correction);
      if (!c.ok) return { ok: false, error: c.error };
      return { ok: true, action: { type: "context", correction: c.correction } };
    }
    default:
      return { ok: false, error: "Unknown action." };
  }
}

// The lowest role that may do each action. Approval is higher (see review.ts).
export function roleAllows(action: AssetAction, role: Role): { ok: true } | { ok: false; reason: string } {
  if (!atLeast(role, "member")) return { ok: false, reason: "Your role can look at creative but not change it." };
  if (action.type === "status" && isApproval(action.status) && !reviewCan.approve(role)) return { ok: false, reason: "Only an admin or owner can approve a creative for testing." };
  return { ok: true };
}

export type ActionContext = { admin: Db; orgId: string; userId: string; role: Role; clientId: string | null | undefined };
export type ActionResult = { updated: number; skipped: { id: string; reason: string }[] };

type AssetRow = { id: string; org_id: string | null; client_id: string | null; review_status: string | null; reviewer_id: string | null };

// Apply one action to up to MAX_BULK assets. Assets that are not in the organisation (or the active workspace) are skipped as "not
// found", the same answer as for an asset that does not exist, so one organisation cannot learn another's ids.
export async function applyAssetAction(ctx: ActionContext, ids: string[], action: AssetAction): Promise<ActionResult> {
  const allowed = roleAllows(action, ctx.role);
  if (!allowed.ok) return { updated: 0, skipped: ids.map((id) => ({ id, reason: allowed.reason })) };
  const unique = [...new Set(ids)].slice(0, MAX_BULK);

  // A first read can fail until migration 0032 has been run; then there is nothing to update.
  const { data, error } = await ctx.admin.from("signal_assets").select("id, org_id, client_id, review_status, reviewer_id").in("id", unique).returns<AssetRow[]>();
  if (error) return { updated: 0, skipped: unique.map((id) => ({ id, reason: "This needs the latest database update." })) };
  const found = new Map((data ?? []).map((a) => [a.id, a]));
  const inScope = (a: AssetRow | undefined) => !!a && a.org_id === ctx.orgId && (ctx.clientId === undefined || ctx.clientId === null ? true : a.client_id === ctx.clientId);

  const skipped: ActionResult["skipped"] = [];
  const targets: AssetRow[] = [];
  for (const id of unique) {
    const a = found.get(id);
    if (inScope(a)) targets.push(a!);
    else skipped.push({ id, reason: "Not found." });
  }
  if (targets.length === 0) return { updated: 0, skipped };
  const targetIds = targets.map((t) => t.id);

  // A reviewer has to be a member of this organisation.
  if (action.type === "reviewer" && action.reviewerId) {
    const { data: member } = await ctx.admin.from("organisation_members").select("user_id").eq("org_id", ctx.orgId).eq("user_id", action.reviewerId).maybeSingle();
    if (!member) return { updated: 0, skipped: [...skipped, ...targetIds.map((id) => ({ id, reason: "That person isn't in this organisation." }))] };
  }

  const event = (asset: AssetRow, kind: "status" | "reviewer" | "approval", from: string | null, to: string | null, note?: string) => ({
    asset_id: asset.id,
    org_id: ctx.orgId,
    actor_id: ctx.userId,
    kind,
    from_value: from,
    to_value: to,
    note: note ?? null,
  });

  let updated = 0;
  const fail = (reason: string) => targetIds.forEach((id) => skipped.push({ id, reason }));

  switch (action.type) {
    case "status": {
      const events: ReturnType<typeof event>[] = [];
      const ok: string[] = [];
      for (const t of targets) {
        const from = isReviewStatus(t.review_status) ? t.review_status : "assessment_complete";
        const verdict = validateTransition(from, action.status, ctx.role);
        if (!verdict.ok) {
          skipped.push({ id: t.id, reason: verdict.reason });
          continue;
        }
        ok.push(t.id);
        events.push(event(t, isApproval(action.status) ? "approval" : "status", from, action.status, action.note));
      }
      if (ok.length) {
        const { error: e } = await ctx.admin.from("signal_assets").update({ review_status: action.status }).in("id", ok);
        if (e) return { updated: 0, skipped: [...skipped, ...ok.map((id) => ({ id, reason: "Couldn't save." }))] };
        await ctx.admin.from("signal_review_events").insert(events);
        updated = ok.length;
      }
      break;
    }
    case "reviewer": {
      const { error: e } = await ctx.admin.from("signal_assets").update({ reviewer_id: action.reviewerId }).in("id", targetIds);
      if (e) fail("Couldn't save.");
      else {
        await ctx.admin.from("signal_review_events").insert(targets.map((t) => event(t, "reviewer", t.reviewer_id, action.reviewerId)));
        updated = targetIds.length;
      }
      break;
    }
    case "campaign": {
      const { error: e } = await ctx.admin.from("signal_assets").update({ campaign: action.campaign }).in("id", targetIds);
      if (e) fail("Couldn't save.");
      else updated = targetIds.length;
      break;
    }
    case "rename": {
      if (targets.length !== 1) return { updated: 0, skipped: [...skipped, ...targetIds.map((id) => ({ id, reason: "Rename one creative at a time." }))] };
      const { error: e } = await ctx.admin.from("signal_assets").update({ display_name: action.name }).eq("id", targets[0].id);
      if (e) fail(isMissingColumn(e) ? "This needs the latest database update." : "Couldn't save.");
      else updated = 1;
      break;
    }
    case "archive":
    case "restore": {
      const archiving = action.type === "archive";
      const { error: e } = await ctx.admin
        .from("signal_assets")
        .update(archiving ? { archived_at: new Date().toISOString() } : { archived_at: null })
        .in("id", targetIds);
      if (e) fail("Couldn't save.");
      else updated = targetIds.length;
      break;
    }
    case "tag_add": {
      const { error: e } = await ctx.admin.from("signal_asset_tags").upsert(targetIds.map((id) => ({ asset_id: id, org_id: ctx.orgId, tag: action.tag })), { onConflict: "asset_id,tag", ignoreDuplicates: true });
      if (e) fail("Couldn't save.");
      else updated = targetIds.length;
      break;
    }
    case "tag_remove": {
      const { error: e } = await ctx.admin.from("signal_asset_tags").delete().in("asset_id", targetIds).eq("tag", action.tag);
      if (e) fail("Couldn't save.");
      else updated = targetIds.length;
      break;
    }
    case "note": {
      // Notes belong to one asset at a time.
      if (targets.length !== 1) return { updated: 0, skipped: [...skipped, ...targetIds.map((id) => ({ id, reason: "Notes are added to one creative at a time." }))] };
      const { error: e } = await ctx.admin.from("signal_asset_notes").insert({ asset_id: targets[0].id, org_id: ctx.orgId, author_id: ctx.userId, body: action.body, internal: action.internal });
      if (e) fail("Couldn't save.");
      else updated = 1;
      break;
    }
    case "context": {
      if (targets.length !== 1) return { updated: 0, skipped: [...skipped, ...targetIds.map((id) => ({ id, reason: "Correct one creative at a time." }))] };
      // The correction lives beside the analysis, which is left exactly as it was: the saved score and findings do not change.
      const { data: row, error: readErr } = await ctx.admin.from("signal_assets").select("analysis_meta").eq("id", targets[0].id).maybeSingle();
      if (readErr || !row) { fail("Couldn't save."); break; }
      const meta = (row.analysis_meta && typeof row.analysis_meta === "object" ? row.analysis_meta : {}) as Record<string, unknown>;
      const next = recordCorrection(sanitiseStored(meta.contextCorrection), action.correction, ctx.userId, new Date().toISOString());
      const { error: e } = await ctx.admin.from("signal_assets").update({ analysis_meta: { ...meta, contextCorrection: next } }).eq("id", targets[0].id);
      if (e) fail("Couldn't save.");
      else updated = 1;
      break;
    }
    case "classification": {
      const rows = targetIds;
      const { error: e } = action.reset
        ? await ctx.admin.from("signal_classification_overrides").delete().in("asset_id", rows).eq("dimension", action.dimension)
        : await ctx.admin.from("signal_classification_overrides").upsert(
            rows.map((id) => ({ asset_id: id, org_id: ctx.orgId, dimension: action.dimension, value: action.value, set_by: ctx.userId, set_at: new Date().toISOString() })),
            { onConflict: "asset_id,dimension" }
          );
      if (e) fail("Couldn't save.");
      else updated = rows.length;
      break;
    }
  }
  return { updated, skipped };
}

export const DIMENSION_LABELS = Object.fromEntries(DIMENSIONS.map((d) => [d.key, d.label]));
