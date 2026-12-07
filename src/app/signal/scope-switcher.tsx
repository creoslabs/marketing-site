"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import styles from "@/components/app/app.module.css";
import { Icon } from "@/components/app/icons";
import { Button, cx } from "@/components/app/ui";
import { useToast } from "@/components/ws-toast";

type Option = { key: string; label: string; count?: number };

function Menu({ label, value, options, onPick, disabled }: { label: string; value: string; options: Option[]; onPick: (key: string) => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", down);
      document.removeEventListener("keydown", key);
    };
  }, [open]);
  const current = options.find((o) => o.key === value) ?? options[0];
  return (
    <div ref={ref} style={{ position: "relative" }}>
      <button type="button" className={cx(styles.btn, styles.btnSm, styles.btnGhost)} aria-haspopup="listbox" aria-expanded={open} aria-label={`${label}: ${current?.label}`} disabled={disabled} onClick={() => setOpen((v) => !v)}>
        <span style={{ color: "var(--ws-ink-45)" }}>{label}</span>
        <span style={{ fontWeight: 700, maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{current?.label}</span>
        <Icon name="chevronDown" />
      </button>
      {open && (
        <div className={styles.menu} role="listbox" aria-label={label} style={{ minWidth: 240, maxHeight: 340, overflowY: "auto" }}>
          {options.map((o) => (
            <button key={o.key} type="button" role="option" aria-selected={o.key === value} className={styles.menuItem} style={o.key === value ? { color: "var(--ws-accent)" } : undefined} onClick={() => { setOpen(false); onPick(o.key); }}>
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{o.label}</span>
              <span style={{ marginLeft: "auto", display: "inline-flex", gap: 8, alignItems: "center", color: "var(--ws-ink-45)" }}>
                {o.count !== undefined && <span style={{ fontSize: 12 }}>{o.count}</span>}
                {o.key === value && <Icon name="check" size={14} />}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// The workspace and client the person is working in, visible on every Signal
// page, with the one primary action beside it. Changing the client scopes the
// library, benchmarks, comparisons and analysis defaults; changing the
// workspace switches to a different organisation's data entirely.
export function ScopeSwitcher({
  orgId,
  workspaces,
  clients,
  scope,
  totalCount,
  noClientCount,
  canUpload,
}: {
  orgId: string | null;
  workspaces: { id: string; name: string }[];
  clients: { id: string; name: string; assetCount: number }[];
  scope: string;
  totalCount: number;
  noClientCount: number;
  canUpload: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  // The library and the Analyse page already lead with this action.
  const carriesOwnAction = pathname === "/signal" || pathname.startsWith("/signal/analyze");

  async function post(url: string, body: unknown, failure: string) {
    setBusy(true);
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    setBusy(false);
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      toast(data?.error ?? failure, "error");
      return false;
    }
    return true;
  }

  async function pickClient(key: string) {
    if (key === scope) return;
    if (await post("/api/signal/scope", { client: key }, "Couldn’t switch client.")) {
      // Drop any ?client= in the address so the saved choice takes effect.
      router.replace(pathname);
      router.refresh();
    }
  }

  async function pickWorkspace(id: string) {
    if (id === orgId) return;
    // A client belongs to one workspace, so the choice resets with it.
    if (!(await post("/api/signal/team/switch", { orgId: id }, "Couldn’t switch workspace."))) return;
    await post("/api/signal/scope", { client: "all" }, "");
    router.replace("/signal");
    router.refresh();
  }

  const clientOptions: Option[] = [
    { key: "all", label: "All clients", count: totalCount },
    ...clients.map((c) => ({ key: c.id, label: c.name, count: c.assetCount })),
    ...(noClientCount > 0 ? [{ key: "none", label: "No client", count: noClientCount }] : []),
  ];
  const wsName = workspaces.find((w) => w.id === orgId)?.name;

  return (
    <>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", minWidth: 0 }}>
        {wsName &&
          (workspaces.length > 1 ? (
            <Menu label="Workspace" value={orgId ?? ""} options={workspaces.map((w) => ({ key: w.id, label: w.name }))} onPick={pickWorkspace} disabled={busy} />
          ) : (
            <span style={{ fontSize: 13, color: "var(--ws-ink-60)" }}>
              Workspace <b style={{ color: "var(--ws-ink)" }}>{wsName}</b>
            </span>
          ))}
        {clients.length > 0 && <Menu label="Client" value={scope} options={clientOptions} onPick={pickClient} disabled={busy} />}
      </div>
      {canUpload && !carriesOwnAction && (
        <Button variant="primary" icon="upload" href="/signal/analyze">
          Analyse creative
        </Button>
      )}
    </>
  );
}
