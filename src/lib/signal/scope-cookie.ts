// The active-workspace cookie's name and value check, kept free of server-only imports so the proxy and client code can share them.
// The cookie is only ever a hint: getClientScope checks it against the organisation's own workspaces on every read.
export const SCOPE_COOKIE = "signal_client";
export const SCOPE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isWorkspaceId = (value: unknown): value is string => typeof value === "string" && UUID.test(value);
export function isScopeValue(value: unknown): value is string {
  return value === "all" || value === "none" || isWorkspaceId(value);
}

// The workspace saved in a browser cookie string (document.cookie), or null when none is: nothing saved, or a value that names none.
export function savedWorkspaceOf(cookie: string): string | null {
  const m = new RegExp(`(?:^|;\\s*)${SCOPE_COOKIE}=([^;]*)`).exec(cookie);
  if (!m) return null;
  let value: string;
  try {
    value = decodeURIComponent(m[1]);
  } catch {
    return null;
  }
  return isWorkspaceId(value) ? value : null;
}

// Which workspace a new analysis is filed under. The page names one (`shown`), but a page can be older than the selection: the
// browser's back button and a second tab show a page rendered before the switch, and a refresh only renews the page it is on. So the
// selection saved now wins, unless the address chose the workspace (?client=, which the page and the switcher both follow) or the page
// was already re-rendered for the saved one and still names another (the server did not accept it, say because it was deleted).
export function uploadWorkspace(o: { shown: string | null; saved: string | null; inAddress: boolean; savedRejected: boolean }): string | null {
  if (o.inAddress || !o.saved || o.saved === o.shown || o.savedRejected) return o.shown;
  return o.saved;
}
