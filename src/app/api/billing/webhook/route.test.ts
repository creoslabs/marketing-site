// @vitest-environment node
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import Stripe from "stripe";

vi.mock("server-only", () => ({}));
const syncSubscription = vi.fn();
vi.mock("@/lib/billing/sync-server", () => ({ syncSubscription: (...args: unknown[]) => syncSubscription(...args) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));

const SECRET = "whsec_test_secret";
process.env.STRIPE_SECRET_KEY = "sk_test_dummy";
process.env.STRIPE_WEBHOOK_SECRET = SECRET;

const { POST } = await import("./route");
const signer = new Stripe("sk_test_dummy");

function event(type: string, object: Record<string, unknown>) {
  return JSON.stringify({ id: "evt_1", object: "event", type, data: { object }, api_version: "2026-11-18.endive", created: 0, livemode: false, pending_webhooks: 0, request: null });
}

async function send(payload: string, signature?: string) {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (signature !== undefined) headers["stripe-signature"] = signature;
  return POST(new Request("http://localhost/api/billing/webhook", { method: "POST", body: payload, headers }));
}

const signed = (payload: string, secret = SECRET) => signer.webhooks.generateTestHeaderString({ payload, secret });

describe("Stripe webhook", () => {
  beforeEach(() => {
    syncSubscription.mockReset();
    syncSubscription.mockResolvedValue({ orgId: "org", decision: { kind: "update" } });
  });
  afterAll(() => {
    delete process.env.STRIPE_SECRET_KEY;
    delete process.env.STRIPE_WEBHOOK_SECRET;
  });

  it("refuses a request with no signature", async () => {
    const res = await send(event("customer.subscription.updated", { object: "subscription", id: "sub_1" }));
    expect(res.status).toBe(400);
    expect(syncSubscription).not.toHaveBeenCalled();
  });

  it("refuses a request signed with another secret", async () => {
    const payload = event("customer.subscription.updated", { object: "subscription", id: "sub_1" });
    const res = await send(payload, signed(payload, "whsec_someone_else"));
    expect(res.status).toBe(400);
    expect(syncSubscription).not.toHaveBeenCalled();
  });

  it("refuses a payload changed after signing", async () => {
    const payload = event("customer.subscription.updated", { object: "subscription", id: "sub_1" });
    const res = await send(payload.replace("sub_1", "sub_9"), signed(payload));
    expect(res.status).toBe(400);
  });

  it("syncs the subscription a subscription event names", async () => {
    const payload = event("customer.subscription.deleted", { object: "subscription", id: "sub_1" });
    const res = await send(payload, signed(payload));
    expect(res.status).toBe(200);
    expect(syncSubscription).toHaveBeenCalledWith(expect.anything(), expect.anything(), "sub_1");
  });

  it("syncs the subscription a finished checkout created", async () => {
    const payload = event("checkout.session.completed", { object: "checkout.session", id: "cs_1", subscription: "sub_7" });
    const res = await send(payload, signed(payload));
    expect(res.status).toBe(200);
    expect(syncSubscription).toHaveBeenCalledWith(expect.anything(), expect.anything(), "sub_7");
  });

  it("acknowledges events it doesn't handle without doing anything", async () => {
    const payload = event("invoice.paid", { object: "invoice", id: "in_1" });
    const res = await send(payload, signed(payload));
    expect(res.status).toBe(200);
    expect(syncSubscription).not.toHaveBeenCalled();
  });

  it("answers 500 when saving fails, so Stripe retries", async () => {
    syncSubscription.mockRejectedValueOnce(new Error("database down"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const payload = event("customer.subscription.updated", { object: "subscription", id: "sub_1" });
    const res = await send(payload, signed(payload));
    expect(res.status).toBe(500);
  });
});
