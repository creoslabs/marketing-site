// A browser sends an Origin header with every cross-site request that changes something. The app's session cookie is shared across
// its subdomains, so a request that names any other origin (another site, or a sibling subdomain that is not the page the person is
// on) must not be able to act as them. Requests with no Origin are not browser page requests (a webhook, a cron call, a script
// with its own credential), and are checked by their own credential instead.
const WRITES = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export function isCrossSiteWrite(args: { method: string; origin: string | null; host: string | null }): boolean {
  if (!WRITES.has(args.method.toUpperCase())) return false;
  if (args.origin === null) return false;
  if (args.origin === "null") return true;
  try {
    return new URL(args.origin).host.toLowerCase() !== (args.host ?? "").toLowerCase();
  } catch {
    return true;
  }
}
