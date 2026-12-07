"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import styles from "@/components/app/app.module.css";
import { Icon } from "@/components/app/icons";
import { cx } from "@/components/app/ui";
import { useOutside } from "@/components/app/AppHeader";
import { menuPosition } from "@/components/app/anchored-menu";
import { useToast } from "@/components/ws-toast";
import { ROLE_LABEL, can, type Role } from "@/lib/signal/roles";

type Account = { id: string; name: string; role: Role };

const initialOf = (name: string) => (name.trim()[0] ?? "?").toUpperCase();

function Mark({ name, size = 24 }: { name: string; size?: number }) {
  return (
    <span aria-hidden="true" style={{ width: size, height: size, flex: "none", borderRadius: "var(--ws-radius-sm)", background: "var(--ws-surface-header)", border: "1px solid var(--ws-hairline-strong)", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: size * 0.5, fontWeight: 700, color: "var(--ws-ink)" }}>
      {initialOf(name)}
    </span>
  );
}

// A selector in the sidebar: a kicker saying what is being chosen, and the current choice.
function Selector({ kicker, value, open, onToggle, tip }: { kicker: string; value: string; open: boolean; onToggle: () => void; tip: string }) {
  return (
    <button type="button" className={cx(styles.sbSelect, styles.sbTip)} data-tip={tip} aria-haspopup="menu" aria-expanded={open} aria-label={`${kicker}: ${value}. Open ${kicker.toLowerCase()} menu`} onClick={onToggle}>
      <Mark name={value} />
      <span className={styles.sbSelectText}>
        <span className={styles.sbSelectKicker}>{kicker}</span>
        <span className={styles.sbSelectValue}>{value}</span>
      </span>
      <Icon name="chevronDown" size={14} className={styles.sbChevron} style={{ color: "var(--ws-ink-45)" }} />
    </button>
  );
}

// The organisation is the paying account: its team, plan, shared allowance and report branding. Most people belong to one, so
// this is context; the few who belong to several switch here.
function OrganisationMenu({ orgName, accounts, accountId, role, onPick }: { orgName: string; accounts: Account[]; accountId: string | null; role: Role; onPick: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<React.CSSProperties>({});
  const ref = useRef<HTMLDivElement>(null);
  useOutside(ref, () => setOpen(false), open);
  const close = () => setOpen(false);
  const many = accounts.length > 1;
  return (
    <div ref={ref} style={{ position: "relative" }}>
      <Selector kicker="Organisation" value={orgName} open={open} onToggle={() => { setPos(menuPosition(ref.current)); setOpen((v) => !v); }} tip={`Organisation: ${orgName}`} />
      {open && (
        <div className={styles.sbMenu} style={pos} role="menu" aria-label="Organisation">
          {many && (
            <>
              <span className={styles.menuLabel} style={{ textTransform: "none", letterSpacing: 0, fontSize: 12 }}>
                Switch organisation
              </span>
              {accounts.map((a) => (
                <button key={a.id} type="button" role="menuitemradio" aria-checked={a.id === accountId} className={styles.menuItem} onClick={() => { close(); if (a.id !== accountId) onPick(a.id); }}>
                  <span style={{ flex: 1, textAlign: "left", fontWeight: 600 }}>{a.name}</span>
                  <span style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>{ROLE_LABEL[a.role]}</span>
                  {a.id === accountId && <Icon name="check" size={14} style={{ color: "var(--ws-accent)" }} />}
                </button>
              ))}
              <div className={styles.menuRule} />
            </>
          )}
          <span className={styles.menuLabel} style={{ textTransform: "none", letterSpacing: 0, fontSize: 12 }}>
            Your role: {ROLE_LABEL[role]}
          </span>
          <Link role="menuitem" href="/signal/team" className={styles.menuItem} onClick={close}>
            Organisation settings
          </Link>
          <Link role="menuitem" href="/signal/team#workspaces" className={styles.menuItem} onClick={close}>
            All workspaces
          </Link>
        </div>
      )}
    </div>
  );
}

// A workspace is one client's: its creative, reports and history. Switching it changes what every workspace page shows, and
// the server re-checks that the person may see it.
function WorkspaceMenu({ label, hasWorkspaces, scope, options, role, onPick, disabled }: { label: string; hasWorkspaces: boolean; scope: string; options: { key: string; label: string; count: number }[]; role: Role; onPick: (key: string) => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState("");
  const [pos, setPos] = useState<React.CSSProperties>({});
  const ref = useRef<HTMLDivElement>(null);
  useOutside(ref, () => setOpen(false), open);
  const many = options.length > 7;
  const shown = options.filter((o) => o.label.toLowerCase().includes(filter.trim().toLowerCase()));
  const close = () => setOpen(false);
  return (
    <div ref={ref} style={{ position: "relative", opacity: disabled ? 0.6 : 1 }}>
      <Selector kicker="Workspace" value={hasWorkspaces ? label : "No workspace yet"} open={open} onToggle={() => { if (!disabled) { setPos(menuPosition(ref.current)); setOpen((v) => !v); setFilter(""); } }} tip={`Workspace: ${hasWorkspaces ? label : "none yet"}`} />
      {open && (
        <div className={styles.sbMenu} style={pos} role="menu" aria-label="Workspaces">
          {!hasWorkspaces && (
            <p style={{ margin: 0, padding: "4px 12px 8px", fontSize: 13, lineHeight: 1.45, color: "var(--ws-ink-60)" }}>
              Add a workspace for each client to keep their creative, reports and history separate.
            </p>
          )}
          {hasWorkspaces && many && <input className={styles.input} placeholder="Find a workspace" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Find a workspace" style={{ margin: "4px 8px 6px", width: "calc(100% - 16px)" }} autoFocus />}
          <div style={{ maxHeight: 280, overflowY: "auto", display: hasWorkspaces ? undefined : "none" }}>
            {shown.length === 0 ? (
              <span style={{ display: "block", padding: "8px 12px", fontSize: 13, color: "var(--ws-ink-45)" }}>No workspace matches.</span>
            ) : (
              shown.map((o) => (
                <button key={o.key} type="button" role="menuitemradio" aria-checked={o.key === scope} className={styles.menuItem} onClick={() => { close(); onPick(o.key); }}>
                  <Mark name={o.label} size={24} />
                  <span style={{ flex: 1, minWidth: 0, textAlign: "left", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{o.label}</span>
                  <span style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>{o.count}</span>
                  {o.key === scope && <Icon name="check" size={14} style={{ color: "var(--ws-accent)" }} />}
                </button>
              ))
            )}
          </div>
          {(hasWorkspaces || can.manageClients(role)) && <div className={styles.menuRule} />}
          {can.manageClients(role) && (
            <Link role="menuitem" href="/signal/team#workspaces" className={styles.menuItem} onClick={close}>
              <Icon name="plus" size={14} />
              <span style={{ flex: 1, textAlign: "left" }}>New workspace</span>
            </Link>
          )}
          {hasWorkspaces && (
            <Link role="menuitem" href="/signal/team#workspaces" className={styles.menuItem} onClick={close}>
              Manage workspaces
            </Link>
          )}
        </div>
      )}
    </div>
  );
}

// Where the person is working, on every Signal page: the organisation and, inside it, the client workspace. Changing workspace
// scopes the library and the analysis defaults; changing organisation changes whose data is shown entirely, so it resets the workspace.
export function ScopeSwitcher({
  orgId,
  orgName,
  role,
  accounts,
  clients,
  scope,
}: {
  orgId: string | null;
  orgName: string;
  role: Role;
  accounts: Account[];
  clients: { id: string; name: string; assetCount: number }[];
  scope: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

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
    // A workspace belongs to one organisation, so the choice resets with it.
    if (!(await post("/api/signal/team/switch", { orgId: id }, "Couldn’t switch organisation."))) return;
    await post("/api/signal/scope", { client: "all" }, "");
    router.replace("/signal");
    router.refresh();
  }

  const options = clients.map((c) => ({ key: c.id, label: c.name, count: c.assetCount }));
  const current = options.find((o) => o.key === scope) ?? options[0];

  return (
    <>
      <OrganisationMenu orgName={orgName} accounts={accounts} accountId={orgId} role={role} onPick={pickAccount} />
      <WorkspaceMenu label={current?.label ?? ""} hasWorkspaces={clients.length > 0} scope={scope} options={options} role={role} onPick={pickWorkspace} disabled={busy} />
    </>
  );
}
