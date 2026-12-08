import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireOrg } from "@/lib/signal/org";
import { classifyAsset } from "@/lib/signal/classify-run";

// Classify one earlier creative from the frames Signal kept. One creative per request, so the page can show real progress and a failure
// affects only that creative. Members and above; the creative must be in the person's organisation.
export const maxDuration = 60;

export async function POST(request: Request) {
  const auth = await requireOrg("member");
  if (!auth.ok) return auth.response;
  if (!auth.org) return NextResponse.json({ error: "Set up your organisation first." }, { status: 409 });
  const body = (await request.json().catch(() => null)) as { assetId?: unknown } | null;
  const assetId = typeof body?.assetId === "string" && /^[0-9a-f-]{36}$/i.test(body.assetId) ? body.assetId : null;
  if (!assetId) return NextResponse.json({ error: "Choose a creative." }, { status: 400 });
  const outcome = await classifyAsset(createAdminClient(), { orgId: auth.org.id, userId: auth.user.id }, assetId);
  const status = outcome.status === "not_found" ? 404 : outcome.status === "limit" ? 429 : outcome.status === "unavailable" ? 503 : outcome.status === "failed" ? 502 : 200;
  return NextResponse.json(outcome, { status });
}
