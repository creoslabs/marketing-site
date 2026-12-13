import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requirePlatformAdmin } from "@/lib/platform-admin";
import { getOutlierPause, OUTLIER_PAUSE_KEY } from "@/lib/outlier/pause";

// Platform operator only: read and set the "pause Outlier pulls" switch. See src/lib/outlier/pause.ts for what it holds back.
export const runtime = "nodejs";

export async function GET() {
  const auth = await requirePlatformAdmin();
  if (!auth.ok) return auth.response;
  let admin;
  try {
    admin = createAdminClient();
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Not configured." }, { status: 503 });
  }
  return NextResponse.json(await getOutlierPause(admin));
}

export async function PUT(request: Request) {
  const auth = await requirePlatformAdmin();
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => null);
  if (typeof body?.paused !== "boolean") return NextResponse.json({ error: "Say whether pulls are paused." }, { status: 400 });
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 300) : "";

  let admin;
  try {
    admin = createAdminClient();
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Not configured." }, { status: 503 });
  }
  const { error } = await admin
    .from("platform_settings")
    .upsert({ key: OUTLIER_PAUSE_KEY, value: { paused: body.paused, note: body.paused && note ? note : null }, updated_at: new Date().toISOString(), updated_by: auth.user.id }, { onConflict: "key" });
  if (error) {
    const missing = /42P01|PGRST205|does not exist|schema cache/i.test(`${error.code ?? ""} ${error.message}`);
    return NextResponse.json({ error: missing ? "This needs migration 0043 (platform_settings) applied in Supabase first." : "Couldn’t save that. Try again." }, { status: missing ? 409 : 500 });
  }
  return NextResponse.json(await getOutlierPause(admin));
}
