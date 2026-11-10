import { revalidateOutlier } from "@/lib/outlier/cache";
import { NextResponse, after } from "next/server";
import { getUser } from "@/lib/supabase/data";
import { createClient } from "@/lib/supabase/server";
import { isCadence } from "@/lib/outlier/handle-health";

// Removes one platform from a creator. If that was the creator's only
// handle, the now-empty creator card is removed too rather than left
// lingering with nothing to show.
export async function DELETE(_request: Request, ctx: RouteContext<"/api/outlier/handles/[id]">) {
  const user = await getUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }
  // Clear the cached Outlier lists once this request has finished writing.
  after(() => revalidateOutlier(user.id));

  const { id } = await ctx.params;
  const supabase = await createClient();

  const { data: handle } = await supabase.from("outlier_handles").select("id, creator_id").eq("id", id).maybeSingle();
  if (!handle) {
    return NextResponse.json({ error: "Handle not found." }, { status: 404 });
  }

  const { error: deleteError } = await supabase.from("outlier_handles").delete().eq("id", id);
  if (deleteError) {
    return NextResponse.json({ error: deleteError.message }, { status: 500 });
  }

  const { count } = await supabase
    .from("outlier_handles")
    .select("id", { count: "exact", head: true })
    .eq("creator_id", handle.creator_id);

  if (!count) {
    await supabase.from("outlier_creators").delete().eq("id", handle.creator_id);
  }

  return NextResponse.json({ ok: true, creatorRemoved: !count });
}

// Sets how often the scheduled pull re-scrapes this handle ("auto", "daily"
// or "weekly"). RLS limits the update to the user's own handles.
export async function PATCH(request: Request, ctx: RouteContext<"/api/outlier/handles/[id]">) {
  const user = await getUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }
  after(() => revalidateOutlier(user.id));

  const body = await request.json().catch(() => null);
  if (!isCadence(body?.cadence)) {
    return NextResponse.json({ error: "cadence must be auto, daily or weekly." }, { status: 400 });
  }

  const { id } = await ctx.params;
  const supabase = await createClient();
  const { data, error } = await supabase.from("outlier_handles").update({ cadence: body.cadence }).eq("id", id).select("id").maybeSingle();
  if (error) {
    // The column arrives with migration 0023.
    return NextResponse.json({ error: /cadence/i.test(error.message) ? "Run migration 0023 in Supabase to enable per-handle schedules." : error.message }, { status: 500 });
  }
  if (!data) {
    return NextResponse.json({ error: "Handle not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true, cadence: body.cadence });
}
