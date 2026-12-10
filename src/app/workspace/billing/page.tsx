import type { Metadata } from "next";
import { getUser, getDisplayName } from "@/lib/supabase/data";
import { getActiveOrg } from "@/lib/signal/org";
import { getAllowance } from "@/lib/signal/usage";
import { getOrgEntitlements } from "@/lib/signal/entitlements-server";
import { createAdminClient } from "@/lib/supabase/admin";
import { outlierVisible } from "@/lib/outlier-access";
import { BillingScreen } from "./billing-screen";

export const metadata: Metadata = {
  title: "Billing and subscriptions — Creos Labs",
  robots: { index: false, follow: false },
};

export default async function BillingPage() {
  const user = await getUser();
  const email = user?.email ?? "";
  const billedTo = getDisplayName(user);
  const active = await getActiveOrg();
  const [allowance, entitlements] = await Promise.all([
    active ? getAllowance(createAdminClient(), active.org.id).catch(() => null) : Promise.resolve(null),
    active ? getOrgEntitlements(active.org.id).catch(() => null) : Promise.resolve(null),
  ]);
  const showOutlier = outlierVisible(email);
  const custom = !!entitlements?.overridden;

  return <BillingScreen orgName={active?.org.name ?? null} billedTo={billedTo} email={email} allowance={allowance} custom={custom} showOutlier={showOutlier} />;
}
