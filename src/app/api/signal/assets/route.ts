import { NextResponse } from "next/server";
import { getUser } from "@/lib/supabase/data";
import { createClient } from "@/lib/supabase/server";
import { getActiveOrg } from "@/lib/signal/org";

// Lightweight list used by the Compare picker — id/filename/score only, no
// signed preview URLs, since the picker just needs names to choose between.
export async function GET(request: Request) {
  const user = await getUser();
  if (!user) {
    return NextResponse.json({ assets: [] }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const format = searchParams.get("format");
  if (format !== "video" && format !== "static" && format !== "carousel") {
    return NextResponse.json({ error: "format must be 'video', 'static' or 'carousel'." }, { status: 400 });
  }

  const supabase = await createClient();
  const org = await getActiveOrg();
  let q = supabase.from("signal_assets").select("id, filename, score").eq("format", format).eq("status", "done").order("created_at", { ascending: false });
  // Only the workspace being worked in — someone in two workspaces shouldn't
  // see one's assets while comparing in the other.
  if (org) q = q.eq("org_id", org.org.id);
  const { data } = await q.returns<{ id: string; filename: string; score: number | null }[]>();

  return NextResponse.json({
    assets: (data ?? []).map((a) => ({ id: a.id, filename: a.filename, score: a.score ?? 0 })),
  });
}
