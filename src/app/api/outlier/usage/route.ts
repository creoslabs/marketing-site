import { NextResponse } from "next/server";
import { getVerifiedUser } from "@/lib/supabase/data";
import { getApifyHealth, SPEND_GUARD_PCT } from "@/lib/outlier/key-health";

// This month's Apify usage for the signed-in user's token, so "Pull all" can
// say what it is about to spend against. The lookup itself is free.
export async function GET() {
  const user = await getVerifiedUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }
  const userKey = typeof user.user_metadata?.outlier_apify_api_key === "string" ? user.user_metadata.outlier_apify_api_key : null;
  const { status, usage } = await getApifyHealth(userKey || process.env.APIFY_API_TOKEN);
  return NextResponse.json({ status, usage, guardPct: SPEND_GUARD_PCT });
}
