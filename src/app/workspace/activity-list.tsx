import Link from "next/link";
import { Chip } from "@/components/app/ui";
import type { ActivityEvent } from "@/lib/workspace/overview-model";
import type { ProductTarget } from "@/lib/product-links";

const LABEL = { signal: "Signal", outlier: "Outlier", account: "Account" } as const;

// Real events from the organisation, newest first, each linking to where it
// happened. Nothing is padded in: with no events the list says so.
export function ActivityList({ events, hrefOf }: { events: (ActivityEvent & { ago: string })[]; hrefOf: (target: ProductTarget, path: string) => string }) {
  if (events.length === 0) {
    return <p style={{ margin: 0, fontSize: 14, color: "var(--ws-ink-60)" }}>Nothing yet. Assessments, new brand workspaces, creators and invitations will appear here as they happen.</p>;
  }
  return (
    <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column" }}>
      {events.map((e) => (
        <li key={e.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 0", borderTop: "1px solid var(--ws-hairline)", minWidth: 0 }}>
          <Chip variant="outline">{LABEL[e.product]}</Chip>
          {e.href ? (
            <Link href={hrefOf(e.href.target, e.href.path)} style={{ flex: 1, minWidth: 0, fontSize: 14, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {e.text}
            </Link>
          ) : (
            <span style={{ flex: 1, minWidth: 0, fontSize: 14, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{e.text}</span>
          )}
          <span style={{ flex: "none", fontSize: 12, color: "var(--ws-ink-45)" }}>{e.ago}</span>
        </li>
      ))}
    </ul>
  );
}
