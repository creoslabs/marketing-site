// Cheap, free "is this key still good?" checks for the three services Outlier
// and Signal depend on, plus Apify's own monthly-usage numbers. Used by the
// Account tab (banner + usage), the pull-cost preview, and the cron's spend
// guard. None of these calls cost anything or use any of the key's quota.

const APIFY_BASE = "https://api.apify.com/v2";
const TIMEOUT_MS = 5000;

export type KeyStatus = "ok" | "rejected" | "unknown";
export type KeyHealth = { status: "unset" | KeyStatus };

export type ApifyUsage = { usedUsd: number; limitUsd: number; pct: number };
export type ApifyHealth = { status: "unset" | KeyStatus; usage: ApifyUsage | null };

// Scheduled pulls stop once a key's monthly Apify usage reaches this share of
// its limit, leaving headroom for the manual pulls and single-post analyses
// the user actually asks for.
export const SPEND_GUARD_PCT = 90;

export function overSpendGuard(usage: ApifyUsage | null): boolean {
  return usage !== null && usage.pct >= SPEND_GUARD_PCT;
}

function statusFromHttp(status: number): KeyStatus {
  if (status === 401 || status === 403) return "rejected";
  return "unknown";
}

// Apify reports the plan's monthly limit and what has been used so far. If
// the response ever stops having that shape this returns no usage (and the
// guard stays off) rather than guessing.
export async function getApifyHealth(token: string | null | undefined): Promise<ApifyHealth> {
  if (!token) return { status: "unset", usage: null };
  try {
    const res = await fetch(`${APIFY_BASE}/users/me/limits?token=${encodeURIComponent(token)}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) return { status: statusFromHttp(res.status), usage: null };
    const body = await res.json();
    const used = Number(body?.data?.current?.monthlyUsageUsd);
    const limit = Number(body?.data?.limits?.maxMonthlyUsageUsd);
    if (!Number.isFinite(used) || !Number.isFinite(limit) || limit <= 0) {
      console.warn("[outlier] Apify limits response had an unexpected shape; spend guard is off for this key.");
      return { status: "ok", usage: null };
    }
    return { status: "ok", usage: { usedUsd: used, limitUsd: limit, pct: Math.round((used / limit) * 100) } };
  } catch {
    return { status: "unknown", usage: null };
  }
}

export async function getGroqHealth(key: string | null | undefined): Promise<KeyHealth> {
  if (!key) return { status: "unset" };
  try {
    const res = await fetch("https://api.groq.com/openai/v1/models", { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    return { status: res.ok ? "ok" : statusFromHttp(res.status) };
  } catch {
    return { status: "unknown" };
  }
}

export async function getAnthropicHealth(key: string | null | undefined): Promise<KeyHealth> {
  if (!key) return { status: "unset" };
  try {
    const res = await fetch("https://api.anthropic.com/v1/models?limit=1", {
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return { status: res.ok ? "ok" : statusFromHttp(res.status) };
  } catch {
    return { status: "unknown" };
  }
}

export async function checkKeys(keys: { apify?: string | null; groq?: string | null; anthropic?: string | null }) {
  const [apify, groq, anthropic] = await Promise.all([getApifyHealth(keys.apify), getGroqHealth(keys.groq), getAnthropicHealth(keys.anthropic)]);
  return { apify, groq, anthropic };
}
