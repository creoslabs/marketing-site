import type { Metadata } from "next";
import { getUser, getDisplayName } from "@/lib/supabase/data";
import { getActiveOrg } from "@/lib/signal/org";
import { getAllowance } from "@/lib/signal/usage";
import { getOrgEntitlements } from "@/lib/signal/entitlements-server";
import { createAdminClient } from "@/lib/supabase/admin";
import { outlierVisible } from "@/lib/outlier-access";
import { loadBillingOnline } from "@/lib/billing/view";
import { BillingScreen } from "./billing-screen";

export const metadata: Metadata = {
  title: "Billing and subscriptions — Creos Labs",
  robots: { index: false, follow: false },
};

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ checkout?: string; session_id?: string; changed?: string }> }) {
  const { checkout, session_id, changed } = await searchParams;
  const user = await getUser();
  const email = user?.email ?? "";
  const billedTo = getDisplayName(user);
  const active = await getActiveOrg();
  const admin = active ? createAdminClient() : null;
  const entitlements = active ? await getOrgEntitlements(active.org.id).catch(() => null) : null;
  const custom = !!entitlements?.overridden;

  // Online payment first: returning from Checkout may change the plan, and the allowance below should show the new one.
  const online =
    active && admin && user
      ? await loadBillingOnline({ admin, orgId: active.org.id, userId: user.id, email: user.email ?? null, isOwner: active.role === "owner", custom, checkoutParam: checkout, changedParam: changed === "1", sessionId: session_id }).catch((err) => {
          console.error("[billing] couldn't load online billing:", err);
          return null;
        })
      : null;
  const allowance = active && admin ? await getAllowance(admin, active.org.id).catch(() => null) : null;
  const showOutlier = outlierVisible(email);

  return <BillingScreen orgName={active?.org.name ?? null} billedTo={billedTo} email={email} allowance={allowance} custom={custom} showOutlier={showOutlier} online={online} />;
}
