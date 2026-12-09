"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Alert } from "@/components/app/ui";
import { useToast } from "@/components/ws-toast";
import { PROVIDER_META, type Provider } from "@/lib/integrations/events";
import type { PublicIntegration } from "@/lib/integrations/store";
import { ManagePanel } from "@/components/integrations/manage-panel";
import type { Flash } from "@/components/integrations/integrations-view";
import s from "./signal-integrations.module.css";

// The six apps in the Signal Design File. Slack and Notion are real connections; the rest are drawn in the file but the product has no
// connection for them yet, so their Connect button says so.
type Card = { id: string; name: string; category: string; blurb: string; logo: string; w: number; h: number; provider?: Provider };

const CARDS: Card[] = [
  { id: "slack", name: "Slack", category: "Communication", blurb: "Send completed analysis and priority findings to a Slack channel.", logo: "slack", w: 24, h: 24, provider: "slack" },
  { id: "google-drive", name: "Google Drive", category: "Cloud storage", blurb: "Import ad creatives and save report exports to a shared Drive folder.", logo: "google-drive", w: 24, h: 21.443 },
  { id: "notion", name: "Notion", category: "Documentation", blurb: "Save analysis summaries to a Notion page or campaign database.", logo: "notion", w: 23.881, h: 25, provider: "notion" },
  { id: "dropbox", name: "Dropbox", category: "Cloud storage", blurb: "Import creative files and save reports to a shared Dropbox folder.", logo: "dropbox", w: 24, h: 20.438 },
  { id: "asana", name: "Asana", category: "Project management", blurb: "Turn recommendations into tasks for your production team.", logo: "asana", w: 24, h: 22.219 },
  { id: "zapier", name: "Zapier", category: "Automation", blurb: "Trigger workflows when an analysis is complete.", logo: "zapier", w: 24, h: 24 },
];

function connectHref(provider: Provider) {
  return `/api/integrations/${provider}/connect?${new URLSearchParams({ product: "signal" }).toString()}`;
}

function describe(i: PublicIntegration | undefined): { text: string; warn: boolean; dot: "off" | "on" | "attn" } {
  if (!i || i.state === "not_connected") return { text: "Not connected", warn: false, dot: "off" };
  if (i.state === "attention") return { text: "Reconnect required", warn: true, dot: "attn" };
  if (i.state === "error") return { text: "Last delivery failed", warn: true, dot: "attn" };
  if (i.needsSetup) return { text: "Pick a database", warn: false, dot: "on" };
  return { text: `Connected to ${i.label ?? PROVIDER_META[i.provider].name}`, warn: false, dot: "on" };
}

export function SignalIntegrations({ integrations, available, logos, flash, loadError }: { integrations: PublicIntegration[]; available: Record<Provider, boolean>; logos: Record<Provider, boolean>; flash: Flash; loadError?: string | null }) {
  const router = useRouter();
  const toast = useToast();
  const [tab, setTab] = useState<"all" | "connected">("all");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<Provider | null>(flash.setup && flash.connected === "notion" ? "notion" : null);
  const flashed = useRef(false);

  // Announce the connection round trip once, then clear the address so a refresh doesn't repeat it.
  useEffect(() => {
    if (flashed.current) return;
    flashed.current = true;
    if (flash.connected) toast(flash.connected === "notion" && flash.setup ? "Notion connected. Pick a database for your results." : `${PROVIDER_META[flash.connected as Provider]?.name ?? "Integration"} connected. Send a test message?`, "success");
    if (flash.connected || flash.error) router.replace(window.location.pathname, { scroll: false });
  }, [flash, router, toast]);

  const byProvider = new Map(integrations.map((i) => [i.provider, i]));
  const connected = (c: Card) => Boolean(c.provider && byProvider.get(c.provider) && byProvider.get(c.provider)!.state !== "not_connected");
  const q = query.trim().toLowerCase();
  const shown = CARDS.filter((c) => (tab === "all" || connected(c)) && (!q || `${c.name} ${c.category} ${c.blurb}`.toLowerCase().includes(q)));
  const current = open ? byProvider.get(open) : null;

  function action(c: Card) {
    const i = c.provider ? byProvider.get(c.provider) : undefined;
    if (!c.provider || !available[c.provider]) {
      return (
        <button type="button" className={s.connect} aria-label={`Connect ${c.name}`} onClick={() => toast(`${c.name} isn’t available yet.`, "info")}>
          Connect
        </button>
      );
    }
    if (!i || i.state === "not_connected") {
      return (
        <a className={s.connect} href={connectHref(c.provider)} aria-label={`Connect ${c.name}`}>
          Connect
        </a>
      );
    }
    if (i.state === "attention") {
      return (
        <a className={s.connect} href={connectHref(c.provider)} aria-label={`Reconnect ${c.name}`}>
          Reconnect
        </a>
      );
    }
    return (
      <button type="button" className={s.connect} onClick={() => setOpen(c.provider!)} aria-label={`${i.state === "error" ? "View details for" : "Manage"} ${c.name}`}>
        {i.state === "error" ? "View details" : "Manage"}
      </button>
    );
  }

  return (
    <>
      {flash.error && (
        <Alert title={flash.provider ? `Couldn’t connect ${PROVIDER_META[flash.provider as Provider]?.name ?? "that integration"}` : "Couldn’t connect"} compact>
          {flash.error}
        </Alert>
      )}
      {loadError && (
        <Alert title="Integrations aren’t set up on this server yet" compact>
          {loadError}
        </Alert>
      )}

      <div className={s.catalog}>
        <div className={s.toolbar}>
          <div className={s.tabs} role="tablist" aria-label="Connection filter">
            <button type="button" role="tab" aria-selected={tab === "all"} className={`${s.tab} ${tab === "all" ? s.tabOn : ""}`} onClick={() => setTab("all")}>
              <span>All apps</span>
              <span>{CARDS.length}</span>
            </button>
            <button type="button" role="tab" aria-selected={tab === "connected"} className={`${s.tab} ${tab === "connected" ? s.tabOn : ""}`} onClick={() => setTab("connected")}>
              <span>Connected</span>
              <span>{CARDS.filter(connected).length}</span>
            </button>
          </div>
          <label className={s.search}>
            <span className={s.searchIcon}>
              <Image src="/brand/signal/integrations/search.svg" alt="" width={11.1667} height={11.1667} unoptimized />
            </span>
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search integrations…" aria-label="Search integrations" />
          </label>
        </div>

        {shown.length === 0 ? (
          <p className={s.empty}>{tab === "connected" ? "Nothing is connected yet." : "No integrations match."}</p>
        ) : (
          <div className={s.grid}>
            {shown.map((c) => {
              const i = c.provider ? byProvider.get(c.provider) : undefined;
              const st = describe(i);
              return (
                <article key={c.id} id={`integration-${c.id}`} className={s.card} aria-label={c.name}>
                  <div className={s.identity}>
                    <span className={s.logo}>
                      <Image src={`/brand/signal/integrations/${c.logo}.svg`} alt="" width={c.w} height={c.h} unoptimized />
                    </span>
                    <span className={s.category}>{c.category}</span>
                  </div>
                  <div className={s.desc}>
                    <h2 className={s.name}>{c.name}</h2>
                    <p className={`${s.blurb} ${st.warn ? s.warn : ""}`}>{st.warn && i?.state === "error" && i.lastDelivery?.error ? i.lastDelivery.error : c.blurb}</p>
                  </div>
                  <div className={s.action}>
                    <div className={s.status}>
                      {st.dot === "off" ? <Image src="/brand/signal/integrations/not-connected.svg" alt="" width={5} height={5} unoptimized /> : <span className={st.dot === "on" ? s.on : s.attn} aria-hidden="true" />}
                      <span>{st.text}</span>
                    </div>
                    {action(c)}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      <div className={s.noteBox}>
        <span className={s.infoIcon}>
          <Image src="/brand/signal/integrations/info.svg" alt="" width={14.5444} height={14.5444} unoptimized />
        </span>
        <div className={s.noteText}>
          <b>Review access before connecting</b>
          <span>Each app will show what it needs access to before you authorize it.</span>
        </div>
      </div>

      {current && open && (
        <ManagePanel
          key={open}
          item={current}
          product="signal"
          hasLogo={logos[open]}
          onClose={() => setOpen(null)}
          onChanged={() => router.refresh()}
          onDisconnected={() => {
            setOpen(null);
            router.refresh();
          }}
        />
      )}
    </>
  );
}
