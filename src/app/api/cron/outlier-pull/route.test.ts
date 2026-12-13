import { beforeEach, describe, expect, it, vi } from "vitest";

// The daily run does nothing at all while the operator's switch is on: no handle is looked up, nothing is scraped.
const pullHandle = vi.fn();
const getOutlierPause = vi.fn();
const from = vi.fn();
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ from }) }));
vi.mock("@/lib/outlier/pull-handle", () => ({ pullHandle: (...a: unknown[]) => pullHandle(...a) }));
vi.mock("@/lib/outlier/pause", async (orig) => ({ ...(await orig<typeof import("@/lib/outlier/pause")>()), getOutlierPause: (...a: unknown[]) => getOutlierPause(...a) }));
vi.mock("@/lib/integrations/deliver", () => ({ kickDelivery: () => {} }));
vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), after: () => {} }));

describe("GET /api/cron/outlier-pull while pulls are paused", () => {
  beforeEach(() => {
    vi.stubEnv("CRON_SECRET", "s");
    pullHandle.mockReset();
    from.mockReset();
    getOutlierPause.mockReset();
  });

  it("returns early, pulls nothing and reads no handles", async () => {
    getOutlierPause.mockResolvedValue({ paused: true, note: null, since: null, source: "setting" });
    const { GET } = await import("./route");
    const res = await GET(new Request("http://x/api/cron/outlier-pull", { headers: { authorization: "Bearer s" } }));
    expect(await res.json()).toMatchObject({ paused: true, pulled: 0 });
    expect(pullHandle).not.toHaveBeenCalled();
    expect(from).not.toHaveBeenCalled();
  });
});
