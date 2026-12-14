import type { ReactNode } from "react";
import { AppMain, PageHeader } from "@/components/app/ui";
import { Disclosure } from "@/components/app/controls";
import { ActionButton, Callout, Cell, ItemList, Panel, PanelHead, Pill, Table, TableHead, TableRow, type PillTone } from "@/components/signal/signal-ui";
import { ORG_PLANS, PLAN_LABEL, REPORT_MODES, type OrgPlan } from "@/app/signal/report-branding";
import { PLAN_ANALYSIS_LIMIT, PLAN_WORKSPACE_LIMIT } from "@/lib/signal/plans";
import { allowedReportModes, PLAN_ENTITLEMENTS } from "@/lib/signal/entitlements";
import type { Allowance } from "@/lib/signal/usage";
import { isPaidPlan, PAID_PLANS } from "@/lib/billing/plans";
import type { BillingOnline } from "@/lib/billing/view";
import { SIGNAL_PLANS, PRICE_BASIS } from "@/components/site/signal-plans";
import { STATE_LABEL } from "@/lib/workspace/overview-model";
import { AddPaymentButton, EditBillingButton, ManageBillingButton, SubscribeButton, SwitchPlanButton } from "../billing-actions";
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

// One line of what a plan includes, for the plan lists.
function planSummary(plan: OrgPlan): string {
  const reports = allowedReportModes(PLAN_ENTITLEMENTS[plan])
    .map((m) => REPORT_MODES.find((r) => r.id === m)?.label)
    .join(", ");
  const size = plan === "enterprise" ? "Set per customer" : `${PLAN_WORKSPACE_LIMIT[plan]} brand workspace${PLAN_WORKSPACE_LIMIT[plan] === 1 ? "" : "s"} · ${PLAN_ANALYSIS_LIMIT[plan]} analyses a month`;
  return `${size} · reports: ${reports}`;
}

const longDate = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

const CARD_BRAND: Record<string, string> = { visa: "Visa", mastercard: "Mastercard", amex: "American Express", discover: "Discover", jcb: "JCB", unionpay: "UnionPay", diners: "Diners Club" };

const INVOICE_STATUS: Record<string, { label: string; tone: PillTone }> = {
  paid: { label: "Paid", tone: "good" },
  open: { label: "Due", tone: "amber" },
  uncollectible: { label: "Unpaid", tone: "bad" },
  void: { label: "Void", tone: "neutral" },
};

export type BillingProps = {
  orgName: string | null;
  billedTo: string;
  email: string;
  allowance: Allowance | null;
  custom: boolean;
  // Whether this person may use Outlier. When not, it is shown as coming soon.
  showOutlier: boolean;
  // Online payment through Stripe. Null while it is off: plans are then arranged with Creos Labs and nothing is charged here.
  online?: BillingOnline | null;
};

// The one notice the Signal panel shows about the subscription's state, most urgent first.
function stateNotice(online: BillingOnline, plan: OrgPlan): ReactNode {
  if (online.pastDue)
    return (
      <Callout tone="amber" title="Your last payment didn’t go through">
        Stripe will try the card again over the next few days. Update it in Manage subscription to keep the {PLAN_LABEL[plan]} plan.
      </Callout>
    );
  if (online.cancelAt)
    return (
      <Callout title={`Your subscription ends on ${longDate(online.cancelAt)}`}>
        After that, the organisation moves to the trial plan’s limits. Your workspaces, library and reports are kept. You can keep the subscription from Manage subscription.
      </Callout>
    );
  if (online.lapsed)
    return <Callout title="Your subscription has ended">The organisation is on the trial plan’s limits. Your workspaces, library and reports are kept. Choose a plan to pick up where you left off.</Callout>;
  return null;
}

function checkoutNotice(online: BillingOnline): ReactNode {
  if (online.checkout === "success") return <Callout title="You’re subscribed">Thanks. Your plan is active now, and Stripe has emailed your receipt.</Callout>;
  if (online.checkout === "pending") return <Callout title="Payment received">Stripe is finishing your subscription. Your plan will update in a moment; refresh this page if it hasn’t.</Callout>;
  if (online.checkout === "cancelled") return <Callout>Checkout was cancelled. Nothing was charged.</Callout>;
  if (online.checkout === "changed") return <Callout title="Plan updated">Your new plan’s limits apply now. Stripe shows any price difference on your invoices.</Callout>;
  return null;
}

// Billing and subscriptions, from data already loaded. Each product is subscribed to separately.
export function BillingScreen({ orgName, billedTo, email, allowance, custom, showOutlier, online = null }: BillingProps) {
  const fraction = allowance && !allowance.unlimited && allowance.limit ? Math.min(1, allowance.used / allowance.limit) : 0;
  const resets = allowance ? new Date(allowance.resetsOn).toLocaleDateString("en-US", { month: "long", day: "numeric" }) : null;
  const choosing = !!online && online.canSubscribe;
  const owner = !!online?.canManage;
  // A paying owner can switch plan from the plan list.
  const switching = !!online && owner && online.live;

  let planAction: ReactNode = (
    <ActionButton variant="secondary" href="mailto:hello@creos-labs.com?subject=Signal%20plan">
      Change plan
    </ActionButton>
  );
  if (online && owner && online.live) planAction = <ManageBillingButton>Manage subscription</ManageBillingButton>;
  else if (online && (choosing || !owner)) planAction = undefined;

  let nextBilling: ReactNode = <dd className="quiet">None. Nothing is billed online.</dd>;
  // The end date is in the notice above the figures, so it isn't repeated here.
  if (online?.live && online.cancelAt) nextBilling = <dd className="quiet">None</dd>;
  else if (online?.live && online.periodEnd) nextBilling = <dd>{longDate(online.periodEnd)}</dd>;
  else if (online) nextBilling = <dd className="quiet">None</dd>;

  return (
    <AppMain>
      <div className={b.page}>
        <PageHeader
          eyebrow={orgName ? `Billing · ${orgName}` : "Billing"}
          line1="Billing and subscriptions"
          sub={online ? "Each product is subscribed to separately. Signal is billed monthly by card, through Stripe." : "Each product is subscribed to separately. Plans are set by Creos Labs for now; online payment isn’t switched on, and nothing is charged here."}
        />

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
              action={planAction}
            />
            {allowance ? (
              <div className={b.stack}>
                {online && checkoutNotice(online)}
                {online && stateNotice(online, allowance.plan)}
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
                    <dd>{online?.live ? "Monthly, by card" : online && allowance.plan === "trial" ? "None" : "Monthly, arranged with Creos Labs"}</dd>
                  </div>
                  <div className={b.figure}>
                    <dt>Next billing date</dt>
                    {nextBilling}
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
                {online && !owner && <p className={b.note}>Only an owner of this organisation can change the plan or payment details.</p>}
                {choosing && owner ? (
                  <div className={b.stack}>
                    <h3 className={b.subTitle}>Choose a plan</h3>
                    <ItemList
                      empty=""
                      items={PAID_PLANS.map((plan) => ({
                        key: plan,
                        label: (
                          <span className={b.planText}>
                            <span className={b.planName}>
                              {PLAN_LABEL[plan]} · {costOf(plan, false)}
                            </span>
                            <span className={b.planDetail}>{planSummary(plan)}</span>
                          </span>
                        ),
                        detail: <SubscribeButton plan={plan} planName={PLAN_LABEL[plan]} />,
                      }))}
                    />
                    <p className={b.note}>
                      {PRICE_BASIS} Need more than 15 brand workspaces? <a href="mailto:hello@creos-labs.com?subject=Signal%20Enterprise">Ask about Enterprise</a>.
                    </p>
                  </div>
                ) : (
                  <Disclosure summary={switching ? "Change plan" : "All Signal plans"}>
                    <ItemList
                      empty=""
                      items={(switching ? PAID_PLANS : ORG_PLANS).map((plan) => ({
                        key: plan,
                        label: (
                          <span className={`${b.planText} ${plan === allowance.plan ? "" : b.dim}`}>
                            <span className={b.planName}>
                              {PLAN_LABEL[plan]}
                              {switching ? ` · ${costOf(plan, false)}` : ""}
                            </span>
                            <span className={b.planDetail}>{planSummary(plan)}</span>
                          </span>
                        ),
                        detail: plan === allowance.plan ? <Pill tone="accent">Your plan</Pill> : switching && isPaidPlan(plan) ? <SwitchPlanButton plan={plan} planName={PLAN_LABEL[plan]} /> : undefined,
                      }))}
                    />
                    <p className={b.note}>{PRICE_BASIS}</p>
                  </Disclosure>
                )}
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

        {/* With online payment on, the card, billing details and invoices are an owner's business; others see the plan above. */}
        {(!online || owner) && (
          <>
            <div className={b.pair}>
              <Panel>
                <PanelHead title="Payment method" />
                {online ? (
                  <div className={b.inline}>
                    <span className={b.body}>
                      {online.card
                        ? `${CARD_BRAND[online.card.brand] ?? online.card.brand} ending ${online.card.last4} · expires ${String(online.card.expMonth).padStart(2, "0")}/${online.card.expYear}`
                        : online.hasCustomer
                          ? "No card on file."
                          : "A card is added when you subscribe."}
                    </span>
                    {online.hasCustomer && <ManageBillingButton>{online.card ? "Change" : "Add"}</ManageBillingButton>}
                  </div>
                ) : (
                  <div className={b.inline}>
                    <span className={b.body}>No payment method on file.</span>
                    <AddPaymentButton />
                  </div>
                )}
              </Panel>
              <Panel>
                <PanelHead title="Billing details" action={online ? online.hasCustomer ? <ManageBillingButton variant="link">Edit</ManageBillingButton> : undefined : <EditBillingButton />} />
                <dl className={b.kv}>
                  <div>
                    <dt>Billed to</dt>
                    <dd>{online?.details?.name || billedTo}</dd>
                  </div>
                  <div>
                    <dt>Email</dt>
                    <dd>{online?.details?.email || email || "—"}</dd>
                  </div>
                  <div>
                    <dt>ABN</dt>
                    {online?.details?.taxId ? <dd>{online.details.taxId}</dd> : <dd className={b.quiet}>Not provided</dd>}
                  </div>
                </dl>
              </Panel>
            </div>

            {online && online.invoices.length > 0 ? (
              <Panel flush>
                <PanelHead title="Invoices" />
                <Table label="Invoices" columns="minmax(0, 2fr) minmax(0, 1fr) 110px 90px">
                  <TableHead>
                    <Cell header>Date</Cell>
                    <Cell header>Amount</Cell>
                    <Cell header>Status</Cell>
                    <Cell header />
                  </TableHead>
                  {online.invoices.map((inv) => {
                    const status = INVOICE_STATUS[inv.status] ?? { label: inv.status, tone: "neutral" as const };
                    return (
                      <TableRow key={inv.id}>
                        <Cell main>{longDate(inv.date)}</Cell>
                        <Cell>{inv.amount}</Cell>
                        <Cell>
                          <Pill tone={status.tone}>{status.label}</Pill>
                        </Cell>
                        <Cell>
                          {inv.url && (
                            <ActionButton variant="link" href={inv.url}>
                              View
                            </ActionButton>
                          )}
                        </Cell>
                      </TableRow>
                    );
                  })}
                </Table>
              </Panel>
            ) : (
              <Panel>
                <PanelHead title="Invoices" />
                <p className={b.body}>{online ? "No invoices yet. They appear here after your first payment." : "No invoices yet. They will appear here if online billing is introduced."}</p>
              </Panel>
            )}
          </>
        )}
      </div>
    </AppMain>
  );
}
