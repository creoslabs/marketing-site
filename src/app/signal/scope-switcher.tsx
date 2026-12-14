"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import styles from "@/components/app/app.module.css";
import { Icon } from "@/components/app/icons";
import { cx } from "@/components/app/ui";
import { useOutside } from "@/components/app/AppHeader";
import { menuPosition } from "@/components/app/anchored-menu";
import { useToast } from "@/components/ws-toast";
import { ROLE_LABEL, can, type Role } from "@/lib/signal/roles";

type Account = { id: string; name: string; role: Role };

const initialOf = (name: string) => {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[1][0] : (words[0]?.slice(0, 2) ?? "?")).toUpperCase();
};

// A rounded tile with the workspace's initial, in the file's purple gradient.
function Mark({ name, size = 34 }: { name: string; size?: number }) {
  return (
    <span aria-hidden="true" style={{ width: size, height: size, flex: "none", borderRadius: 8, background: "linear-gradient(145deg, rgb(124, 104, 216) 6.17%, rgb(177, 139, 225) 93.83%)", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: size >= 30 ? 11 : 10, fontWeight: 700, color: "#f3f5f7" }}>
      {initialOf(name)}
    </span>
  );
}

export type WorkspaceLimits = { used: number; limit: number | null; canAdd: boolean };

// One compact selector for where the person is working. The client workspace is the label that matters; the organisation (the paying
// account that owns it) is shown beneath in smaller type. The menu lists the workspaces, can search them, offers to add one (when the
// plan has room), links to managing them, and, for the few people who belong to several organisations, switches organisation.
// Changing workspace is checked by the server and re-renders every page; changing organisation resets the workspace.
export function ScopeSwitcher({
  orgId,
  orgName,
  role,
  accounts,
  clients,
  scope,
  limits,
}: {
  orgId: string | null;
  orgName: string;
  role: Role;
  accounts: Account[];
  clients: { id: string; name: string; assetCount: number }[];
  scope: string;
  limits: WorkspaceLimits | null;
}) {
  const router = useRouter();
  const toast = useToast();
  // Which workspace is active. The layout (and so `scope`) is not re-rendered when someone moves between pages, so a link such as
  // /signal?client=<id> from the portfolio table would leave this naming the previous client while the page showed the new one. The
  // address is therefore followed too: a workspace named in it (and belonging to this organisation) becomes the active one at once,
  // and the server-provided value wins whenever the layout does re-render (refresh, switch, sign-in). The proxy records the same
  // choice in the cookie, so the pages, the library, new analysis and everything else read the same workspace.
  const urlWorkspace = useSearchParams().get("client");
  const fromUrl = urlWorkspace && clients.some((c) => c.id === urlWorkspace) ? urlWorkspace : null;
  // `base` is the server value this choice was made against: once the layout re-renders with a different one, the server wins again.
  const [chosen, setChosen] = useState<{ base: string; id: string } | null>(null);
  if (fromUrl && (chosen?.id !== fromUrl || chosen.base !== scope)) setChosen({ base: scope, id: fromUrl });
  const active = chosen && chosen.base === scope ? chosen.id : scope;
  const [posting, setBusy] = useState(false);
  const [switching, startTransition] = useTransition();
  const busy = posting || switching;
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState("");
  const [pos, setPos] = useState<React.CSSProperties>({});
  const ref = useRef<HTMLDivElement>(null);
  useOutside(ref, () => setOpen(false), open);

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
    setOpen(false);
    if (key === active) return;
    if (!(await post("/api/signal/scope", { client: key }, "Couldn’t switch workspace."))) return;
    // Drop any ?client= in the address so the saved choice takes effect. This only rewrites the address (Next keeps its router in step);
    // the one refresh below then renders the layout and the page together from the new cookie. A replace() followed by a refresh() was
    // two round trips that could land out of order, and the label used to change before either did, so the switcher could name one
    // workspace over another workspace's creatives (and uploads made then would follow the page, not the label).
    if (window.location.search) window.history.replaceState(null, "", window.location.pathname);
    // Inside a transition the label, and anything else reading `active`, keeps the old workspace until the new page has arrived; the
    // switcher stays dimmed and disabled meanwhile. Clearing `chosen` lets the server's value name the workspace once it lands.
    startTransition(() => {
      setChosen(null);
      router.refresh();
    });
  }

  async function pickAccount(id: string) {
    setOpen(false);
    if (id === orgId) return;
    // A workspace belongs to one organisation, so the choice resets with it.
    if (!(await post("/api/signal/team/switch", { orgId: id }, "Couldn’t switch organisation."))) return;
    await post("/api/signal/scope", { client: "all" }, "");
    router.replace("/signal/dashboard");
    router.refresh();
  }

  const hasWorkspaces = clients.length > 0;
  const current = clients.find((c) => c.id === active) ?? clients[0];
  const label = hasWorkspaces ? current.name : "No workspace yet";
  const shown = clients.filter((c) => c.name.toLowerCase().includes(filter.trim().toLowerCase()));
  const others = accounts.filter((a) => a.id !== orgId);
  const overLimit = limits && limits.limit !== null && limits.used > limits.limit;

  return (
    <div ref={ref} style={{ position: "relative", opacity: busy ? 0.6 : 1 }} aria-busy={busy || undefined}>
      <button
        type="button"
        className={cx(styles.sbSelect, styles.sbTip)}
        data-tip={`${label} · ${orgName}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Workspace: ${label}. Organisation: ${orgName}. Open the workspace menu`}
        disabled={busy}
        onClick={() => {
          setPos(menuPosition(ref.current));
          setFilter("");
          setOpen((v) => !v);
        }}
      >
        <Mark name={label} />
        <span className={styles.sbSelectText}>
          <span className={styles.sbSelectValue}>{label}</span>
          <span className={styles.sbSelectKicker}>{orgName}</span>
        </span>
        <Icon name="chevronDown" size={14} className={styles.sbChevron} style={{ color: "var(--ws-ink-45)" }} />
      </button>

      {open && (
        <div className={styles.sbMenu} style={pos} role="menu" aria-label="Workspaces">
          <span className={styles.menuLabel} style={{ display: "flex", flexDirection: "column", gap: 1, textTransform: "none", letterSpacing: 0 }}>
            <span style={{ fontSize: 9, fontWeight: 700, letterSpacing: "0.81px", textTransform: "uppercase" }}>Workspaces</span>
            <span style={{ fontSize: 12, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "var(--ws-ink)" }} title={orgName}>
              {orgName}
            </span>
          </span>
          {!hasWorkspaces && <p style={{ margin: 0, padding: "4px 12px 8px", fontSize: 13, lineHeight: 1.45, color: "var(--ws-ink-60)" }}>Add a workspace for each client to keep their creative, reports and history separate.</p>}
          {hasWorkspaces && clients.length > 5 && <input className={styles.input} placeholder="Find a workspace" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Find a workspace" style={{ margin: "4px 8px 6px", width: "calc(100% - 16px)" }} autoFocus />}
          <div style={{ maxHeight: 260, overflowY: "auto", display: hasWorkspaces ? undefined : "none" }}>
            {shown.length === 0 ? (
              <span style={{ display: "block", padding: "8px 12px", fontSize: 13, color: "var(--ws-ink-45)" }}>No workspace matches.</span>
            ) : (
              shown.map((c) => (
                <button key={c.id} type="button" role="menuitemradio" aria-checked={c.id === current?.id} className={styles.menuItem} onClick={() => pickWorkspace(c.id)} style={c.id === current?.id ? { background: "var(--ws-surface-header)" } : undefined}>
                  <Mark name={c.name} size={24} />
                  <span style={{ flex: 1, minWidth: 0, textAlign: "left", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.name}</span>
                  <span style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>{c.assetCount}</span>
                  {c.id === current?.id && <Icon name="check" size={14} style={{ color: "var(--ws-accent-text)" }} />}
                </button>
              ))
            )}
          </div>
          <div className={styles.menuRule} />
          {can.manageClients(role) &&
            (limits && !limits.canAdd ? (
              <div style={{ padding: "6px 12px 8px", fontSize: 12, lineHeight: 1.45, color: "var(--ws-ink-60)" }}>
                {overLimit ? `This organisation has ${limits.used} workspaces and its plan includes ${limits.limit}. Existing ones stay as they are; adding more needs a plan change.` : `Your plan includes ${limits.limit} workspace${limits.limit === 1 ? "" : "s"}, and all are in use.`}{" "}
                <a href="mailto:hello@creos-labs.com?subject=More%20Signal%20workspaces" style={{ fontWeight: 600 }}>
                  Ask about more
                </a>
              </div>
            ) : (
              <Link role="menuitem" href="/signal/team?tab=workspaces" className={styles.menuItem} onClick={() => setOpen(false)}>
                <Icon name="plus" size={14} />
                <span style={{ flex: 1, textAlign: "left" }}>Create workspace</span>
              </Link>
            ))}
          <Link role="menuitem" href="/signal/team?tab=workspaces" className={styles.menuItem} onClick={() => setOpen(false)}>
            Manage workspaces
          </Link>
          {others.length > 0 && (
            <>
              <div className={styles.menuRule} />
              <span className={styles.menuLabel} style={{ textTransform: "none", letterSpacing: 0, fontSize: 12 }}>
                Switch organisation
              </span>
              {others.map((a) => (
                <button key={a.id} type="button" role="menuitem" className={styles.menuItem} onClick={() => pickAccount(a.id)}>
                  <span style={{ flex: 1, textAlign: "left", fontWeight: 600 }}>{a.name}</span>
                  <span style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>{ROLE_LABEL[a.role]}</span>
                </button>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}
