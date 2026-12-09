// Reads analytics back out of PostHog for the operator dashboard. Writing events needs only the public
// project token; reading needs a personal API key with the "query:read" scope, kept server-side. Without
// it the dashboard says so instead of failing.
//
//   POSTHOG_PERSONAL_API_KEY  a personal API key, scope: query:read only (store it as a Secret)
//   POSTHOG_PROJECT_ID        the numeric project id from the PostHog project URL
//   POSTHOG_APP_HOST          optional; defaults to us.posthog.com, or eu.posthog.com for an EU project

export type PostHogQueryConfig = { appHost: string; projectId: string; key: string };

export function posthogQueryConfig(): PostHogQueryConfig | null {
  const key = process.env.POSTHOG_PERSONAL_API_KEY?.trim();
  const projectId = process.env.POSTHOG_PROJECT_ID?.trim();
  if (!key || !projectId || !/^\d+$/.test(projectId)) return null;
  const host = process.env.POSTHOG_APP_HOST?.trim() || (process.env.NEXT_PUBLIC_POSTHOG_HOST?.includes("eu.") ? "https://eu.posthog.com" : "https://us.posthog.com");
  return { appHost: host.replace(/\/+$/, ""), projectId, key };
}

// Which setting is the problem, for the setup notice. Reports only whether each is present and well formed, never a value.
export function posthogQueryStatus(): { key: "set" | "missing"; projectId: "ok" | "missing" | "not a number" } {
  const key = process.env.POSTHOG_PERSONAL_API_KEY?.trim();
  const projectId = process.env.POSTHOG_PROJECT_ID?.trim();
  return { key: key ? "set" : "missing", projectId: !projectId ? "missing" : /^\d+$/.test(projectId) ? "ok" : "not a number" };
}

export class PostHogQueryError extends Error {}

export type HogResult = { columns: string[]; rows: unknown[][] };
export type HogRows = HogResult & { fetchedAt: number }; // when PostHog answered, so the page can say how old the numbers are

const TTL_MS = 5 * 60 * 1000;
const MAX_CONCURRENT = 3; // PostHog limits how many analytical queries run at once per project
const cache = new Map<string, { at: number; value: HogRows }>();
let running = 0;
const waiting: Array<() => void> = [];

async function slot<T>(fn: () => Promise<T>): Promise<T> {
  if (running >= MAX_CONCURRENT) await new Promise<void>((resolve) => waiting.push(resolve));
  running++;
  try {
    return await fn();
  } finally {
    running--;
    waiting.shift()?.();
  }
}

// Runs one HogQL query. Results are kept for five minutes so reloading the page doesn't re-run them. Errors
// never contain the key.
export async function runHogQL(query: string, options: { fresh?: boolean } = {}): Promise<HogRows> {
  const config = posthogQueryConfig();
  if (!config) throw new PostHogQueryError("PostHog isn't connected for reading yet.");
  const hit = cache.get(query);
  if (!options.fresh && hit && Date.now() - hit.at < TTL_MS) return hit.value;

  const value = await slot(async () => {
    let res: Response;
    try {
      res = await fetch(`${config.appHost}/api/projects/${config.projectId}/query/`, {
        method: "POST",
        headers: { Authorization: `Bearer ${config.key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ query: { kind: "HogQLQuery", query }, name: "creos-admin-dashboard" }),
        signal: AbortSignal.timeout(20_000),
        cache: "no-store",
      });
    } catch {
      throw new PostHogQueryError("PostHog didn't answer in time.");
    }
    const body = (await res.json().catch(() => null)) as { results?: unknown[][]; columns?: string[]; detail?: string; error?: string } | null;
    if (!res.ok) {
      const why = typeof body?.detail === "string" ? body.detail : typeof body?.error === "string" ? body.error : "";
      if (res.status === 401 || res.status === 403) throw new PostHogQueryError("PostHog refused the key. It needs the query:read scope and access to this project.");
      throw new PostHogQueryError(`PostHog rejected the query (${res.status})${why ? `: ${why.slice(0, 160)}` : "."}`);
    }
    return { columns: body?.columns ?? [], rows: body?.results ?? [], fetchedAt: Date.now() } satisfies HogRows;
  });
  cache.set(query, { at: Date.now(), value });
  return value;
}
