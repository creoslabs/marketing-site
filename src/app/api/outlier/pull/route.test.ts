import { beforeEach, describe, expect, it, vi } from "vitest";

// With the operator's switch on, a pull must stop before it reaches the scrape: nothing paid runs, and the person is told why.
const pullHandle = vi.fn();
const getOutlierPause = vi.fn();
vi.mock("@/lib/supabase/data", () => ({ getVerifiedUser: async () => ({ id: "u1" }) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ from: () => ({ select: () => ({ eq: () => ({ single: async () => ({ data: { id: "h1", user_id: "u1", creator_id: "c1", platform: "TT", handle: "x", last_pulled_at: null } }) }) }) }) }) }));
vi.mock("@/lib/outlier/pull-handle", () => ({ pullHandle: (...a: unknown[]) => pullHandle(...a) }));
vi.mock("@/lib/outlier/pause", async (orig) => ({ ...(await orig<typeof import("@/lib/outlier/pause")>()), getOutlierPause: (...a: unknown[]) => getOutlierPause(...a) }));
vi.mock("@/lib/integrations/deliver", () => ({ kickDelivery: () => {} }));
vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), after: () => {} }));

const post = () => new Request("http://x/api/outlier/pull", { method: "POST", body: JSON.stringify({ handleId: "h1" }) });

describe("POST /api/outlier/pull while pulls are paused", () => {
  beforeEach(() => {
    pullHandle.mockReset();
    getOutlierPause.mockReset();
  });

  it("refuses with a clear message and never starts a pull", async () => {
    getOutlierPause.mockResolvedValue({ paused: true, note: "Back Monday.", since: null, source: "setting" });
    const { POST } = await import("./route");
    const res = await POST(post());
    const body = await res.json();
    expect(res.status).toBe(503);
    expect(body.paused).toBe(true);
    expect(body.error).toMatch(/paused/i);
    expect(body.error).toMatch(/Back Monday\./);
    expect(pullHandle).not.toHaveBeenCalled();
  });

  it("pulls as normal when the switch is off", async () => {
    getOutlierPause.mockResolvedValue({ paused: false, note: null, since: null, source: null });
    pullHandle.mockResolvedValue({ ok: true, newCount: 2, totalPulled: 25, autoAnalyzed: null });
    const { POST } = await import("./route");
    const res = await POST(post());
    expect(res.status).toBe(200);
    expect(pullHandle).toHaveBeenCalledTimes(1);
  });
});
