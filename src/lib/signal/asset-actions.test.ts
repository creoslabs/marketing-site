import { describe, expect, it } from "vitest";
import { MAX_BULK, applyAssetAction, parseAction, roleAllows, type ActionContext, type AssetAction } from "./asset-actions";
import type { Role } from "./roles";

// An in-memory stand-in for the service-role Supabase client, holding two synthetic organisations. It supports only the calls
// applyAssetAction makes, and records every write so a test can prove nothing was written.
type Row = Record<string, unknown>;
function fakeDb(tables: Record<string, Row[]>) {
  const writes: { table: string; op: string; payload: unknown; ids?: string[] }[] = [];
  const from = (table: string) => {
    const filters: ((r: Row) => boolean)[] = [];
    let op: "select" | "update" | "delete" | "insert" | "upsert" = "select";
    let payload: unknown = null;
    const rows = () => (tables[table] ??= []);
    const run = () => {
      const matched = rows().filter((r) => filters.every((f) => f(r)));
      if (op === "update") {
        for (const r of matched) Object.assign(r, payload as Row);
        writes.push({ table, op, payload, ids: matched.map((r) => String(r.id)) });
        return { data: null, error: null };
      }
      if (op === "delete") {
        tables[table] = rows().filter((r) => !matched.includes(r));
        writes.push({ table, op, payload: null, ids: matched.map((r) => String(r.id)) });
        return { data: null, error: null };
      }
      if (op === "insert" || op === "upsert") {
        const list = Array.isArray(payload) ? (payload as Row[]) : [payload as Row];
        rows().push(...list);
        writes.push({ table, op, payload: list });
        return { data: null, error: null };
      }
      return { data: matched, error: null };
    };
    const b: Record<string, unknown> = {
      select: () => b,
      returns: () => b,
      update: (p: unknown) => ((op = "update"), (payload = p), b),
      delete: () => ((op = "delete"), b),
      insert: (p: unknown) => ((op = "insert"), (payload = p), b),
      upsert: (p: unknown) => ((op = "upsert"), (payload = p), b),
      eq: (c: string, v: unknown) => (filters.push((r) => r[c] === v), b),
      in: (c: string, v: unknown[]) => (filters.push((r) => v.includes(r[c])), b),
      maybeSingle: () => Promise.resolve({ data: run().data ? (run().data as Row[])[0] ?? null : null, error: null }),
      then: (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => Promise.resolve(run()).then(ok, bad),
    };
    return b;
  };
  return { db: { from } as unknown as ActionContext["admin"], writes, tables };
}

const A = "org-a", B = "org-b";
const seed = () => ({
  signal_assets: [
    { id: "a1", org_id: A, client_id: "ca1", review_status: "in_progress", campaign: null },
    { id: "a2", org_id: A, client_id: "ca2", review_status: "in_progress", campaign: null },
    { id: "b1", org_id: B, client_id: "cb1", review_status: "in_progress", campaign: "secret" },
  ] as Row[],
  signal_review_events: [] as Row[],
  signal_asset_tags: [] as Row[],
});
const ctx = (db: ActionContext["admin"], role: Role, over: Partial<ActionContext> = {}): ActionContext => ({ admin: db, orgId: A, userId: "u-a", role, clientId: undefined, ...over });

const everyAction: AssetAction[] = [
  { type: "status", status: "analysis_complete" },
  { type: "campaign", campaign: "x" },
  { type: "rename", name: "x" },
  { type: "tag_add", tag: "x" },
  { type: "tag_remove", tag: "x" },
  { type: "archive" },
  { type: "restore" },
  { type: "note", body: "x", internal: true },
];

describe("a viewer", () => {
  it("cannot do any action, and nothing is written", async () => {
    for (const action of everyAction) {
      const { db, writes } = fakeDb(seed());
      const res = await applyAssetAction(ctx(db, "viewer"), ["a1"], action);
      expect(res.updated, action.type).toBe(0);
      expect(writes, action.type).toEqual([]);
      expect(roleAllows(action, "viewer").ok).toBe(false);
    }
  });
});

describe("tenant scoping", () => {
  it("a member of one organisation cannot change another organisation's creative, and gets the same answer as for a missing id", async () => {
    for (const action of everyAction) {
      const { db, writes, tables } = fakeDb(seed());
      const foreign = await applyAssetAction(ctx(db, "owner"), ["b1"], action);
      const missing = await applyAssetAction(ctx(db, "owner"), ["does-not-exist"], action);
      expect(foreign.updated, action.type).toBe(0);
      expect(foreign.skipped[0].reason).toBe("Not found.");
      expect(foreign.skipped[0].reason).toBe(missing.skipped[0].reason);
      expect(writes, action.type).toEqual([]);
      expect(tables.signal_assets.find((r) => r.id === "b1")).toMatchObject({ campaign: "secret", review_status: "in_progress" });
    }
  });

  it("a mixed batch changes only the caller's own organisation's rows", async () => {
    const { db, tables } = fakeDb(seed());
    const res = await applyAssetAction(ctx(db, "member"), ["a1", "b1", "a2"], { type: "campaign", campaign: "Spring" });
    expect(res.updated).toBe(2);
    expect(res.skipped).toEqual([{ id: "b1", reason: "Not found." }]);
    expect(tables.signal_assets.map((r) => [r.id, r.campaign])).toEqual([["a1", "Spring"], ["a2", "Spring"], ["b1", "secret"]]);
  });

  it("an active client workspace narrows the batch further", async () => {
    const { db, tables } = fakeDb(seed());
    const res = await applyAssetAction(ctx(db, "member", { clientId: "ca1" }), ["a1", "a2"], { type: "campaign", campaign: "Only" });
    expect(res.updated).toBe(1);
    expect(res.skipped).toEqual([{ id: "a2", reason: "Not found." }]);
    expect(tables.signal_assets.find((r) => r.id === "a2")?.campaign).toBeNull();
  });

  it("tags are written for the caller's organisation, never one named by the request", async () => {
    const { db, tables } = fakeDb(seed());
    await applyAssetAction(ctx(db, "member"), ["a1", "b1"], { type: "tag_add", tag: "hero" });
    expect(tables.signal_asset_tags).toEqual([{ asset_id: "a1", org_id: A, tag: "hero" }]);
  });

  it("a status change records who made it and in which organisation, and never writes to another organisation's row", async () => {
    const { db, tables } = fakeDb(seed());
    const res = await applyAssetAction(ctx(db, "member"), ["a1", "b1"], { type: "status", status: "analysis_complete" });
    expect(res.updated).toBe(1);
    expect(tables.signal_review_events).toEqual([{ asset_id: "a1", org_id: A, actor_id: "u-a", kind: "status", from_value: "in_progress", to_value: "analysis_complete", note: null }]);
    expect(tables.signal_assets.find((r) => r.id === "b1")?.review_status).toBe("in_progress");
  });

  it("looks at no more than the bulk limit", async () => {
    const { db } = fakeDb(seed());
    const ids = Array.from({ length: MAX_BULK + 50 }, (_, i) => `x${i}`);
    const res = await applyAssetAction(ctx(db, "member"), ids, { type: "campaign", campaign: "x" });
    expect(res.skipped).toHaveLength(MAX_BULK);
  });
});

describe("what the browser can send", () => {
  it("refuses unknown actions and statuses the app does not use", () => {
    expect(parseAction(null).ok).toBe(false);
    expect(parseAction({ type: "delete_everything" }).ok).toBe(false);
    expect(parseAction({ type: "status", status: "approved_for_testing" }).ok).toBe(false);
    expect(parseAction({ type: "status", status: "analysis_complete" }).ok).toBe(true);
  });
  it("refuses an empty tag or note and an unknown classification", () => {
    expect(parseAction({ type: "tag_add", tag: "   " }).ok).toBe(false);
    expect(parseAction({ type: "note", body: "" }).ok).toBe(false);
    expect(parseAction({ type: "classification", dimension: "not-a-dimension", value: "x", reset: false }).ok).toBe(false);
  });
  it("ignores a reviewer assignment: that action no longer exists", () => {
    expect(parseAction({ type: "reviewer", reviewerId: "11111111-1111-1111-1111-111111111111" }).ok).toBe(false);
  });
});
