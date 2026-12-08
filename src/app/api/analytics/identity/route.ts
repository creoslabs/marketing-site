import { NextResponse } from "next/server";
import { getVerifiedUser } from "@/lib/supabase/data";
import { opaqueId } from "@/lib/analytics";
import { isPlatformAdminEmail } from "@/lib/platform-admin";

// Tells the browser who to count its analytics events as, without the browser ever holding the
// salt. The id is the same opaque id the server events use, so one person is one person in
// PostHog. Operator and development accounts are told not to capture at all, matching track().
export async function GET() {
  const user = await getVerifiedUser();
  if (!user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  const capture = !(isPlatformAdminEmail(user.email) || process.env.ANALYTICS_EXCLUDE === "true");
  return NextResponse.json({ id: opaqueId(user.id), capture }, { headers: { "cache-control": "no-store" } });
}
