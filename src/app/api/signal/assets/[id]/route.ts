import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireOrg } from "@/lib/signal/org";
import { can } from "@/lib/signal/roles";
import { applyAssetAction, parseAction } from "@/lib/signal/asset-actions";

// Anyone can delete what they uploaded; deleting a teammate's work takes an
// admin. Runs with the service role (a teammate's files aren't theirs as far as
// Storage's own rules go), so the workspace and role checks here are the guard.
export async function DELETE(_request: Request, ctx: RouteContext<"/api/signal/assets/[id]">) {
  const auth = await requireOrg("member");
  if (!auth.ok) return auth.response;
  const { user, org, role } = auth;

  const { id } = await ctx.params;
  const admin = createAdminClient();

  const { data: asset } = await admin.from("signal_assets").select("format, storage_path, user_id, org_id").eq("id", id).maybeSingle();

  // Another workspace's asset, or none at all: both are simply "not found".
  const inWorkspace = org ? asset?.org_id === org.id : asset?.user_id === user.id;
  if (!asset || !inWorkspace) {
    return NextResponse.json({ error: "Asset not found." }, { status: 404 });
  }

  if (asset.user_id !== user.id && !can.deleteAnything(role)) {
    return NextResponse.json({ error: "Only the person who uploaded this, or an admin, can delete it." }, { status: 403 });
  }

  // Storage objects aren't cascade-deleted with the row — clean them up
  // explicitly. Videos keep no original file after analysis (see
  // analyze/route.ts); their only visual record is the persisted keyframes.
  if (asset.format === "video") {
    const { data: frames } = await admin.from("signal_frames").select("storage_path").eq("asset_id", id);
    const paths = (frames ?? []).map((f) => f.storage_path);
    if (paths.length > 0) {
      await admin.storage.from("signal-assets").remove(paths);
    }
  } else if (asset.format === "carousel") {
    // Every slide is its own file; the asset row only names the first.
    const { data: slides } = await admin.from("signal_asset_slides").select("storage_path").eq("asset_id", id);
    const paths = [...new Set([asset.storage_path as string, ...(slides ?? []).map((s) => s.storage_path as string)])].filter(Boolean);
    if (paths.length > 0) await admin.storage.from("signal-assets").remove(paths);
  } else {
    await admin.storage.from("signal-assets").remove([asset.storage_path]);
  }

  // Criteria, findings, frames, beats and any share links go with the row.
  const { error: deleteError } = await admin.from("signal_assets").delete().eq("id", id);
  if (deleteError) {
    return NextResponse.json({ error: deleteError.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}

// One action on one creative from its report: a status, a note, a tag, a correction to the classification, a
// campaign, archive or restore. Checked exactly as the bulk route is.
export async function PATCH(request: Request, ctx: RouteContext<"/api/signal/assets/[id]">) {
  const auth = await requireOrg("member");
  if (!auth.ok) return auth.response;
  if (!auth.org) return NextResponse.json({ error: "Set up your organisation first." }, { status: 409 });
  const { id } = await ctx.params;
  const parsed = parseAction(await request.json().catch(() => null));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const result = await applyAssetAction({ admin: createAdminClient(), orgId: auth.org.id, userId: auth.user.id, role: auth.role, clientId: undefined }, [id], parsed.action);
  if (result.updated === 0) {
    const reason = result.skipped[0]?.reason ?? "Couldn't save.";
    return NextResponse.json({ error: reason }, { status: reason === "Not found." ? 404 : 403 });
  }
  return NextResponse.json({ ok: true });
}
