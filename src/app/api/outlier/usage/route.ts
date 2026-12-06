import { NextResponse } from "next/server";
import { getVerifiedUser } from "@/lib/supabase/data";
import { getApifyHealth, SPEND_GUARD_PCT } from "@/lib/outlier/key-health";
import { optionalServerKey } from "@/lib/server-keys";

// This month's usage of the shared Apify account, so "Pull all" can say what it
// is about to spend against. The lookup itself is free.
export async function GET() {
  const user = await getVerifiedUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }
  const { status, usage } = await getApifyHealth(optionalServerKey("APIFY_API_TOKEN"));
  return NextResponse.json({ status, usage, guardPct: SPEND_GUARD_PCT });
}
