import { AppMain, PageHeader } from "@/components/app/ui";
import { Disclosure } from "@/components/app/controls";
import { ActionButton, Callout, ItemList, Panel, PanelHead, Pill } from "@/components/signal/signal-ui";
import { ORG_PLANS, PLAN_LABEL, REPORT_MODES, type OrgPlan } from "@/app/signal/report-branding";
import { PLAN_ANALYSIS_LIMIT, PLAN_WORKSPACE_LIMIT } from "@/lib/signal/plans";
import { allowedReportModes, PLAN_ENTITLEMENTS } from "@/lib/signal/entitlements";
import type { Allowance } from "@/lib/signal/usage";
import { SIGNAL_PLANS, PRICE_BASIS } from "@/components/site/signal-plans";
import { STATE_LABEL } from "@/lib/workspace/overview-model";
import { AddPaymentButton, EditBillingButton } from "../billing-actions";
import b from "./billing-screen.module.css";

// The list price for a plan, from the same table the public page prints, so the two can't disagree. Enterprise is set per customer and a
// trial isn't charged.
function costOf(plan: OrgPlan, custom: boolean): string {
  if (custom) return "Custom arrangement";
  if (plan === "enterprise") return "Set per customer";
  if (plan === "trial") return "No charge";
  const card = SIGNAL_PLANS.find((p) => p.id === (plan === "agency_pro" ? "agency-pro" : plan));
  return card ? `A$${card.price.toLocaleString("en-AU")} a month` : "—";
}

export type BillingProps = {
  orgName: string | null;
  billedTo: string;
  email: string;
  allowance: Allowance | null;
  custom: boolean;
  // Whether this person may use Outlier. When not, it is shown as coming soon.
  showOutlier: boolean;
};

// Billing and subscriptions, from data already loaded. Each product is subscribed to separately; online payment is not switched on.
export function BillingScreen({ orgName, billedTo, email, allowance, custom, showOutlier }: BillingProps) {
  const fraction = allowance && !allowance.unlimited && allowance.limit ? Math.min(1, allowance.used / allowance.limit) : 0;
  const resets = allowance ? new Date(allowance.resetsOn).toLocaleDateString("en-US", { month: "long", day: "numeric" }) : null;
  return (
    <AppMain>
      <div className={b.page}>
        <PageHeader eyebrow={orgName ? `Billing · ${orgName}` : "Billing"} line1="Billing and subscriptions" sub="Each product is subscribed to separately. Plans are set by Creos Labs for now; online payment isn’t switched on, and nothing is charged here." />

        <section aria-labelledby="subs-h" className={b.section}>
          <h2 id="subs-h" className={b.sectionTitle}>
            Subscriptions
          </h2>

          <Panel>
            <PanelHead
              overline="Subscription"
              title={
                <>
                  Signal <Pill tone="accent">{allowance ? STATE_LABEL[allowance.plan === "trial" ? "trial" : "active"] : STATE_LABEL.not_subscribed}</Pill>
                </>
              }
              action={
                <ActionButton variant="secondary" href="mailto:hello@creos-labs.com?subject=Signal%20plan">
                  Change plan
                </ActionButton>
              }
            />
            {allowance ? (
              <div className={b.stack}>
                <dl className={b.figures}>
                  <div className={b.figure}>
                    <dt>Plan</dt>
                    <dd>
                      {PLAN_LABEL[allowance.plan]}
                      {custom ? " · custom" : ""}
                    </dd>
                  </div>
                  <div className={b.figure}>
                    <dt>Cost</dt>
                    <dd>{costOf(allowance.plan, custom)}</dd>
                  </div>
                  <div className={b.figure}>
                    <dt>Billing cycle</dt>
                    <dd>Monthly, arranged with Creos Labs</dd>
                  </div>
                  <div className={b.figure}>
                    <dt>Next billing date</dt>
                    <dd className="quiet">None. Nothing is billed online.</dd>
                  </div>
                </dl>

                <div className={b.usage}>
                  <div className={b.usageRow}>
                    <span>Analyses this month</span>
                    <span className={b.usageNum}>{allowance.unlimited ? `${allowance.used} · Unlimited` : `${allowance.used} of ${allowance.limit.toLocaleString("en-AU")}`}</span>
                  </div>
                  <div className={b.track} role="progressbar" aria-valuemin={0} aria-valuemax={allowance.limit} aria-valuenow={allowance.used} aria-label="Analyses used this month">
                    <span className={`${b.fill} ${allowance.state === "ok" ? "" : b.fillWarn}`} style={{ width: allowance.unlimited ? "0%" : `${Math.round(fraction * 100)}%` }} />
                  </div>
                  <span className={b.note}>Resets {resets}. Re-analysing a file you’ve already analysed is free.</span>
                </div>

                {custom && <Callout>This organisation has a custom arrangement that differs from the {PLAN_LABEL[allowance.plan]} plan’s standard inclusions, so some limits below won’t match the plan list.</Callout>}

                <Disclosure summary="All Signal plans">
                  <ItemList
                    empty=""
                    items={ORG_PLANS.map((plan) => ({
                      key: plan,
                      label: (
                        <span className={`${b.planText} ${plan === allowance.plan ? "" : b.dim}`}>
                          <span className={b.planName}>{PLAN_LABEL[plan]}</span>
                          <span className={b.planDetail}>
                            {plan === "enterprise" ? "Set per customer" : `${PLAN_WORKSPACE_LIMIT[plan]} brand workspace${PLAN_WORKSPACE_LIMIT[plan] === 1 ? "" : "s"} · ${PLAN_ANALYSIS_LIMIT[plan]} analyses a month`} · reports: {allowedReportModes(PLAN_ENTITLEMENTS[plan]).map((m) => REPORT_MODES.find((r) => r.id === m)?.label).join(", ")}
                          </span>
                        </span>
                      ),
                      detail: plan === allowance.plan ? <Pill tone="accent">Your plan</Pill> : undefined,
                    }))}
                  />
                  <p className={b.note}>{PRICE_BASIS}</p>
                </Disclosure>
              </div>
            ) : (
              <p className={b.body}>{orgName ? "Signal’s plan and usage couldn’t be read just now. Try again shortly." : "Create or join an organisation to subscribe to Signal."}</p>
            )}
          </Panel>

          <Panel>
            <PanelHead
              overline="Subscription"
              title={
                <>
                  Outlier <Pill tone={showOutlier ? "accent" : "neutral"}>{showOutlier ? STATE_LABEL.early_access : STATE_LABEL.coming_soon}</Pill>
                </>
              }
              action={
                showOutlier ? (
                  <ActionButton variant="secondary" href="mailto:hello@creos-labs.com?subject=Outlier%20access">
                    Ask about Outlier
                  </ActionButton>
                ) : (
                  <ActionButton variant="secondary" disabled aria-disabled="true">
                    Coming soon
                  </ActionButton>
                )
              }
            />
            <p className={b.body}>{showOutlier ? "Outlier is in early access by invitation. There is no charge, and we’ll give notice before that changes." : "Outlier isn’t available yet. When it is, you’ll subscribe to it here."}</p>
          </Panel>
        </section>

        <div className={b.pair}>
          <Panel>
            <PanelHead title="Payment method" />
            <div className={b.inline}>
              <span className={b.body}>No payment method on file.</span>
              <AddPaymentButton />
            </div>
          </Panel>
          <Panel>
            <PanelHead title="Billing details" action={<EditBillingButton />} />
            <dl className={b.kv}>
              <div>
                <dt>Billed to</dt>
                <dd>{billedTo}</dd>
              </div>
              <div>
                <dt>Email</dt>
                <dd>{email || "—"}</dd>
              </div>
              <div>
                <dt>ABN</dt>
                <dd className={b.quiet}>Not provided</dd>
              </div>
            </dl>
          </Panel>
        </div>

        <Panel>
          <PanelHead title="Invoices" />
          <p className={b.body}>No invoices yet. They will appear here if online billing is introduced.</p>
        </Panel>
      </div>
    </AppMain>
  );
}
