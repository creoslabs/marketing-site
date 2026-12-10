import { describe, expect, it } from "vitest";
import { pickCompare, type PickAsset } from "./compare-select";

const a = (id: string, clientId: string | null, format: PickAsset["format"] = "video", archivedAt: string | null = null): PickAsset => ({ id, clientId, format, archivedAt });
// Newest first, as the library returns them. Client A is busier and newer than client B.
const LIBRARY = [a("a1", "A"), a("a2", "A"), a("a3", "A"), a("b1", "B"), a("b2", "B"), a("b-static", "B", "static")];

describe("pickCompare", () => {
  it("starts from the active client's creative, not another client's newer work", () => {
    const r = pickCompare(LIBRARY, [], "B");
    expect(r.ids.sort()).toEqual(["b1", "b2"]);
    expect(r.options.map((x) => x.id)).toEqual(["b1", "b2"]);
  });

  it("offers nothing from another client in the pickers", () => {
    const r = pickCompare(LIBRARY, [], "A");
    expect(r.options.every((x) => x.clientId === "A")).toBe(true);
  });

  it("shows the empty state for a client with only one creative of a format, even if another client has pairs", () => {
    const r = pickCompare([...LIBRARY.filter((x) => x.clientId === "A"), a("b1", "B")], [], "B");
    expect(r.ids).toEqual(["b1"]);
  });

  it("keeps an explicit cross-client choice and offers those two so they can be shown", () => {
    const r = pickCompare(LIBRARY, ["a1", "b1"], "B");
    expect(r.ids).toEqual(["a1", "b1"]);
    expect(r.options.map((x) => x.id)).toEqual(expect.arrayContaining(["a1", "b1", "b2"]));
    expect(r.options.map((x) => x.id)).not.toContain("a2");
  });

  it("fills a half-chosen pair from the chosen creative's own client", () => {
    const r = pickCompare(LIBRARY, ["a1"], "B");
    expect(r.ids.sort()).toEqual(["a1", "a2"]);
  });

  it("ignores archived creative and mixes no formats", () => {
    const r = pickCompare([a("b1", "B"), a("b2", "B", "video", "2026-01-01"), a("b3", "B", "static")], [], "B");
    expect(r.ids).toEqual(["b1"]);
    expect(r.options.every((x) => x.format === "video")).toBe(true);
  });

  it("with no workspace scope, everything is in scope", () => {
    expect(pickCompare(LIBRARY, [], undefined).options.length).toBe(5);
  });
});
