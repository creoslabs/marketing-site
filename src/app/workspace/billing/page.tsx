import type { Metadata } from "next";
import { getUser, getDisplayName } from "@/lib/supabase/data";
import { AppMain, Button, Card, CardHead, Chip, PageHeader } from "@/components/app/ui";
import { AddPaymentButton, EditBillingButton } from "../billing-actions";
import { getActiveOrg } from "@/lib/signal/org";
import { getAllowance } from "@/lib/signal/usage";
import { PLAN_ANALYSIS_LIMIT, PLAN_WORKSPACE_LIMIT } from "@/lib/signal/plans";
import { allowedReportModes, PLAN_ENTITLEMENTS } from "@/lib/signal/entitlements";
import { getOrgEntitlements } from "@/lib/signal/entitlements-server";
import { createAdminClient } from "@/lib/supabase/admin";
import { UsageMeter } from "@/components/app/usage-meter";
import { ORG_PLANS, PLAN_LABEL, REPORT_MODES, type OrgPlan } from "@/app/signal/report-branding";
import { SIGNAL_PLANS, PRICE_BASIS } from "@/components/site/signal-plans";
import { outlierVisible } from "@/lib/outlier-access";
import { STATE_LABEL } from "@/lib/workspace/overview-model";

export const metadata: Metadata = {
  title: "Billing and subscriptions — Creos Labs",
  robots: { index: false, follow: false },
};

const detailRow: React.CSSProperties = { display: "flex", gap: 16, fontSize: 14 };
const cell: React.CSSProperties = { display: "flex", flexDirection: "column", gap: 2, minWidth: 0 };
const k: React.CSSProperties = { fontSize: 12, color: "var(--ws-ink-45)" };
const v: React.CSSProperties = { fontSize: 14, fontWeight: 600 };

// The list price for a plan, from the same table the public page prints, so the
// two can't disagree. Enterprise is set per customer and a trial isn't charged.
function costOf(plan: OrgPlan, custom: boolean): string {
  if (custom) return "Custom arrangement";
  if (plan === "enterprise") return "Set per customer";
  if (plan === "trial") return "No charge";
  const card = SIGNAL_PLANS.find((p) => p.id === (plan === "agency_pro" ? "agency-pro" : plan));
  return card ? `A$${card.price.toLocaleString("en-AU")} a month` : "—";
}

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

  return (
    <AppMain>
      <PageHeader eyebrow={active ? `Billing · ${active.org.name}` : "Billing"} line1="Billing and subscriptions." sub="Each product is subscribed to separately. Plans are set by Creos Labs for now; online payment isn’t switched on, and nothing is charged here." />

      <section aria-labelledby="subs-h" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <h2 id="subs-h" style={{ margin: 0, fontSize: 13, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--ws-ink-45)" }}>
          Subscriptions
        </h2>

        <Card style={{ padding: 20, gap: 16 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Signal</h3>
              <Chip variant="soft">{allowance ? STATE_LABEL[allowance.plan === "trial" ? "trial" : "active"] : STATE_LABEL.not_subscribed}</Chip>
            </div>
            <Button variant="ghost" size="sm" href="mailto:hello@creos-labs.com?subject=Signal%20plan">
              Change plan
            </Button>
          </div>
          {allowance ? (
            <>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 16 }}>
                <div style={cell}>
                  <span style={k}>Plan</span>
                  <span style={v}>{PLAN_LABEL[allowance.plan]}{custom ? " · custom" : ""}</span>
                </div>
                <div style={cell}>
                  <span style={k}>Cost</span>
                  <span style={v}>{costOf(allowance.plan, custom)}</span>
                </div>
                <div style={cell}>
                  <span style={k}>Billing cycle</span>
                  <span style={v}>Monthly, arranged with Creos Labs</span>
                </div>
                <div style={cell}>
                  <span style={k}>Next billing date</span>
                  <span style={{ ...v, color: "var(--ws-ink-60)", fontWeight: 400 }}>None. Nothing is billed online.</span>
                </div>
              </div>
              <UsageMeter allowance={allowance} />
              {custom && <p style={{ margin: 0, fontSize: 13, color: "var(--ws-ink-60)", lineHeight: 1.5 }}>This organisation has a custom arrangement that differs from the {PLAN_LABEL[allowance.plan]} plan’s standard inclusions, so some limits below won’t match the plan list.</p>}
              <div>
                <span style={{ ...k, display: "block", marginBottom: 6 }}>Signal plans</span>
                {ORG_PLANS.map((plan) => (
                  <div key={plan} style={{ display: "flex", alignItems: "center", gap: 14, padding: "10px 0", borderTop: "1px solid var(--ws-hairline)", opacity: plan === allowance.plan ? 1 : 0.6 }}>
                    <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
                      <span style={{ fontSize: 14, fontWeight: 700 }}>{PLAN_LABEL[plan]}</span>
                      <span style={{ fontSize: 13, color: "var(--ws-ink-60)" }}>
                        {plan === "enterprise" ? "Set per customer" : `${PLAN_WORKSPACE_LIMIT[plan]} brand workspace${PLAN_WORKSPACE_LIMIT[plan] === 1 ? "" : "s"} · ${PLAN_ANALYSIS_LIMIT[plan]} analyses a month`} · reports: {allowedReportModes(PLAN_ENTITLEMENTS[plan]).map((m) => REPORT_MODES.find((r) => r.id === m)?.label).join(", ")}
                      </span>
                    </div>
                    {plan === allowance.plan && <Chip variant="soft">Your plan</Chip>}
                  </div>
                ))}
                <span style={{ display: "block", marginTop: 8, fontSize: 12, color: "var(--ws-ink-45)" }}>{PRICE_BASIS}</span>
              </div>
            </>
          ) : (
            <p style={{ margin: 0, fontSize: 14, color: "var(--ws-ink-60)" }}>{active ? "Signal’s plan and usage couldn’t be read just now. Try again shortly." : "Create or join an organisation to subscribe to Signal."}</p>
          )}
        </Card>

        {showOutlier && (
          <Card style={{ padding: 20, gap: 12 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Outlier</h3>
                <Chip variant="soft">{STATE_LABEL.early_access}</Chip>
              </div>
              <Button variant="ghost" size="sm" href="mailto:hello@creos-labs.com?subject=Outlier%20access">
                Ask about Outlier
              </Button>
            </div>
            <p style={{ margin: 0, fontSize: 14, color: "var(--ws-ink-60)", lineHeight: 1.5 }}>Outlier is in early access by invitation. There is no charge, and we’ll give notice before that changes.</p>
          </Card>
        )}
      </section>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 20, alignItems: "stretch" }}>
        <Card style={{ flex: "1 1 320px" }}>
          <CardHead label="Payment method" />
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <span style={{ flex: 1, fontSize: 14, color: "var(--ws-ink-60)" }}>No payment method on file.</span>
            <AddPaymentButton />
          </div>
        </Card>
        <Card style={{ flex: "1 1 320px" }}>
          <CardHead label="Billing details" right={<EditBillingButton />} />
          <div style={detailRow}>
            <span style={{ width: 90, color: "var(--ws-ink-45)" }}>Billed to</span>
            <span>{billedTo}</span>
          </div>
          <div style={detailRow}>
            <span style={{ width: 90, color: "var(--ws-ink-45)" }}>Email</span>
            <span>{email || "—"}</span>
          </div>
          <div style={detailRow}>
            <span style={{ width: 90, color: "var(--ws-ink-45)" }}>ABN</span>
            <span style={{ color: "var(--ws-ink-45)" }}>Not provided</span>
          </div>
        </Card>
      </div>

      <Card>
        <CardHead label="Invoices" />
        <p style={{ margin: 0, fontSize: 14, color: "var(--ws-ink-60)" }}>No invoices yet. They will appear here if online billing is introduced.</p>
      </Card>
    </AppMain>
  );
}
