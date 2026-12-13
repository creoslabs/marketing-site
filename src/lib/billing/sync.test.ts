import { describe, expect, it } from "vitest";
import { decideSync, type OrgBillingState, type SubscriptionSnapshot } from "./sync";
import { PRICE_LOOKUP_KEY, planForLookupKey, planForPrice } from "./plans";

const now = new Date("2026-12-14T00:00:00Z");
const periodEnd = Date.UTC(2027, 0, 14) / 1000;

const sub = (over: Partial<SubscriptionSnapshot> = {}): SubscriptionSnapshot => ({
  id: "sub_1",
  customerId: "cus_1",
  status: "active",
  priceId: "price_agency",
  lookupKey: PRICE_LOOKUP_KEY.agency,
  productPlan: null,
  periodEnd,
  cancelAt: null,
  cancelAtPeriodEnd: false,
  ...over,
});

const trialOrg: OrgBillingState = { plan: "trial", stripeSubscriptionId: null, subscriptionStatus: null };
const agencyOrg: OrgBillingState = { plan: "agency", stripeSubscriptionId: "sub_1", subscriptionStatus: "active" };

function updated(org: OrgBillingState, s: SubscriptionSnapshot) {
  const d = decideSync(org, s, now);
  if (d.kind !== "update") throw new Error(`expected an update, got: ${d.reason}`);
  return d;
}

describe("plan lookup keys", () => {
  it("maps each key to its plan and nothing else", () => {
    expect(planForLookupKey(PRICE_LOOKUP_KEY.brand)).toBe("brand");
    expect(planForLookupKey(PRICE_LOOKUP_KEY.agency_pro)).toBe("agency_pro");
    expect(planForLookupKey("signal_trial")).toBeNull();
    expect(planForLookupKey(null)).toBeNull();
  });
});

describe("planForPrice", () => {
  it("falls back to the product's signal_plan metadata when the price has no lookup key", () => {
    expect(planForPrice(null, "agency_pro")).toBe("agency_pro");
    expect(planForPrice(null, "enterprise")).toBeNull();
    expect(planForPrice(null, "Agency")).toBeNull();
    expect(planForPrice(null, null)).toBeNull();
  });

  it("prefers the lookup key when both are set", () => {
    expect(planForPrice(PRICE_LOOKUP_KEY.brand, "agency")).toBe("brand");
  });
});

describe("decideSync", () => {
  it("sets the plan from product metadata alone (a product made in the dashboard)", () => {
    expect(updated(trialOrg, sub({ lookupKey: null, productPlan: "brand" })).updates.plan).toBe("brand");
  });


  it("a new active subscription sets the plan and counts as started", () => {
    const d = updated(trialOrg, sub());
    expect(d.updates.plan).toBe("agency");
    expect(d.updates.stripe_subscription_id).toBe("sub_1");
    expect(d.updates.subscription_status).toBe("active");
    expect(d.updates.current_period_end).toBe("2027-01-14T00:00:00.000Z");
    expect(d.updates.subscription_cancel_at).toBeNull();
    expect(d.started).toBe(true);
  });

  it("a repeat of the same active state is not a second start", () => {
    expect(updated(agencyOrg, sub()).started).toBe(false);
  });

  it("a plan change in the portal moves the plan", () => {
    expect(updated(agencyOrg, sub({ lookupKey: PRICE_LOOKUP_KEY.agency_pro })).updates.plan).toBe("agency_pro");
  });

  it("past_due keeps the plan while Stripe retries", () => {
    const d = updated(agencyOrg, sub({ status: "past_due" }));
    expect(d.updates.plan).toBe("agency");
    expect(d.started).toBe(false);
  });

  it.each(["canceled", "unpaid", "incomplete_expired", "paused"])("%s drops the account to trial", (status) => {
    const d = updated(agencyOrg, sub({ status }));
    expect(d.updates.plan).toBe("trial");
    expect(d.updates.subscription_cancel_at).toBeNull();
  });

  it("an ended subscription is reported once, from a live one", () => {
    expect(updated(agencyOrg, sub({ status: "canceled" })).ended).toBe(true);
    expect(updated({ ...agencyOrg, plan: "trial", subscriptionStatus: "canceled" }, sub({ status: "canceled" })).ended).toBe(false);
  });

  it("incomplete records the subscription but leaves the plan", () => {
    const d = updated(trialOrg, sub({ status: "incomplete" }));
    expect(d.updates.plan).toBeUndefined();
    expect(d.updates.subscription_status).toBe("incomplete");
    expect(d.started).toBe(false);
  });

  it("a cancellation at the period's end is recorded either way Stripe reports it", () => {
    expect(updated(agencyOrg, sub({ cancelAtPeriodEnd: true })).updates.subscription_cancel_at).toBe("2027-01-14T00:00:00.000Z");
    const at = Date.UTC(2027, 0, 1) / 1000;
    expect(updated(agencyOrg, sub({ cancelAt: at })).updates.subscription_cancel_at).toBe("2027-01-01T00:00:00.000Z");
    expect(updated(agencyOrg, sub({ cancelAtPeriodEnd: true })).updates.plan).toBe("agency");
  });

  it("never changes an Enterprise plan", () => {
    const enterprise: OrgBillingState = { plan: "enterprise", stripeSubscriptionId: "sub_1", subscriptionStatus: "active" };
    expect(updated(enterprise, sub({ status: "canceled" })).updates.plan).toBeUndefined();
    expect(updated(enterprise, sub()).updates.plan).toBeUndefined();
  });

  it("an unknown price records the state, flags it, and leaves the plan", () => {
    const d = updated(agencyOrg, sub({ lookupKey: "someone_elses_price" }));
    expect(d.unknownPrice).toBe(true);
    expect(d.updates.plan).toBeUndefined();
  });

  it("ignores a late event about an old subscription that has ended", () => {
    const resubscribed: OrgBillingState = { plan: "brand", stripeSubscriptionId: "sub_2", subscriptionStatus: "active" };
    expect(decideSync(resubscribed, sub({ id: "sub_1", status: "canceled" }), now).kind).toBe("ignore");
  });

  it("adopts a new live subscription after an old one ended", () => {
    const lapsed: OrgBillingState = { plan: "trial", stripeSubscriptionId: "sub_1", subscriptionStatus: "canceled" };
    const d = updated(lapsed, sub({ id: "sub_2", lookupKey: PRICE_LOOKUP_KEY.brand }));
    expect(d.updates.stripe_subscription_id).toBe("sub_2");
    expect(d.updates.plan).toBe("brand");
    expect(d.started).toBe(true);
  });
});
