// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

// The early-access request endpoint: what it accepts, what it stores, and that a repeat or a missing database never shows the visitor an error.
const insert = vi.fn();
let adminThrows = false;
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => {
    if (adminThrows) throw new Error("not configured");
    return { from: (table: string) => ({ insert: (row: unknown) => insert(table, row) }) };
  },
}));

import { POST } from "./route";

const post = (body: unknown) => POST(new Request("http://localhost/api/waitlist", { method: "POST", headers: { "Content-Type": "application/json" }, body: typeof body === "string" ? body : JSON.stringify(body) }));

beforeEach(() => {
  insert.mockReset();
  insert.mockResolvedValue({ error: null });
  adminThrows = false;
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("POST /api/waitlist", () => {
  it("stores a valid email, trimmed and lower-cased", async () => {
    const res = await post({ email: "  Jo.Smith@Example.COM " });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(insert).toHaveBeenCalledWith("waitlist", { email: "jo.smith@example.com" });
  });

  it.each([[""], ["not-an-email"], ["a@b"], ["two words@example.com"], [`${"a".repeat(250)}@example.com`]])("refuses %j", async (email) => {
    const res = await post({ email });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/valid email/i);
    expect(insert).not.toHaveBeenCalled();
  });

  it("refuses a body that is not JSON, or has no email, or a non-string email", async () => {
    for (const body of ["{not json", {}, { email: 42 }, { email: null }]) {
      const res = await post(body);
      expect(res.status).toBe(400);
    }
    expect(insert).not.toHaveBeenCalled();
  });

  it("accepts an email that is already on the list, quietly", async () => {
    insert.mockResolvedValue({ error: { code: "23505" } });
    const res = await post({ email: "again@example.com" });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });

  it("says it could not save, and where to write, on any other database error", async () => {
    insert.mockResolvedValue({ error: { code: "XX000" } });
    const res = await post({ email: "new@example.com" });
    expect(res.status).toBe(500);
    expect((await res.json()).error).toContain("hello@creos-labs.com");
  });

  it("does not fail where there is no database (local development)", async () => {
    adminThrows = true;
    const res = await post({ email: "dev@example.com" });
    expect(res.status).toBe(200);
    expect(insert).not.toHaveBeenCalled();
  });
});
