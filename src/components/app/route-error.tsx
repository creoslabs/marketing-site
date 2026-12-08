"use client";

import { useEffect } from "react";
import posthog from "posthog-js";
import { AppMain, Button, Card, Mono, appStyles as s } from "./ui";

// The fallback every signed-in section shows when a page throws — a failed
// Supabase or Apify call, a bad response, anything unexpected. It sits inside
// the section's layout, so the header and navigation stay put and the person
// can retry or go elsewhere instead of landing on a blank error page.
export function RouteError({
  error,
  retry,
  homeHref,
  homeLabel,
}: {
  error: Error & { digest?: string };
  retry: () => void;
  homeHref: string;
  homeLabel: string;
}) {
  useEffect(() => {
    // Surfaces in the browser console and any error monitoring added later.
    console.error(error);
    posthog.captureException(error);
  }, [error]);

  return (
    <AppMain>
      <Card style={{ maxWidth: 560, padding: 28, gap: 16 }}>
        <span className={s.emo} style={{ fontSize: 34 }} aria-hidden="true">
          ⚠️
        </span>
        <span className={s.disp} style={{ fontSize: 30, lineHeight: 1 }}>
          Something went wrong
        </span>
        <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55, color: "var(--ws-ink-60)" }}>
          This page couldn’t load. It’s usually temporary — a service we rely on didn’t answer in time — so trying again often fixes it. Nothing you’ve saved was lost.
        </p>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Button variant="primary" icon="refresh" onClick={() => retry()}>
            Try again
          </Button>
          <Button variant="ghost" href={homeHref}>
            {homeLabel}
          </Button>
        </div>
        {error.digest && (
          <Mono className={s.cardLabel} style={{ fontSize: 10 }}>
            Reference · {error.digest}
          </Mono>
        )}
      </Card>
    </AppMain>
  );
}
