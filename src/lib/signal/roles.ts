// Who can do what inside a workspace. Pure and client-safe, so the API routes
// that enforce these rules and the UI that hides buttons use one definition.

// What an organisation is called until someone renames it. Reports ignore it rather than printing it at the top of a client's
// PDF. Organisations created before the wording changed are still called "My workspace", so both count as unnamed.
export const DEFAULT_WORKSPACE_NAME = "My organisation";
export const LEGACY_DEFAULT_WORKSPACE_NAME = "My workspace";
export const isDefaultOrgName = (name: string | null | undefined) => name === DEFAULT_WORKSPACE_NAME || name === LEGACY_DEFAULT_WORKSPACE_NAME;

export type Role = "owner" | "admin" | "member" | "viewer";

export const ROLES: Role[] = ["owner", "admin", "member", "viewer"];

const RANK: Record<Role, number> = { viewer: 0, member: 1, admin: 2, owner: 3 };

export const ROLE_LABEL: Record<Role, string> = { owner: "Owner", admin: "Admin", member: "Member", viewer: "Viewer" };

export const ROLE_BLURB: Record<Role, string> = {
  owner: "Everything, including billing-level changes and removing admins.",
  admin: "Manage the team and clients, and delete anyone's work.",
  member: "Upload and analyse, create clients, share reports.",
  viewer: "Look at results only. Can't upload or share.",
};

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as string[]).includes(value);
}

export function atLeast(role: Role, minimum: Role): boolean {
  return RANK[role] >= RANK[minimum];
}

export const can = {
  // Upload, analyse, re-analyse, group into clients and campaigns.
  upload: (role: Role) => atLeast(role, "member"),
  // Create a share link or export a report.
  share: (role: Role) => atLeast(role, "member"),
  // Add or rename clients.
  manageClients: (role: Role) => atLeast(role, "member"),
  // Delete a client, or delete someone else's asset.
  deleteAnything: (role: Role) => atLeast(role, "admin"),
  // Invite people, change roles, remove people, rename the workspace.
  manageTeam: (role: Role) => atLeast(role, "admin"),
};

// Can `actor` set `target`'s role to `next`? Admins can manage members and
// viewers; only an owner can create or change admins and owners. Nobody can
// change their own role (so the last owner can't lock everyone out by
// demoting themselves — leaving is a separate, guarded action).
export function canChangeRole(actor: Role, targetCurrent: Role, next: Role, isSelf: boolean): boolean {
  if (isSelf) return false;
  if (!can.manageTeam(actor)) return false;
  if (actor === "owner") return true;
  // An admin: only between member and viewer, and never touching admins/owners.
  return (targetCurrent === "member" || targetCurrent === "viewer") && (next === "member" || next === "viewer");
}

export function canRemoveMember(actor: Role, targetRole: Role, isSelf: boolean): boolean {
  if (isSelf) return true; // anyone can leave (the server stops the last owner)
  if (!can.manageTeam(actor)) return false;
  if (actor === "owner") return true;
  return targetRole === "member" || targetRole === "viewer";
}

// Roles an inviter may hand out.
export function invitableRoles(actor: Role): Role[] {
  if (actor === "owner") return ["admin", "member", "viewer"];
  if (actor === "admin") return ["member", "viewer"];
  return [];
}
