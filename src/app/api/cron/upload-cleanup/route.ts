import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

// Deletes uploads nobody used: files sent to storage whose analysis never started (a closed tab, a failed start). Runs daily from
// vercel.json with `Authorization: Bearer $CRON_SECRET`, like the other cron routes. Only files older than a day that no analysis
// names are removed, at most MAX_PER_RUN at a time, and the list comes from public.abandoned_uploads (migration 0039).
export const runtime = "nodejs";
export const maxDuration = 60;

const MIN_AGE = "24 hours";
const MAX_PER_RUN = 500;
const BATCH = 100;

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) return NextResponse.json({ error: "CRON_SECRET not configured." }, { status: 503 });
  if (request.headers.get("authorization") !== `Bearer ${cronSecret}`) return NextResponse.json({ error: "Unauthorised." }, { status: 401 });

  const admin = createAdminClient();
  const { data, error } = await admin.rpc("abandoned_uploads", { older_than: MIN_AGE, max_rows: MAX_PER_RUN });
  if (error) {
    // Before migration 0039 there is nothing to list: say so instead of failing the schedule.
    return NextResponse.json({ ok: false, reason: "The cleanup function is not installed (run migration 0039)." }, { status: 200 });
  }

  const names = ((data ?? []) as { name: string }[]).map((r) => r.name);
  let removed = 0;
  for (let i = 0; i < names.length; i += BATCH) {
    const chunk = names.slice(i, i + BATCH);
    const { error: removeError } = await admin.storage.from("signal-assets").remove(chunk);
    if (!removeError) removed += chunk.length;
  }
  return NextResponse.json({ ok: true, found: names.length, removed, olderThan: MIN_AGE });
}
