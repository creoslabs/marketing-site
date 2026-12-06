import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireOrg } from "@/lib/signal/org";
import { can } from "@/lib/signal/roles";
import { createShare, revokeShares } from "@/lib/signal/shares";

const EXPIRY_CHOICES = [7, 30, 90];

// The asset has to be in the caller's own workspace; another workspace's id
// reads as "not found".
async function authorise(assetId: string) {
  const auth = await requireOrg("member");
  if (!auth.ok) return { error: auth.response };
  if (!can.share(auth.role)) return { error: NextResponse.json({ error: "You can't share reports." }, { status: 403 }) };

  const admin = createAdminClient();
  const { data: asset } = await admin.from("signal_assets").select("id, org_id, user_id").eq("id", assetId).maybeSingle();
  const inWorkspace = auth.org ? asset?.org_id === auth.org.id : asset?.user_id === auth.user.id;
  if (!asset || !inWorkspace) return { error: NextResponse.json({ error: "Asset not found." }, { status: 404 }) };
  return { auth, asset };
}

// Turns on a read-only link for this report (or returns the one that's on).
export async function POST(request: Request, ctx: RouteContext<"/api/signal/assets/[id]/share">) {
  const { id } = await ctx.params;
  const checked = await authorise(id);
  if ("error" in checked) return checked.error;

  const body = await request.json().catch(() => null);
  const days = Number(body?.expiresInDays);
  const expiresInDays = EXPIRY_CHOICES.includes(days) ? days : null;

  try {
    const share = await createShare({ assetId: id, orgId: checked.auth.org?.id ?? null, userId: checked.auth.user.id, expiresInDays });
    return NextResponse.json({ share });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Couldn't create the link.";
    // The table arrives with migration 0024.
    return NextResponse.json({ error: /signal_shares/i.test(message) ? "Share links need the latest database migration." : message }, { status: 500 });
  }
}

// Turns the link off for good; the report can be shared again with a new one.
export async function DELETE(_request: Request, ctx: RouteContext<"/api/signal/assets/[id]/share">) {
  const { id } = await ctx.params;
  const checked = await authorise(id);
  if ("error" in checked) return checked.error;

  try {
    await revokeShares(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Couldn't turn the link off." }, { status: 500 });
  }
}
