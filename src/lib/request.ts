// Requests from the browser that can't hang forever, and errors a person can act on.
// A request that never answers is worse than one that fails: the screen sits in a
// loading state with nothing to do. These give every long request a ceiling and turn
// the raw failures (a dropped connection, a gateway timeout page, a JSON parse error)
// into a plain sentence with a next step.

export class RequestTimeout extends Error {
  constructor(public readonly ms: number) {
    super(`The request didn't finish within ${Math.round(ms / 1000)} seconds.`);
    this.name = "RequestTimeout";
  }
}

// fetch with a ceiling. Rejects with RequestTimeout when it passes.
export async function fetchWithTimeout(input: RequestInfo | URL, init: RequestInit = {}, timeoutMs = 30_000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } catch (err) {
    if (controller.signal.aborted) throw new RequestTimeout(timeoutMs);
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

// The JSON body of a response, or null when it isn't JSON (a gateway error page, say).
export async function readJson<T = Record<string, unknown>>(res: Response): Promise<T | null> {
  try {
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

// A sentence for what went wrong, and what to do. `doing` completes "Couldn't …".
export function explainRequestError(err: unknown, doing: string): string {
  if (err instanceof RequestTimeout) return `This took longer than expected, so it was stopped. Nothing was lost: try ${doing} again.`;
  if (err instanceof TypeError) return `Couldn't ${doing}: the connection dropped. Check your network and try again.`;
  if (err instanceof Error && err.message) return err.message;
  return `Couldn't ${doing}. Try again in a moment.`;
}

// The error message the server sent, or a fallback that reflects the HTTP status.
export function serverMessage(body: { error?: unknown } | null, res: Response, fallback: string): string {
  if (body && typeof body.error === "string" && body.error) return body.error;
  if (res.status === 504 || res.status === 502) return "The server took too long to respond. Try again in a moment.";
  if (res.status === 413) return "That file is too large to upload.";
  if (res.status === 401 || res.status === 403) return "You don't have access to do that. Sign in again, or ask an account admin.";
  return fallback;
}
