import { opaqueId } from "@/lib/analytics";
import { SeverityNumber, type AnyValueMap } from "@opentelemetry/api-logs";
import { BatchLogRecordProcessor, LoggerProvider } from "@opentelemetry/sdk-logs";
import { OTLPLogExporter } from "@opentelemetry/exporter-logs-otlp-http";
import { resourceFromAttributes } from "@opentelemetry/resources";

// A dedicated logger for PostHog Logs. Only lines written through `logEvent` below leave the server: the app's
// existing console / logger output is not attached to this exporter. To route more of the app's logging into
// PostHog, call `logEvent` where it logs today (or wire a handler that forwards to `logEvent`).
//
// The provider is built lazily on first use (never at import or boot) and is not registered as the global
// OpenTelemetry logger provider; the logger comes straight from the provider created here.

let provider: LoggerProvider | null = null;
let hasWarnedMissingToken = false;

function getProvider(): LoggerProvider | null {
  if (provider) return provider;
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
  const host = (process.env.NEXT_PUBLIC_POSTHOG_HOST?.trim() || "https://us.i.posthog.com").replace(/\/+$/, "");
  provider = new LoggerProvider({
    resource: resourceFromAttributes({ "service.name": "creos-marketing-site" }),
    processors: [
      new BatchLogRecordProcessor({
        exporter: new OTLPLogExporter({
          url: `${host}/i/v1/logs`,
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          timeoutMillis: 3000,
        }),
      }),
    ],
  });
  return provider;
}

type Level = "info" | "warn" | "error";
const SEVERITY: Record<Level, { number: SeverityNumber; text: string }> = {
  info: { number: SeverityNumber.INFO, text: "INFO" },
  warn: { number: SeverityNumber.WARN, text: "WARN" },
  error: { number: SeverityNumber.ERROR, text: "ERROR" },
};

// Queues a line for PostHog and returns straight away. Never throws, never waits on delivery.
// Keep attributes to ids, counts and coarse classes: no secrets, request bodies, file names or personal data.
export function logEvent(level: Level, body: string, attributes: AnyValueMap = {}): void {
  try {
    const p = getProvider();
    if (!p) return;
    p.getLogger("creos-marketing-site").emit({
      body,
      severityNumber: SEVERITY[level].number,
      severityText: SEVERITY[level].text,
      attributes: typeof attributes.posthogDistinctId === "string" ? { ...attributes, posthogDistinctId: opaqueId(attributes.posthogDistinctId) } : attributes,
    });
  } catch {
    // Logging must never affect the request.
  }
}

// Sends whatever is queued. Call it after the response (e.g. inside `after()`), never before serving.
export async function flushLogs(): Promise<void> {
  if (!provider) return;
  try {
    await Promise.race([provider.forceFlush(), new Promise<void>((resolve) => setTimeout(resolve, 3000))]);
  } catch {
    // A slow or failing PostHog host must not surface to the app.
  }
}
