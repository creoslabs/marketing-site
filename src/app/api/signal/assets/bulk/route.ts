import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireOrg } from "@/lib/signal/org";
import { getClientScope } from "@/lib/signal/scope";
import { applyAssetAction, MAX_BULK, parseAction } from "@/lib/signal/asset-actions";

// One action on several creatives from the library. The person's role is checked by `requireOrg` and again per action; every
// asset must belong to their organisation and to the workspace they are in. Anything else is reported back as skipped.
export async function POST(request: Request) {
  const auth = await requireOrg("member");
  if (!auth.ok) return auth.response;
  if (!auth.org) return NextResponse.json({ error: "Set up your organisation first." }, { status: 409 });

  const body = (await request.json().catch(() => null)) as { ids?: unknown; action?: unknown } | null;
  const ids = Array.isArray(body?.ids) ? body.ids.filter((x): x is string => typeof x === "string" && /^[0-9a-f-]{36}$/i.test(x)) : [];
  if (ids.length === 0) return NextResponse.json({ error: "Choose at least one creative." }, { status: 400 });
  if (ids.length > MAX_BULK) return NextResponse.json({ error: `Choose up to ${MAX_BULK} at a time.` }, { status: 400 });
  const parsed = parseAction(body?.action);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  if (parsed.action.type === "note") return NextResponse.json({ error: "Notes are added to one creative at a time." }, { status: 400 });

  const scope = await getClientScope();
  const result = await applyAssetAction({ admin: createAdminClient(), orgId: auth.org.id, userId: auth.user.id, role: auth.role, clientId: scope.clientId }, ids, parsed.action);
  // Nothing changed: not found if every asset was outside the organisation or workspace, forbidden if a rule stopped it.
  if (result.updated === 0) {
    const forbidden = result.skipped.some((x) => x.reason !== "Not found.");
    return NextResponse.json(result, { status: forbidden ? 403 : 404 });
  }
  return NextResponse.json(result);
}
