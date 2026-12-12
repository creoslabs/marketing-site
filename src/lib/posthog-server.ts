import { randomUUID } from "node:crypto";
import { PostHog } from "posthog-node";
import { requireServerKey } from "@/lib/server-keys";
import { opaqueId } from "@/lib/analytics";
import { Anthropic as PostHogAnthropic } from "@posthog/ai/anthropic";

// Server-side PostHog client, used by AI Observability for the app's Claude calls.
// Product analytics from the server keeps going through lib/analytics.ts.

let posthogClient: PostHog | null = null;
let hasWarnedMissingToken = false;

export function getPostHogClient(): PostHog | null {
  const token = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN?.trim();
  if (!token) {
    if (!hasWarnedMissingToken && process.env.NODE_ENV !== "production") {
      hasWarnedMissingToken = true;
      console.warn(
        "NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN is configured"
      );
    }
    return null;
  }
  if (!posthogClient) {
    // Route handlers are short-lived: send each event straight away, with a short timeout and no retries,
    // so PostHog being slow or down can't hold up a request whose own work succeeded.
    posthogClient = new PostHog(token, {
      host: process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com",
      flushAt: 1,
      flushInterval: 0,
      requestTimeout: 2000,
      fetchRetryCount: 0,
      // Privacy mode: PostHog records each Claude call's model, tokens, cost and timing but NOT the prompt or the
      // reply. It is on because this app sends clients' ad creative (images, transcripts, brand guidelines) to
      // the model, and lib/analytics.ts promises none of that reaches analytics. Set it to false to also capture
      // $ai_input and $ai_output_choices. https://posthog.com/docs/ai-observability/privacy-mode
      privacyMode: true,
    });
  }
  return posthogClient;
}

// With no PostHog token the app must still work, so the wrapper gets a client that drops every event.
const noopPostHog = new Proxy({}, { get: () => () => Promise.resolve() }) as unknown as PostHog;


// Drop-in for `new Anthropic({ apiKey })`: same constructor arguments, same calls, plus PostHog capture.
export function createAnthropicClient(apiKey: string): PostHogAnthropic {
  // Both set out loud so a hung call cannot outlive the 300-second function it runs in. The SDK retries rate limits, overload
  // and network errors by itself (twice, with backoff); the timeout keeps the total of a call and its retries bounded.
  return new PostHogAnthropic({ apiKey, posthog: getPostHogClient() ?? noopPostHog, maxRetries: 2, timeout: 100_000 });
}

// What ties a Claude call into a PostHog trace: the person, the session (one per piece of work, e.g. one
// asset or one post) and the trace (one per run, shared by every call in it).
// distinctId and orgId are the raw ids; they are turned into the same opaque ids the rest of analytics uses, so a Claude call
// belongs to the same person and organisation as that person's page views and events.
export type AiContext = { distinctId?: string; orgId?: string | null; sessionId?: string; traceId?: string };

export function aiParams(ai: AiContext | undefined, name: string) {
  return {
    posthogDistinctId: ai?.distinctId ? opaqueId(ai.distinctId) : undefined,
    ...(ai?.orgId ? { posthogGroups: { organisation: opaqueId(ai.orgId) } } : {}),
    posthogTraceId: ai?.traceId ?? randomUUID(),
    posthogProperties: { $ai_session_id: ai?.sessionId ?? ai?.traceId ?? randomUUID(), $ai_span_name: name },
  };
}

// For modules that client components also import (lib/signal/brand.ts): they can't import this file themselves, since it
// pulls in server-only packages, so their server callers hand them the client (built on demand) and the per-call params.
export type AiTracking = { client: () => PostHogAnthropic; params: ReturnType<typeof aiParams> };

export function trackedAnthropic(ai: AiContext | undefined, name: string): AiTracking {
  return { client: () => createAnthropicClient(requireServerKey("ANTHROPIC_API_KEY")), params: aiParams(ai, name) };
}
