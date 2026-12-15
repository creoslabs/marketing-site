import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireOrg } from "@/lib/signal/org";
import { cleanName } from "@/app/signal/data";
import { parsePrefs } from "@/app/signal/report-branding";
import { publicError } from "@/lib/signal/public-error";

const MAX_WORKSPACE_NAME = 60;
// The logo sits in the uploader's own storage folder (the only place the
// browser may write), under org-logo/.
const LOGO_PATH = /^[0-9a-f-]{36}\/org-logo\/[^/]+\.(png|jpe?g|webp|svg)$/i;

// Renames the workspace and/or sets or removes its logo. Admins and owners.
export async function PATCH(request: Request) {
  const auth = await requireOrg("admin");
  if (!auth.ok) return auth.response;
  if (!auth.org) return NextResponse.json({ error: "Workspaces aren't set up yet." }, { status: 409 });

  const body = await request.json().catch(() => null);
  const updates: { name?: string; logo_path?: string | null; report_branding?: ReturnType<typeof parsePrefs> } = {};

  if (body && "name" in body) {
    const name = cleanName(body.name, MAX_WORKSPACE_NAME);
    if (!name) return NextResponse.json({ error: "Give the workspace a name." }, { status: 400 });
    updates.name = name;
  }
  if (body && "logoPath" in body) {
    if (body.logoPath === null) {
      updates.logo_path = null;
    } else if (typeof body.logoPath === "string" && LOGO_PATH.test(body.logoPath) && body.logoPath.startsWith(`${auth.user.id}/`)) {
      updates.logo_path = body.logoPath;
    } else {
      return NextResponse.json({ error: "That logo file isn't valid." }, { status: 400 });
    }
  }
  // Report branding preferences. Validated field by field; whether a mode can
  // actually be used is decided by the plan when a report is made.
  if (body && "reportBranding" in body) updates.report_branding = parsePrefs(body.reportBranding);
  if (Object.keys(updates).length === 0) return NextResponse.json({ error: "Nothing to change." }, { status: 400 });

  const admin = createAdminClient();
  const { data: before } = await admin.from("organisations").select("logo_path").eq("id", auth.org.id).maybeSingle();
  const { error } = await admin.from("organisations").update(updates).eq("id", auth.org.id);
  if (error) return NextResponse.json({ error: publicError(error, "Couldn't save the workspace settings. Try again in a moment.", "team/org") }, { status: 500 });

  // The replaced or removed logo is no longer referenced — don't leave it behind.
  if ("logo_path" in updates && before?.logo_path && before.logo_path !== updates.logo_path) {
    await admin.storage.from("signal-assets").remove([before.logo_path]);
  }
  return NextResponse.json({ ok: true });
}
