import posthog from "posthog-js";
import { prepareEvent } from "@/lib/analytics-scrub";

// Leave missing tokens unset and leave the client uninitialized rather than passing an empty or placeholder key.
const rawToken = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN;
const token = rawToken?.trim();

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
    // Addresses cleaned and share-link secrets removed; on a share page only errors are sent (lib/analytics-scrub.ts).
    before_send: (event) => prepareEvent(event, window.location.pathname),
    // Turn on debug in development mode
    debug: process.env.NODE_ENV === "development",
  });
} else if (process.env.NODE_ENV === "development") {
  console.error("NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN is configured");
}
