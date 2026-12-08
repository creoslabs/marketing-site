import posthog from "posthog-js";

// Leave missing tokens unset and leave the client uninitialized rather than passing an empty or placeholder key.
const rawToken = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN;
const token = rawToken?.trim();

// Page addresses are the only place a client's work can show up in browser events, so they are
// cleaned before they leave: public share links are never sent (the address carries the secret
// token), and query strings and hashes are dropped everywhere else.
function cleanUrl(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try {
    const url = new URL(value);
    return `${url.origin}${url.pathname}`;
  } catch {
    return value;
  }
}

if (token) {
  posthog.init(token, {
    api_host: "/ingest",
    // The PostHog app for your region
    ui_host: process.env.NEXT_PUBLIC_POSTHOG_HOST?.includes("eu.") ? "https://eu.posthog.com" : "https://us.posthog.com",
    // Include the defaults option as required by PostHog
    defaults: "2026-08-30",
    // Enables capturing unhandled exceptions via Error Tracking
    capture_exceptions: true,
    // Only the events this app names itself. Automatic click capture would send the text of whatever
    // was clicked, and that can be a creative's title or a client's name; recordings would show them.
    autocapture: false,
    disable_session_recording: true,
    disable_surveys: true,
    capture_heatmaps: false,
    before_send: (event) => {
      if (!event) return null;
      const props = (event.properties ?? {}) as Record<string, unknown>;
      const current = typeof props.$current_url === "string" ? props.$current_url : "";
      if (current.includes("/share/")) return null;
      for (const key of ["$current_url", "$referrer", "$pathname"]) {
        if (key in props) props[key] = cleanUrl(props[key]);
      }
      event.properties = props;
      return event;
    },
    // Turn on debug in development mode
    debug: process.env.NODE_ENV === "development",
  });
} else if (process.env.NODE_ENV === "development") {
  console.error("NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN is configured");
}
