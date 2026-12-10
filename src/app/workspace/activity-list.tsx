import Link from "next/link";
import { ItemList, Pill } from "@/components/signal/signal-ui";
import type { ActivityEvent } from "@/lib/workspace/overview-model";
import type { ProductTarget } from "@/lib/product-links";
import w from "./workspace-home.module.css";

const LABEL = { signal: "Signal", outlier: "Outlier", account: "Account" } as const;

// Real events from the organisation, newest first, each linking to where it
// happened. Nothing is padded in: with no events the list says so.
export function ActivityList({ events, hrefOf }: { events: (ActivityEvent & { ago: string })[]; hrefOf: (target: ProductTarget, path: string) => string }) {
  return (
    <ItemList
      empty="Nothing yet. Assessments, new brand workspaces, creators and invitations will appear here as they happen."
      items={events.map((e) => ({
        key: e.id,
        label: (
          <span className={w.rowLabel}>
            <Pill tone="neutral">{LABEL[e.product]}</Pill>
            {e.href ? (
              <Link href={hrefOf(e.href.target, e.href.path)} className={w.rowLink}>
                {e.text}
              </Link>
            ) : (
              <span className={w.rowText}>{e.text}</span>
            )}
          </span>
        ),
        detail: e.ago,
      }))}
    />
  );
}
