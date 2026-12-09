import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireOrg } from "@/lib/signal/org";
import { judgeBrandAlignment } from "@/lib/signal/brand";
import { approvedProfile } from "@/lib/signal/brand-server";
import { trackedAnthropic } from "@/lib/posthog-server";

// Check one creative against its workspace's APPROVED brand profile. One model call, only when asked. The result is stored with the
// profile version it was made against and is kept apart from the readiness score.
export const maxDuration = 60;

const MAX_FRAMES = 6;

export async function POST(request: Request) {
  const auth = await requireOrg("member");
  if (!auth.ok) return auth.response;
  if (!auth.org) return NextResponse.json({ error: "Set up your organisation first." }, { status: 409 });
  const body = (await request.json().catch(() => null)) as { assetId?: unknown; refresh?: unknown } | null;
  const assetId = typeof body?.assetId === "string" && /^[0-9a-f-]{36}$/i.test(body.assetId) ? body.assetId : null;
  if (!assetId) return NextResponse.json({ error: "Choose a creative." }, { status: 400 });

  const admin = createAdminClient();
  const { data: asset } = await admin.from("signal_assets").select("id, org_id, client_id, format, storage_path").eq("id", assetId).maybeSingle();
  if (!asset || asset.org_id !== auth.org.id) return NextResponse.json({ error: "Asset not found." }, { status: 404 });
  if (!asset.client_id) return NextResponse.json({ error: "This creative isn't in a workspace with a brand profile." }, { status: 409 });
  const profile = await approvedProfile(admin, asset.client_id);
  if (!profile) return NextResponse.json({ error: "Approve a brand profile for this workspace first." }, { status: 409 });

  // The same profile version gives the same answer: it is reused unless a refresh is asked for.
  if (body?.refresh !== true) {
    const { data: prior } = await admin.from("signal_brand_alignments").select("result, created_at").eq("asset_id", assetId).eq("profile_id", profile.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (prior) return NextResponse.json({ result: prior.result, at: prior.created_at, reused: true });
  }

  let frames: { t: number; buffer: Buffer; mediaType: "image/jpeg" }[] = [];
  if (asset.format === "video") {
    const { data } = await admin.from("signal_frames").select("t, storage_path").eq("asset_id", assetId).order("t", { ascending: true });
    const rows = data ?? [];
    const step = Math.max(1, Math.ceil(rows.length / MAX_FRAMES));
    const picked = rows.filter((_, i) => i % step === 0).slice(0, MAX_FRAMES);
    frames = (
      await Promise.all(
        picked.map(async (r) => {
          const { data: blob } = await admin.storage.from("signal-assets").download(r.storage_path);
          return blob ? { t: r.t as number, buffer: Buffer.from(await blob.arrayBuffer()), mediaType: "image/jpeg" as const } : null;
        })
      )
    ).filter((x): x is NonNullable<typeof x> => x !== null);
  } else {
    const { data: blob } = await admin.storage.from("signal-assets").download(asset.storage_path);
    if (blob) frames = [{ t: 0, buffer: Buffer.from(await blob.arrayBuffer()), mediaType: "image/jpeg" }];
  }
  if (frames.length === 0) return NextResponse.json({ error: "There's no frame left to check this against." }, { status: 409 });

  try {
    const { result } = await judgeBrandAlignment({ frames, fields: profile.fields, version: profile.version }, trackedAnthropic({ distinctId: auth.user.id, orgId: auth.org?.id ?? null, sessionId: assetId }, "signal_brand_alignment"));
    await admin.from("signal_brand_alignments").insert({ asset_id: assetId, org_id: auth.org.id, profile_id: profile.id, result, created_by: auth.user.id });
    return NextResponse.json({ result, at: new Date().toISOString(), reused: false });
  } catch (e) {
    console.warn("[brand] alignment failed:", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "Couldn't check brand alignment just now." }, { status: 502 });
  }
}
