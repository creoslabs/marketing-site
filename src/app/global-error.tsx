"use client";

import { useEffect } from "react";
import posthog from "posthog-js";

// Last resort: the root layout itself failed. This replaces the whole document,
// so it carries its own html/body and inline styles — nothing else is loaded.
export default function GlobalError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    posthog.captureException(error);
  }, [error]);

  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#0b0b0a", color: "#f2f0ea", fontFamily: "system-ui, -apple-system, Helvetica, Arial, sans-serif", textAlign: "center", padding: 24 }}>
        <div style={{ maxWidth: 420 }}>
          <h1 style={{ margin: 0, fontSize: 32, letterSpacing: "-0.02em" }}>Something went wrong.</h1>
          <p style={{ margin: "14px 0 28px", color: "#b9b6ae", lineHeight: 1.5 }}>Creos Labs hit an unexpected problem. Trying again usually fixes it.</p>
          <button
            type="button"
            onClick={() => retry()}
            style={{ background: "#ffd60a", color: "#0b0b0a", border: 0, borderRadius: 999, padding: "12px 28px", fontSize: 16, fontWeight: 700, cursor: "pointer" }}
          >
            Try again
          </button>
          {error.digest && <p style={{ marginTop: 28, fontSize: 12, color: "#8c8a84" }}>Reference · {error.digest}</p>}
        </div>
      </body>
    </html>
  );
}
