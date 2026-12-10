"use client";

import { useEffect, type ReactNode } from "react";
import posthog from "posthog-js";
import { AppMain } from "@/components/app/ui";
import { ActionButton, Panel } from "./signal-ui";
import x from "./states.module.css";

// ------------------------------------------------------------- notices --

// A page-level notice inside the section's layout (the header and sidebar stay): what happened, what is safe, one way forward.
// Used for route errors and not-found. Not for a problem inside one panel: those are inline in the panel (see layout-and-patterns.md).
export function RouteNotice({ overline, title, children, actions, reference }: { overline: string; title: string; children: ReactNode; actions: ReactNode; reference?: string }) {
  return (
    <AppMain>
      <Panel className={x.notice} role="alert" as="section">
        <p className={x.overline}>{overline}</p>
        <h1 className={x.title}>{title}</h1>
        <p className={x.sentence}>{children}</p>
        <div className={x.actions}>{actions}</div>
        {reference && <p className={x.ref}>Reference · {reference}</p>}
      </Panel>
    </AppMain>
  );
}

// What a section's error.tsx renders: logs the failure, offers a retry and a way back.
export function SignalRouteError({ error, retry, homeHref, homeLabel }: { error: Error & { digest?: string }; retry: () => void; homeHref: string; homeLabel: string }) {
  useEffect(() => {
    console.error(error);
    posthog.captureException(error);
  }, [error]);
  return (
    <RouteNotice
      overline="ERROR"
      title="This page couldn’t load"
      reference={error.digest}
      actions={
        <>
          <ActionButton onClick={() => retry()}>Try again</ActionButton>
          <ActionButton variant="secondary" href={homeHref}>
            {homeLabel}
          </ActionButton>
        </>
      }
    >
      It’s usually temporary: a service we rely on didn’t answer in time. Trying again often fixes it. Nothing you’ve saved was lost.
    </RouteNotice>
  );
}

// What a section's not-found.tsx renders (a creative that was deleted, an old link).
export function SignalNotFound({ homeHref, homeLabel }: { homeHref: string; homeLabel: string }) {
  return (
    <RouteNotice
      overline="404"
      title="That page isn’t here"
      actions={
        <ActionButton href={homeHref}>{homeLabel}</ActionButton>
      }
    >
      The link may be old, or what it pointed to may have been deleted or moved. Check the address, or head back.
    </RouteNotice>
  );
}

// ------------------------------------------------------------- loading --

function Sk({ className }: { className?: string }) {
  return <div className={`ws-skeleton ${x.sk} ${className ?? ""}`} aria-hidden="true" />;
}

function PanelSk({ className }: { className?: string }) {
  return <div className={`ws-skeleton ${x.panelSk} ${className ?? ""}`} aria-hidden="true" />;
}

export type LoadingShape = "cards" | "table" | "detail" | "form" | "overview" | "compare";

// The blocks of the page the person is about to see, at their final size. One of six shapes; pick the closest.
export function SignalLoading({ shape }: { shape: LoadingShape }) {
  return (
    <AppMain>
      <div role="status" aria-label="Loading">
        <PageHead />
        {shape === "cards" && (
          <>
            <PanelSk className={x.toolbar} />
            <div className={x.cards}>
              {Array.from({ length: 6 }, (_, i) => (
                <PanelSk key={i} className={x.card} />
              ))}
            </div>
          </>
        )}
        {shape === "table" && (
          <div className={x.rows}>
            {Array.from({ length: 8 }, (_, i) => (
              <PanelSk key={i} className={x.row} />
            ))}
          </div>
        )}
        {shape === "overview" && (
          <>
            <div className={x.split}>
              <PanelSk className={x.mid} />
              <PanelSk className={x.mid} />
            </div>
            <div className={x.rows}>
              {Array.from({ length: 4 }, (_, i) => (
                <PanelSk key={i} className={x.row} />
              ))}
            </div>
          </>
        )}
        {shape === "detail" && (
          <>
            <Sk className={x.toolbar} />
            <div className={x.split}>
              <PanelSk className={x.tall} />
              <PanelSk className={x.tall} />
            </div>
            <div className={x.rows}>
              {Array.from({ length: 3 }, (_, i) => (
                <PanelSk key={i} className={x.row} />
              ))}
            </div>
          </>
        )}
        {shape === "form" && (
          <div className={x.rows}>
            <PanelSk className={x.mid} />
          </div>
        )}
        {shape === "compare" && (
          <div className={x.pair}>
            <PanelSk className={x.tall} />
            <PanelSk className={x.tall} />
          </div>
        )}
      </div>
    </AppMain>
  );
}

// Kicker, title and one line: how every page opens.
function PageHead() {
  return (
    <div className={x.head} aria-hidden="true">
      <Sk className={x.kickerSk} />
      <Sk className={x.titleSk} />
      <Sk className={x.subSk} />
    </div>
  );
}

