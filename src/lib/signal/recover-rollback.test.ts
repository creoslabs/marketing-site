import { describe, expect, it } from "vitest";
import { restoreAfterFailedRecovery } from "./recover-run";
import { answerShape } from "./v3/evidence-prompt";

// Production, 17 Dec: a retry whose run failed left the analysis "failed", out of the library and its report off the page. A failed
// recovery now puts the analysis back exactly as it was.

function fakeDb() {
  const tables: Record<string, Record<string, unknown>[]> = { signal_criteria: [{ id: "c1", asset_id: "a" }], signal_findings: [], signal_assets: [{ id: "a", status: "failed", error: "x", error_class: "model", retry_after: "2026-12-18" }] };
  const from = (t: string) => ({
    delete: () => ({ eq: async (_k: string, v: string) => void (tables[t] = (tables[t] ?? []).filter((r) => r.asset_id !== v)) }),
    insert: async (rows: Record<string, unknown>[]) => void (tables[t] = [...(tables[t] ?? []), ...rows]),
    update: (patch: Record<string, unknown>) => ({ eq: async (_k: string, v: string) => void (tables[t] = (tables[t] ?? []).map((r) => (r.id === v ? { ...r, ...patch } : r))) }),
  });
  return { tables, db: { from } as never };
}

describe("a failed recovery leaves no trace", () => {
  it("puts the rows back and makes it a finished analysis again", async () => {
    const { tables, db } = fakeDb();
    tables.signal_criteria.push({ id: "partial", asset_id: "a" });
    await restoreAfterFailedRecovery(db, "a", [{ t: "signal_criteria", rows: [{ id: "c1", asset_id: "a" }, { id: "c2", asset_id: "a" }] }, { t: "signal_findings", rows: [] }]);
    expect(tables.signal_criteria.map((r) => r.id)).toEqual(["c1", "c2"]);
    expect(tables.signal_assets[0]).toMatchObject({ status: "done", error: null, error_class: null, retry_after: null });
  });
});

describe("an unusable answer's shape is recorded without its content", () => {
  const msg = (input: unknown) => ({ stop_reason: "tool_use", content: [{ type: "tool_use", id: "t", name: "submit_evidence", input }] }) as never;
  it("names the type of the frames list and where text stopped parsing", () => {
    expect(answerShape(msg({ frames: [{ t: 0 }] }))).toBe("frames:array(1)");
    expect(answerShape(msg({ frames: '[{"t":0, "description": "a "quoted" word"}]' }))).toMatch(/^frames:string\(\d+,error_at_\d+\)$/);
    expect(answerShape(msg({}))).toBe("frames:missing");
    expect(answerShape({ stop_reason: "end_turn", content: [{ type: "text", text: "sorry" }] } as never)).toBe("no_tool_call:text");
  });
});
