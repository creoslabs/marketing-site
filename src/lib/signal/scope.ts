import { cookies } from "next/headers";
import { parseClientFilter, type ClientFilter } from "@/app/signal/data";
import { getClients } from "@/app/signal/live-data";

// Which client the person is working in, kept across pages and refreshes.
// The choice lives in a cookie and is only ever a hint: it is checked against
// the active workspace's own clients on every read, so a stale or tampered value
// falls back to the first workspace and can never point into another workspace.
export const SCOPE_COOKIE = "signal_client";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isScopeValue(value: unknown): value is string {
  return value === "all" || value === "none" || (typeof value === "string" && UUID.test(value));
}

// A ?client= in the address wins (a shared link shows what the sender saw);
// otherwise the saved choice; otherwise the first workspace.
export async function getClientScope(param?: string | string[] | undefined): Promise<ClientFilter> {
  const fromUrl = Array.isArray(param) ? param[0] : param;
  let chosen = fromUrl;
  if (!chosen) {
    try {
      chosen = (await cookies()).get(SCOPE_COOKIE)?.value;
    } catch {
      chosen = undefined;
    }
  }
  const filter = parseClientFilter(isScopeValue(chosen) ? chosen : undefined);
  const clients = await getClients();
  // Workspaces stay separate: there is no combined view. With nothing valid
  // chosen, open the first workspace (or fall back to everything only when the
  // account has no workspaces yet).
  const first = clients[0];
  if (filter.key === "all" || filter.key === "none" || (filter.clientId && !clients.some((c) => c.id === filter.clientId))) {
    return first ? parseClientFilter(first.id) : parseClientFilter(undefined);
  }
  return filter;
}
