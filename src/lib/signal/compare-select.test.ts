import { describe, expect, it } from "vitest";
import { pickCompare, type PickAsset } from "./compare-select";

const a = (id: string, clientId: string | null, format: PickAsset["format"] = "video", archivedAt: string | null = null): PickAsset => ({ id, clientId, format, archivedAt });
// Newest first, as the library returns them. Client A is busier and newer than client B.
const LIBRARY = [a("a1", "A"), a("a2", "A"), a("a3", "A"), a("b1", "B"), a("b2", "B"), a("b-static", "B", "static")];
const clientsOf = (ids: string[]) => new Set(LIBRARY.filter((x) => ids.includes(x.id)).map((x) => x.clientId));

describe("pickCompare: client workspaces are silos", () => {
  it("starts from the active client's creative, not another client's newer work", () => {
    const r = pickCompare(LIBRARY, [], "B");
    expect(r.ids.sort()).toEqual(["b1", "b2"]);
    expect(r.options.map((x) => x.id)).toEqual(["b1", "b2"]);
  });

  it("offers nothing from another client in the pickers", () => {
    for (const client of ["A", "B"]) {
      const r = pickCompare(LIBRARY, [], client);
      expect(r.options.every((x) => x.clientId === client)).toBe(true);
    }
  });

  it("shows the empty state for a client with only one creative of a format, even if another client has pairs", () => {
    const r = pickCompare([...LIBRARY.filter((x) => x.clientId === "A"), a("b1", "B")], [], "B");
    expect(r.ids).toEqual(["b1"]);
  });

  it("ignores another client's creative put in the address, so two clients are never shown together", () => {
    const r = pickCompare(LIBRARY, ["a1", "b1"], "B");
    expect(clientsOf(r.ids)).toEqual(new Set(["B"]));
    expect(r.ids).not.toContain("a1");
    expect(r.options.map((x) => x.id)).not.toContain("a1");
  });

  it("falls back to the client's own pair when every requested creative is another client's", () => {
    const r = pickCompare(LIBRARY, ["a1", "a2"], "B");
    expect(r.ids.sort()).toEqual(["b1", "b2"]);
  });

  it("keeps a valid choice inside the client and fills the rest from the same client", () => {
    const r = pickCompare(LIBRARY, ["a1"], "A");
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
