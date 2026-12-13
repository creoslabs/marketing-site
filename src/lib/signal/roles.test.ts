import { describe, expect, it } from "vitest";
import { ROLES, atLeast, can, canChangeRole, canRemoveMember, invitableRoles, isRole, type Role } from "./roles";

// The permission matrix for an organisation, written out from the rules the product states (ROLE_BLURB), not derived from the
// code under test, so a change to the rules has to change these expectations too.
describe("what each role can do", () => {
  const allowed: Record<keyof typeof can, Role[]> = {
    upload: ["member", "admin", "owner"],
    share: ["member", "admin", "owner"],
    manageClients: ["member", "admin", "owner"],
    deleteAnything: ["admin", "owner"],
    manageTeam: ["admin", "owner"],
  };
  for (const [action, roles] of Object.entries(allowed) as [keyof typeof can, Role[]][]) {
    it(`${action}: ${roles.join(", ")} only`, () => {
      for (const role of ROLES) expect(can[action](role), `${role} ${action}`).toBe(roles.includes(role));
    });
  }

  it("ranks roles owner > admin > member > viewer", () => {
    expect(atLeast("owner", "admin")).toBe(true);
    expect(atLeast("viewer", "member")).toBe(false);
    expect(atLeast("member", "member")).toBe(true);
  });

  it("only accepts the four roles", () => {
    for (const r of ROLES) expect(isRole(r)).toBe(true);
    for (const bad of ["superadmin", "", "OWNER", null, undefined, 3]) expect(isRole(bad)).toBe(false);
  });
});

describe("changing someone's role", () => {
  for (const actor of ROLES) {
    for (const target of ROLES) {
      for (const next of ROLES) {
        const expected = actor === "owner" ? true : actor === "admin" ? (target === "member" || target === "viewer") && (next === "member" || next === "viewer") : false;
        it(`${actor} changing a ${target} to ${next}: ${expected ? "allowed" : "refused"}`, () => {
          expect(canChangeRole(actor, target, next, false)).toBe(expected);
        });
      }
    }
  }
  it("nobody changes their own role, owners included", () => {
    for (const actor of ROLES) for (const next of ROLES) expect(canChangeRole(actor, actor, next, true)).toBe(false);
  });
});

describe("removing someone", () => {
  it("anyone may leave", () => {
    for (const role of ROLES) expect(canRemoveMember(role, role, true)).toBe(true);
  });
  for (const actor of ROLES) {
    for (const target of ROLES) {
      const expected = actor === "owner" ? true : actor === "admin" ? target === "member" || target === "viewer" : false;
      it(`${actor} removing a ${target}: ${expected ? "allowed" : "refused"}`, () => {
        expect(canRemoveMember(actor, target, false)).toBe(expected);
      });
    }
  }
});

describe("inviting", () => {
  it("an owner can invite anyone but another owner", () => expect(invitableRoles("owner")).toEqual(["admin", "member", "viewer"]));
  it("an admin can only invite members and viewers", () => expect(invitableRoles("admin")).toEqual(["member", "viewer"]));
  it("members and viewers cannot invite", () => {
    expect(invitableRoles("member")).toEqual([]);
    expect(invitableRoles("viewer")).toEqual([]);
  });
  it("owner is never offered", () => {
    for (const r of ROLES) expect(invitableRoles(r)).not.toContain("owner");
  });
});
