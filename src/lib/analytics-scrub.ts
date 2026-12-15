// What browser events may carry before they leave for PostHog (instrumentation-client.ts).
//
// Page addresses are the only place a client's work can show up in browser events, so they are cleaned first: query strings and
// hashes are dropped everywhere, and a public share link's secret (/share/signal/<token>) never leaves in any form.
//
// On a share page only errors are sent. Its views are not tracked, but without its errors a crash a client sees leaves no trace (the
// error page shows no reference for a failure in the browser). Every string in such an event, the stack and person properties included,
// has the share path and the bare token replaced with "[token]".

// The shape of PostHog's CaptureResult this needs; the rest of the event passes through.
type Event = { event: string; properties?: Record<string, unknown> };

// A share path anywhere in a string: /share/<kind>/<secret>, the secret up to the next path, query, hash, space or quote.
const SHARE_PATH = /\/share\/([a-z-]+)\/[^/?#\s"'<>]+/gi;
const URL_KEYS = ["$current_url", "$referrer", "$pathname"];

// The secret in the address of the page the event comes from, if it is a share page.
export function shareTokenOf(pathname: string): string | null {
  const m = /^\/share\/[a-z-]+\/([^/?#]+)/i.exec(pathname);
  return m ? m[1] : null;
}

export function scrubShare(value: string, token: string | null): string {
  const out = value.replace(SHARE_PATH, "/share/$1/[token]");
  // A short token would match ordinary text; real ones are 24 characters.
  return token && token.length >= 8 ? out.split(token).join("[token]") : out;
}

// Plain data only: a Date or other class instance is left as it is.
function deepScrub<T>(value: T, token: string | null): T {
  if (typeof value === "string") return scrubShare(value, token) as T;
  if (Array.isArray(value)) return value.map((v) => deepScrub(v, token)) as T;
  if (value && typeof value === "object") {
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) return value;
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, deepScrub(v, token)])) as T;
  }
  return value;
}

export function cleanUrl(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try {
    const url = new URL(value);
    return `${url.origin}${url.pathname}`;
  } catch {
    return value;
  }
}

// The event as it may be sent, or null to drop it. `pathname` is the address of the page it comes from (location.pathname).
export function prepareEvent<T extends Event>(event: T | null, pathname: string): T | null {
  if (!event) return null;
  const token = shareTokenOf(pathname);
  const current = event.properties?.$current_url;
  const onShare = token !== null || (typeof current === "string" && current.includes("/share/"));
  if (onShare && event.event !== "$exception") return null;
  const props: Record<string, unknown> = { ...(event.properties ?? {}) };
  for (const key of URL_KEYS) if (key in props) props[key] = cleanUrl(props[key]);
  return deepScrub({ ...event, properties: props }, token);
}
