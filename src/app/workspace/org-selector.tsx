"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import styles from "@/components/app/app.module.css";
import { Icon } from "@/components/app/icons";
import { cx } from "@/components/app/ui";
import { useOutside } from "@/components/app/AppHeader";
import { menuPosition } from "@/components/app/anchored-menu";
import { useToast } from "@/components/ws-toast";
import { ROLE_LABEL, type Role } from "@/lib/signal/roles";

// The parent workspace's selector: the organisation only. Brand workspaces
// (a client's own creative, reports and history) belong to Signal and are chosen
// there, so the two levels are never shown as one list.
export function OrgSelector({ orgId, orgName, role, accounts }: { orgId: string | null; orgName: string; role: Role | null; accounts: { id: string; name: string; role: Role }[] }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pos, setPos] = useState<React.CSSProperties>({});
  const ref = useRef<HTMLDivElement>(null);
  useOutside(ref, () => setOpen(false), open);

  async function pick(id: string) {
    setOpen(false);
    if (id === orgId) return;
    setBusy(true);
    const res = await fetch("/api/signal/team/switch", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ orgId: id }) });
    setBusy(false);
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      toast(data?.error ?? "Couldn’t switch organisation.", "error");
      return;
    }
    // The choice is saved server-side and re-checked on every request; Signal reads the same one.
    router.refresh();
  }

  return (
    <div ref={ref} style={{ position: "relative", opacity: busy ? 0.6 : 1 }}>
      <button
        type="button"
        className={cx(styles.sbSelect, styles.sbTip)}
        data-tip={orgName}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Organisation: ${orgName}. Open the organisation menu`}
        disabled={busy}
        onClick={() => {
          setPos(menuPosition(ref.current));
          setOpen((v) => !v);
        }}
      >
        <span aria-hidden="true" style={{ width: 28, height: 28, flex: "none", borderRadius: 7, background: "var(--ws-accent-tint)", border: "1px solid var(--ws-accent-tint-border)", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 800, color: "var(--ws-accent-text)" }}>
          {(orgName.trim()[0] ?? "?").toUpperCase()}
        </span>
        <span className={styles.sbSelectText}>
          <span className={styles.sbSelectValue}>{orgName}</span>
          <span className={styles.sbSelectKicker}>{role ? `Organisation · ${ROLE_LABEL[role]}` : "Organisation"}</span>
        </span>
        <Icon name="chevronDown" size={14} className={styles.sbChevron} style={{ color: "var(--ws-ink-45)" }} />
      </button>
      {open && (
        <div className={styles.sbMenu} style={pos} role="menu" aria-label="Organisations">
          <span className={styles.menuLabel} style={{ textTransform: "none", letterSpacing: 0, fontSize: 12 }}>
            {accounts.length > 1 ? "Your organisations" : "Organisation"}
          </span>
          {accounts.map((a) => (
            <button key={a.id} type="button" role="menuitemradio" aria-checked={a.id === orgId} className={styles.menuItem} onClick={() => pick(a.id)} style={a.id === orgId ? { background: "var(--ws-surface-header)" } : undefined}>
              <span style={{ flex: 1, minWidth: 0, textAlign: "left", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{a.name}</span>
              <span style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>{ROLE_LABEL[a.role]}</span>
              {a.id === orgId && <Icon name="check" size={14} style={{ color: "var(--ws-accent)" }} />}
            </button>
          ))}
          <div className={styles.menuRule} />
          <Link role="menuitem" href="/workspace/team" className={styles.menuItem} onClick={() => setOpen(false)}>
            Organisation settings
          </Link>
        </div>
      )}
    </div>
  );
}
