import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireOrg } from "@/lib/signal/org";
import { track } from "@/lib/analytics";

// Marks the welcome setup finished ("complete") or hides the checklist
// ("dismiss"). Owners and admins only; it only ever touches their own account.
export async function POST(request: Request) {
  const auth = await requireOrg("admin");
  if (!auth.ok) return auth.response;
  if (!auth.org) return NextResponse.json({ error: "Workspaces aren't set up yet." }, { status: 409 });

  const body = await request.json().catch(() => null);
  const now = new Date().toISOString();
  const updates = body?.action === "complete" ? { onboarded_at: now } : body?.action === "dismiss" ? { onboarding_dismissed_at: now } : null;
  if (!updates) return NextResponse.json({ error: "Unknown action." }, { status: 400 });

  const { error } = await createAdminClient().from("organisations").update(updates).eq("id", auth.org.id);
  // Before migration 0028 the flag columns don't exist; the setup still works
  // (it's gated on having a workspace), so don't fail it for that.
  if (error && !/onboarded_at|onboarding_dismissed_at|column/i.test(error.message)) return NextResponse.json({ error: error.message }, { status: 500 });
  // The first steps of the activation funnel: finishing setup, or leaving it. Once per organisation however often it is sent.
  track({ event: body.action === "complete" ? "onboarding_completed" : "onboarding_dismissed", userId: auth.user.id, orgId: auth.org.id, email: auth.user.email ?? null, dedupe: [auth.org.id, body.action] });
  return NextResponse.json({ ok: true });
}
