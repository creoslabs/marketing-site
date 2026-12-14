import { beforeEach, describe, expect, it, vi } from "vitest";

const track = vi.fn();
let enabled = true;
vi.mock("@/lib/analytics", () => ({ track: (...a: unknown[]) => track(...a), analyticsEnabled: () => enabled }));

import { analysisErrorClass, trackOutlier } from "./analytics";

function adminWith({ email, orgId, fail = false }: { email?: string; orgId?: string; fail?: boolean }) {
  const getUserById = vi.fn(async () => {
    if (fail) throw new Error("down");
    return { data: { user: email ? { email } : null } };
  });
  const limit = vi.fn(async () => {
    if (fail) throw new Error("down");
    return { data: orgId ? [{ org_id: orgId }] : [] };
  });
  const chain = { select: () => chain, eq: () => chain, order: () => chain, limit };
  return { admin: { auth: { admin: { getUserById } }, from: vi.fn(() => chain) }, getUserById };
}

describe("Outlier server analytics", () => {
  beforeEach(() => {
    track.mockReset();
    enabled = true;
  });

  it("sends the event as the handle's owner, with their oldest organisation and email for the operator check", async () => {
    const { admin } = adminWith({ email: "a@example.com", orgId: "org-1" });
    await trackOutlier(admin as never, "user-1", "outlier_pull_completed", { surface: "scheduled", new_posts: 3 }, ["job-1"]);
    expect(track).toHaveBeenCalledWith({ event: "outlier_pull_completed", userId: "user-1", orgId: "org-1", email: "a@example.com", properties: { surface: "scheduled", new_posts: 3 }, dedupe: ["job-1"] });
  });

  it("looks a person up once for several events", async () => {
    const { admin, getUserById } = adminWith({ email: "b@example.com", orgId: "org-2" });
    await trackOutlier(admin as never, "user-2", "outlier_pull_completed", {});
    await trackOutlier(admin as never, "user-2", "outlier_post_analyzed", {});
    expect(getUserById).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledTimes(2);
  });

  it("still sends, without an organisation, when the lookups fail", async () => {
    const { admin } = adminWith({ fail: true });
    await expect(trackOutlier(admin as never, "user-3", "outlier_pull_failed", {})).resolves.toBeUndefined();
    expect(track).toHaveBeenCalledWith(expect.objectContaining({ userId: "user-3", orgId: null, email: null }));
  });

  it("does no lookup when analytics is off or there is no person", async () => {
    const { admin, getUserById } = adminWith({ email: "c@example.com" });
    enabled = false;
    await trackOutlier(admin as never, "user-4", "outlier_pull_completed", {});
    enabled = true;
    await trackOutlier(admin as never, undefined, "outlier_post_analyzed", {});
    expect(getUserById).not.toHaveBeenCalled();
    expect(track).not.toHaveBeenCalled();
  });

  it("reduces an analysis failure to a coarse cause, never the message", () => {
    expect(analysisErrorClass("Couldn't get a downloadable video for this post.")).toBe("no_video");
    expect(analysisErrorClass("Groq transcription failed (401)")).toBe("transcription");
    expect(analysisErrorClass("Apify: monthly usage hard limit exceeded")).toBe("fetch");
    expect(analysisErrorClass("Anthropic API overloaded")).toBe("model");
    expect(analysisErrorClass("Something about @somecreator")).toBe("other");
  });
});
