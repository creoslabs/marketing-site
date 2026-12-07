"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import styles from "./app.module.css";
import { Icon, type IconName } from "./icons";
import { Avatar, cx } from "./ui";
import { useOutside, useProductEntries } from "./AppHeader";
import { BrandMark } from "@/components/brand";
import { NotificationBell } from "@/components/notification-bell";
import { useCommandPalette } from "@/components/ws-command-palette";
import { createClient } from "@/lib/supabase/client";
import { useProductHref } from "@/lib/use-product-href";
import { SIDEBAR_COOKIE } from "./sidebar-pref";
import { menuPosition } from "./anchored-menu";

export type SidebarItem = {
  href: string;
  label: string;
  icon: IconName;
  // Active only on this exact path.
  exact?: boolean;
  // Also active on these path prefixes (a report belongs to the library it came from).
  alsoActiveOn?: string[];
};
export type SidebarGroup = { label?: string; items: SidebarItem[] };

// What the sidebar shows about this month's analyses. Comes from the same backend allowance the billing page uses.
export type SidebarUsage = {
  planLabel: string;
  used: number;
  // Null when the organisation has no monthly cap.
  limit: number | null;
  remaining: number | null;
  resetsOn: string;
  state: "ok" | "warning" | "exhausted";
};


function itemActive(item: SidebarItem, pathname: string) {
  const on = (p: string) => pathname === p || pathname.startsWith(`${p}/`);
  return (item.exact ? pathname === item.href : on(item.href)) || (item.alsoActiveOn ?? []).some(on);
}

// True below the width at which the sidebar becomes a drawer.
function useIsMobile() {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia("(max-width: 900px)");
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia("(max-width: 900px)").matches,
    () => false
  );
}

function NavLink({ item, pathname }: { item: SidebarItem; pathname: string }) {
  const active = itemActive(item, pathname);
  return (
    <Link href={item.href} className={cx(styles.sbItem, styles.sbTip, active && styles.sbItemActive)} aria-current={active ? "page" : undefined} data-tip={item.label} data-nav>
      <Icon name={item.icon} size={18} />
      <span className={styles.sbLabel}>{item.label}</span>
    </Link>
  );
}

function ProductMenu({ showOutlier }: { showOutlier: boolean }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<React.CSSProperties>({});
  const ref = useRef<HTMLDivElement>(null);
  useOutside(ref, () => setOpen(false), open);
  const entries = useProductEntries(showOutlier);
  return (
    <div ref={ref} className={styles.sbProduct}>
      <button type="button" className={cx(styles.sbProductBtn, styles.sbTip)} data-tip="Signal · switch app" aria-haspopup="menu" aria-expanded={open} aria-label="Signal by Creos Labs. Switch app" onClick={() => { setPos(menuPosition(ref.current)); setOpen((v) => !v); }}>
        <BrandMark size={24} />
        <span className={styles.sbName}>Signal</span>
        <Icon name="chevronDown" size={14} className={styles.sbChevron} style={{ color: "var(--ws-ink-45)", marginLeft: "auto" }} />
      </button>
      {open && (
        <div className={styles.sbMenu} style={pos} role="menu" aria-label="Switch app">
          <p className={styles.menuLabel} style={{ textTransform: "none", letterSpacing: 0, fontSize: 12 }}>
            Creos Labs apps
          </p>
          {entries.map((e) => (
            <Link key={e.key} href={e.href} role="menuitem" onClick={() => setOpen(false)} className={cx(styles.menuItem, e.key !== "signal" && styles.menuItemMuted)}>
              {e.label}
              {e.key === "signal" && <span style={{ color: "var(--ws-accent)" }}>•</span>}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

function UsageBlock({ usage }: { usage: SidebarUsage }) {
  const billingHref = useProductHref("root", "/workspace/billing");
  const fraction = usage.limit ? Math.min(1, usage.used / usage.limit) : 0;
  const resets = new Date(usage.resetsOn).toLocaleDateString("en-AU", { day: "numeric", month: "short" });
  const summary = usage.limit === null ? `${usage.used} used, no monthly cap` : `${usage.used} of ${usage.limit.toLocaleString("en-AU")} analyses used`;
  return (
    <Link href={billingHref} className={cx(styles.sbUsage, styles.sbTip)} data-tip={`${usage.planLabel}: ${summary}`} aria-label={`${usage.planLabel} plan. ${summary}. Subscription and usage`}>
      <span className={styles.sbUsageMini}>{usage.limit === null ? usage.used : `${Math.round(fraction * 100)}%`}</span>
      <div className={cx(styles.sbUsageRow, styles.sbUsageFull)}>
        <span>{usage.planLabel} plan</span>
        <span className={styles.sbUsageNum}>{usage.limit === null ? usage.used : `${usage.used}/${usage.limit.toLocaleString("en-AU")}`}</span>
      </div>
      <div className={styles.sbBar} role="progressbar" aria-valuemin={0} aria-valuemax={usage.limit ?? undefined} aria-valuenow={usage.used} aria-label="Analyses used this month">
        <div className={cx(styles.sbBarFill, usage.state !== "ok" && styles.sbBarWarn)} style={{ width: usage.limit === null ? "0%" : `${Math.round(fraction * 100)}%` }} />
      </div>
      <div className={cx(styles.sbUsageNote, styles.sbUsageFull)}>
        {usage.state === "exhausted" ? "Limit reached" : usage.remaining === null ? "Shared across your workspaces" : `${usage.remaining.toLocaleString("en-AU")} left`} · resets {resets}
      </div>
    </Link>
  );
}

// The application shell: a persistent, collapsible sidebar and a slim bar above the page. Below 900px the sidebar is a drawer.
export function AppShell({
  groups,
  scope,
  usage,
  user,
  showOutlier,
  initialCollapsed,
  newAnalysisHref,
  canAnalyse,
  children,
}: {
  groups: SidebarGroup[];
  // The organisation and workspace selectors, rendered by the product.
  scope: React.ReactNode;
  usage: SidebarUsage | null;
  user: { name: string; email: string; initials: string };
  showOutlier: boolean;
  initialCollapsed: boolean;
  newAnalysisHref: string;
  // Viewers can look but not upload, so they are not offered the button.
  canAnalyse: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const mobile = useIsMobile();
  const openPalette = useCommandPalette();
  const accountHref = useProductHref("root", "/workspace/account");
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  // Tied to the pathname it was opened on, so navigating closes the drawer without an effect.
  const [openAt, setOpenAt] = useState<string | null>(null);
  const drawerOpen = openAt === pathname;
  const navRef = useRef<HTMLElement>(null);
  const asideRef = useRef<HTMLElement>(null);
  // Collapsed, labels are tooltips: one element placed beside whatever is hovered or focused (fixed, so the scroll area cannot clip it).
  const [tip, setTip] = useState<{ text: string; top: number; left: number } | null>(null);
  const showTip = (e: React.SyntheticEvent) => {
    if (!collapsed || mobile) return;
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-tip]");
    if (!el) return setTip(null);
    const r = el.getBoundingClientRect();
    setTip({ text: el.dataset.tip ?? "", top: r.top + r.height / 2, left: r.right + 10 });
  };

  function toggle() {
    const next = !collapsed;
    setCollapsed(next);
    document.cookie = `${SIDEBAR_COOKIE}=${next ? "collapsed" : "expanded"}; path=/; max-age=31536000; samesite=lax`;
  }

  // The drawer: Escape closes it and focus moves into it when it opens.
  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpenAt(null);
    document.addEventListener("keydown", onKey);
    asideRef.current?.querySelector<HTMLElement>("a,button")?.focus();
    return () => document.removeEventListener("keydown", onKey);
  }, [drawerOpen]);

  // Up and down move between destinations; Home and End jump to the ends.
  function onNavKey(e: React.KeyboardEvent) {
    const links = [...(navRef.current?.querySelectorAll<HTMLElement>("[data-nav]") ?? [])];
    const i = links.indexOf(document.activeElement as HTMLElement);
    if (i < 0) return;
    const go = (n: number) => {
      e.preventDefault();
      links[(n + links.length) % links.length]?.focus();
    };
    if (e.key === "ArrowDown") go(i + 1);
    else if (e.key === "ArrowUp") go(i - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(links.length - 1);
  }

  async function signOut() {
    await createClient().auth.signOut();
    router.push("/login");
    router.refresh();
  }

  const dialog = mobile && drawerOpen;

  return (
    <div className={styles.shell} data-collapsed={collapsed}>
      <aside
        ref={asideRef}
        className={styles.sidebar}
        data-open={drawerOpen}
        aria-label="Signal"
        {...(dialog ? { role: "dialog", "aria-modal": true } : {})}
        onMouseOver={showTip}
        onClick={() => setTip(null)}
        onFocus={showTip}
        onMouseLeave={() => setTip(null)}
        onBlur={() => setTip(null)}
      >
        <div className={styles.sbScroll}>
          <div className={styles.sbTop}>
            <ProductMenu showOutlier={showOutlier} />
            <button type="button" className={cx(styles.sbCollapseBtn, styles.sbTip)} data-tip={collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-pressed={collapsed} onClick={toggle}>
              <Icon name="panel" size={18} />
            </button>
          </div>

          <div className={styles.sbScope}>{scope}</div>

          {canAnalyse && (
            <Link href={newAnalysisHref} className={cx(styles.btn, styles.btnPrimary, styles.sbNew, styles.sbTip)} data-tip="New analysis">
              <Icon name="plus" size={16} />
              <span className={styles.sbNewText}>New analysis</span>
            </Link>
          )}

          <nav ref={navRef} aria-label="Signal" onKeyDown={onNavKey} style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            {groups.map((g, i) => (
              <div key={g.label ?? i} className={styles.sbGroup}>
                {g.label && <span className={styles.sbGroupLabel}>{g.label}</span>}
                {g.items.map((item) => (
                  <NavLink key={item.href} item={item} pathname={pathname} />
                ))}
              </div>
            ))}
          </nav>
        </div>

        <div className={styles.sbFoot}>
          {usage && <UsageBlock usage={usage} />}
          <FootLinks />
          <Link href={accountHref} className={cx(styles.sbItem, styles.sbTip)} data-tip={`${user.name} · profile`} aria-label={`Profile: ${user.name}`}>
            <Avatar initials={user.initials.slice(0, 1)} size={22} paper />
            <span className={styles.sbLabel}>{user.name}</span>
          </Link>
          <button type="button" className={cx(styles.sbItem, styles.sbTip)} data-tip="Sign out" onClick={signOut}>
            <Icon name="logout" size={18} />
            <span className={styles.sbLabel}>Sign out</span>
          </button>
        </div>
      </aside>

      {tip && collapsed && (
        <div role="tooltip" className={styles.sbTooltip} style={{ top: tip.top, left: tip.left }}>
          {tip.text}
        </div>
      )}

      {drawerOpen && <div className={styles.sbBackdrop} onClick={() => setOpenAt(null)} aria-hidden="true" />}

      <div className={styles.shellMain}>
        <div className={styles.appbar}>
          <div className={styles.appbarMenu}>
            <button type="button" className={styles.iconBtn} aria-label={drawerOpen ? "Close menu" : "Open menu"} aria-expanded={drawerOpen} onClick={() => setOpenAt(drawerOpen ? null : pathname)}>
              <Icon name={drawerOpen ? "close" : "panel"} />
            </button>
            <BrandMark size={22} />
          </div>
          <button type="button" className={styles.search} onClick={openPalette} style={{ width: 200 }}>
            <Icon name="searchGlass" />
            <span>Search</span>
            <span className={cx(styles.mono, styles.kbd)}>⌘K</span>
          </button>
          <NotificationBell />
          {canAnalyse && (
            <Link href={newAnalysisHref} className={cx(styles.btn, styles.btnPrimary, styles.btnSm)} style={{ display: mobile ? "inline-flex" : "none" }} aria-label="New analysis">
              <Icon name="plus" size={16} />
            </Link>
          )}
        </div>
        {children}
      </div>
    </div>
  );
}

// Organisation settings, subscription and usage, and help: the links that sit at the bottom.
function FootLinks() {
  const billingHref = useProductHref("root", "/workspace/billing");
  const pathname = usePathname();
  const items: SidebarItem[] = [{ href: "/signal/team", label: "Organisation settings", icon: "sliders" }];
  return (
    <>
      {items.map((item) => (
        <NavLink key={item.href} item={item} pathname={pathname} />
      ))}
      <Link href={billingHref} className={cx(styles.sbItem, styles.sbTip)} data-tip="Subscription and usage">
        <Icon name="card" size={18} />
        <span className={styles.sbLabel}>Subscription and usage</span>
      </Link>
      <a href="mailto:hello@creos-labs.com?subject=Signal%20support" className={cx(styles.sbItem, styles.sbTip)} data-tip="Help and support">
        <Icon name="help" size={18} />
        <span className={styles.sbLabel}>Help and support</span>
      </a>
    </>
  );
}
