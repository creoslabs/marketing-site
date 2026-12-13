import { afterEach, describe, expect, it } from "vitest";

import { billingOpenTo } from "./access";

describe("billingOpenTo", () => {
  afterEach(() => {
    delete process.env.STRIPE_BILLING_TESTERS;
  });

  it("is open to everyone when no testers are named", () => {
    expect(billingOpenTo("owner@agency.com")).toBe(true);
    expect(billingOpenTo(null)).toBe(true);
  });

  it("is limited to the named testers, ignoring case and spaces", () => {
    process.env.STRIPE_BILLING_TESTERS = " Tester@Example.com , second@example.com";
    expect(billingOpenTo("tester@example.com")).toBe(true);
    expect(billingOpenTo("SECOND@example.com ")).toBe(true);
    expect(billingOpenTo("owner@agency.com")).toBe(false);
    expect(billingOpenTo(null)).toBe(false);
  });
});
