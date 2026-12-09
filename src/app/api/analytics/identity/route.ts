import { NextResponse } from "next/server";
import { getVerifiedUser } from "@/lib/supabase/data";
import { getActiveOrg } from "@/lib/signal/org";
import { opaqueId } from "@/lib/analytics";
import { isPlatformAdminEmail } from "@/lib/platform-admin";

// Tells the browser who to count its analytics events as, without the browser ever holding the
// salt. The ids are the same opaque ids the server events use, so one person is one person, and
// one organisation is one organisation, in PostHog. Operator and development accounts are told
// not to capture at all, matching track().
export async function GET() {
  const user = await getVerifiedUser();
  if (!user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  const capture = !(isPlatformAdminEmail(user.email) || process.env.ANALYTICS_EXCLUDE === "true");
  // Looking the organisation up never creates anything: the app shell has already resolved it for this page.
  const active = capture ? await getActiveOrg().catch(() => null) : null;
  return NextResponse.json({ id: opaqueId(user.id), org: active ? opaqueId(active.org.id) : null, capture }, { headers: { "cache-control": "no-store" } });
}
