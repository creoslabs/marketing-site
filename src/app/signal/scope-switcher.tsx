"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import styles from "@/components/app/app.module.css";
import { Icon } from "@/components/app/icons";
import { Button, cx } from "@/components/app/ui";
import { useToast } from "@/components/ws-toast";
import { ROLE_LABEL, can, type Role } from "@/lib/signal/roles";

type Account = { id: string; name: string; role: Role };

const initialOf = (name: string) => (name.trim()[0] ?? "?").toUpperCase();

function Avatar({ name, size = 22 }: { name: string; size?: number }) {
  return (
    <span aria-hidden="true" style={{ width: size, height: size, flex: "none", borderRadius: "var(--ws-radius-sm)", background: "var(--ws-surface-header)", border: "1px solid var(--ws-hairline-strong)", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: size * 0.5, fontWeight: 700, color: "var(--ws-ink)" }}>
      {initialOf(name)}
    </span>
  );
}

// The one switcher. Each client is a workspace, and this is how you move between
// them. Which agency account you're in is shown as plain context beside it, and
// switching account (for the few people who belong to more than one) lives in
// the menu's footer rather than as a second level of choosing.
function WorkspaceMenu({
  label,
  scope,
  options,
  accounts,
  accountId,
  role,
  onPickWorkspace,
  onPickAccount,
  disabled,
}: {
  label: string;
  scope: string;
  options: { key: string; label: string; count: number }[];
  accounts: Account[];
  accountId: string | null;
  role: Role;
  onPickWorkspace: (key: string) => void;
  onPickAccount: (id: string) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState("");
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

  const many = options.length > 7;
  const shown = options.filter((o) => o.label.toLowerCase().includes(filter.trim().toLowerCase()));
  const others = accounts.filter((a) => a.id !== accountId);
  const close = () => setOpen(false);

  return (
    <div ref={ref} style={{ position: "relative" }}>
      <button type="button" className={cx(styles.btn, styles.btnSm, styles.btnGhost)} aria-haspopup="menu" aria-expanded={open} aria-label={`Workspace: ${label}. Open workspace menu`} disabled={disabled} onClick={() => { setOpen((v) => !v); setFilter(""); }}>
        <Avatar name={label} size={20} />
        <span style={{ fontWeight: 700, maxWidth: 220, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{label}</span>
        <Icon name="chevronDown" />
      </button>
      {open && (
        <div className={cx(styles.menu, styles.menuLeft)} role="menu" aria-label="Workspaces" style={{ minWidth: 290, maxWidth: 350 }}>
          <span className={styles.menuLabel} style={{ textTransform: "none", letterSpacing: 0, fontSize: 12 }}>
            Workspaces
          </span>
          {many && <input className={styles.input} placeholder="Find a workspace" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Find a workspace" style={{ margin: "4px 8px 6px", width: "calc(100% - 16px)" }} autoFocus />}
          <div style={{ maxHeight: 280, overflowY: "auto" }}>
            {shown.length === 0 ? (
              <span style={{ display: "block", padding: "8px 12px", fontSize: 13, color: "var(--ws-ink-45)" }}>No workspace matches.</span>
            ) : (
              shown.map((o) => (
                <button key={o.key} type="button" role="menuitemradio" aria-checked={o.key === scope} className={styles.menuItem} onClick={() => { close(); onPickWorkspace(o.key); }}>
                  <Avatar name={o.label} size={24} />
                  <span style={{ flex: 1, minWidth: 0, textAlign: "left", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{o.label}</span>
                  <span style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>{o.count}</span>
                  {o.key === scope && <Icon name="check" size={14} style={{ color: "var(--ws-accent)" }} />}
                </button>
              ))
            )}
          </div>
          <div className={styles.menuRule} />
          {can.manageClients(role) && (
            <Link role="menuitem" href="/signal/team#workspaces" className={styles.menuItem} onClick={close}>
              <Icon name="plus" size={14} />
              <span style={{ flex: 1, textAlign: "left" }}>New workspace</span>
            </Link>
          )}
          <Link role="menuitem" href="/signal/team#workspaces" className={styles.menuItem} onClick={close}>
            Manage workspaces
          </Link>
          {others.length > 0 && (
            <>
              <div className={styles.menuRule} />
              <span className={styles.menuLabel} style={{ textTransform: "none", letterSpacing: 0, fontSize: 12 }}>
                Switch agency account
              </span>
              {others.map((a) => (
                <button key={a.id} type="button" role="menuitem" className={styles.menuItem} onClick={() => { close(); onPickAccount(a.id); }}>
                  <span style={{ flex: 1, textAlign: "left", fontWeight: 600 }}>{a.name}</span>
                  <span style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>{ROLE_LABEL[a.role]}</span>
                </button>
              ))}
            </>
          )}
          <div className={styles.menuRule} />
          <Link role="menuitem" href="/signal/team" className={styles.menuItem} onClick={close}>
            Account settings
          </Link>
        </div>
      )}
    </div>
  );
}

// Where the person is working, on every Signal page: the agency account as
// context, the workspace (a client) as the one thing to switch, and the page's
// primary action beside it. Changing workspace scopes the library and the
// analysis defaults; switching account changes whose data is shown entirely.
export function ScopeSwitcher({
  orgId,
  orgName,
  role,
  accounts,
  clients,
  scope,
  totalCount,
  noClientCount,
  canUpload,
}: {
  orgId: string | null;
  orgName: string;
  role: Role;
  accounts: Account[];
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

  async function pickWorkspace(key: string) {
    if (key === scope) return;
    if (await post("/api/signal/scope", { client: key }, "Couldn’t switch workspace.")) {
      // Drop any ?client= in the address so the saved choice takes effect.
      router.replace(pathname);
      router.refresh();
    }
  }

  async function pickAccount(id: string) {
    if (id === orgId) return;
    // A workspace belongs to one account, so the choice resets with it.
    if (!(await post("/api/signal/team/switch", { orgId: id }, "Couldn’t switch account."))) return;
    await post("/api/signal/scope", { client: "all" }, "");
    router.replace("/signal");
    router.refresh();
  }

  const options = [
    { key: "all", label: "All workspaces", count: totalCount },
    ...clients.map((c) => ({ key: c.id, label: c.name, count: c.assetCount })),
    ...(noClientCount > 0 ? [{ key: "none", label: "Unassigned", count: noClientCount }] : []),
  ];
  const current = options.find((o) => o.key === scope) ?? options[0];

  return (
    <>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", minWidth: 0 }}>
        <span style={{ fontSize: 13, color: "var(--ws-ink-60)", maxWidth: 220, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title="Agency account">
          {orgName}
        </span>
        <span aria-hidden="true" style={{ color: "var(--ws-ink-45)" }}>
          /
        </span>
        <WorkspaceMenu label={current.label} scope={scope} options={options} accounts={accounts} accountId={orgId} role={role} onPickWorkspace={pickWorkspace} onPickAccount={pickAccount} disabled={busy} />
      </div>
      {canUpload && !carriesOwnAction && (
        <Button variant="primary" icon="upload" href="/signal/analyze">
          Analyse creative
        </Button>
      )}
    </>
  );
}
