// The active-workspace cookie's name and value check, kept free of server-only imports so the proxy and client code can share them.
// The cookie is only ever a hint: getClientScope checks it against the organisation's own workspaces on every read.
export const SCOPE_COOKIE = "signal_client";
export const SCOPE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isWorkspaceId = (value: unknown): value is string => typeof value === "string" && UUID.test(value);
export function isScopeValue(value: unknown): value is string {
  return value === "all" || value === "none" || isWorkspaceId(value);
}
