import { afterEach, describe, expect, it } from "vitest";

import { billingOpenTo } from "./access";

describe("billingOpenTo", () => {
  afterEach(() => {
    delete process.env.STRIPE_BILLING_TESTERS;
  });

  it("is closed by default, so nobody is asked to pay until switched on", () => {
    expect(billingOpenTo({ email: "owner@agency.com", accountOn: false })).toBe(false);
    expect(billingOpenTo({ email: null, accountOn: false })).toBe(false);
  });

  it("is open to an account the admin switched on", () => {
    expect(billingOpenTo({ email: "owner@agency.com", accountOn: true })).toBe(true);
    expect(billingOpenTo({ email: null, accountOn: true })).toBe(true);
  });

  it("is open to the named testers, ignoring case and spaces", () => {
    process.env.STRIPE_BILLING_TESTERS = " Tester@Example.com , second@example.com";
    expect(billingOpenTo({ email: "tester@example.com", accountOn: false })).toBe(true);
    expect(billingOpenTo({ email: "SECOND@example.com ", accountOn: false })).toBe(true);
    expect(billingOpenTo({ email: "owner@agency.com", accountOn: false })).toBe(false);
    expect(billingOpenTo({ email: null, accountOn: false })).toBe(false);
  });

  it("is open to every account with *", () => {
    process.env.STRIPE_BILLING_TESTERS = "*";
    expect(billingOpenTo({ email: "owner@agency.com", accountOn: false })).toBe(true);
  });
});
