"use client";

import { useEffect } from "react";
import posthog from "posthog-js";

// Last resort: the root layout itself failed. This replaces the whole document,
// so it carries its own html/body and inline styles — nothing else is loaded.
export default function GlobalError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    posthog.captureException(error);
  }, [error]);

  // The root layout failed, so no stylesheet or token exists: the values are Signal's own (graphite, ink, yellow, 8px controls), inline.
  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#101112", color: "#f4f5f6", fontFamily: "'Helvetica Neue', Helvetica, Arial, sans-serif", padding: 24 }}>
        <div style={{ width: "100%", maxWidth: 480, boxSizing: "border-box", padding: 26, background: "#17191e", border: "1px solid #2b2d30", borderRadius: 12 }}>
          <p style={{ margin: 0, fontSize: 10, fontWeight: 700, letterSpacing: "1.2px", color: "#969ba3" }}>ERROR</p>
          <h1 style={{ margin: "8px 0 0", fontSize: 20, lineHeight: "29px", fontWeight: 700, letterSpacing: "-0.5px" }}>Something went wrong</h1>
          <p style={{ margin: "8px 0 20px", fontSize: 14, lineHeight: 1.5, color: "#a4a9b0" }}>This page couldn’t load. It’s usually temporary, so trying again often fixes it. Nothing you’ve saved was lost.</p>
          <button type="button" onClick={() => retry()} style={{ height: 38, padding: "0 20px", background: "#f2dd55", color: "#101112", border: 0, borderRadius: 8, fontSize: 14, fontWeight: 700, cursor: "pointer" }}>
            Try again
          </button>
          {error.digest && <p style={{ margin: "20px 0 0", fontSize: 12, color: "#7c828a" }}>Reference · {error.digest}</p>}
        </div>
      </body>
    </html>
  );
}
