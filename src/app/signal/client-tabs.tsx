import Link from "next/link";
import { appStyles as s, cx } from "@/components/app/ui";
import type { SignalClient } from "./data";

// One chip per client, as links, so the chosen client lives in the URL: it
// survives a refresh, can be bookmarked, and can be sent to a teammate.
export function ClientTabs({
  clients,
  selected,
  baseHref,
  totalCount,
  noClientCount,
}: {
  clients: SignalClient[];
  // "all", "none" or a client id.
  selected: string;
  baseHref: string;
  totalCount: number;
  // How many assets have no client; the "No client" chip only shows if > 0.
  noClientCount: number;
}) {
  if (clients.length === 0) return null;

  const chip = (key: string, label: string, count: number) => {
    const active = selected === key;
    const href = key === "all" ? baseHref : `${baseHref}?client=${encodeURIComponent(key)}`;
    return (
      <Link key={key} href={href} aria-current={active ? "page" : undefined} className={cx(s.mono, s.chip, active ? s.chipPaper : s.chipOutline)}>
        {label} · {count}
      </Link>
    );
  };

  return (
    <div role="navigation" aria-label="Filter by client" style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
      {chip("all", "All clients", totalCount)}
      {clients.map((c) => chip(c.id, c.name, c.assetCount))}
      {noClientCount > 0 && chip("none", "No client", noClientCount)}
    </div>
  );
}
