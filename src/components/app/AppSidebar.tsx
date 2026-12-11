"use client";

import { Fragment, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { identifyForAnalytics, resetAnalyticsIdentity } from "@/lib/analytics-client";
import { usePathname, useRouter } from "next/navigation";
import styles from "./app.module.css";
import { Icon, type IconName } from "./icons";
import { Avatar, cx } from "./ui";
import { useOutside, useProductEntries } from "./AppHeader";
import { BrandMark } from "@/components/brand";
import { SignalLogo } from "./signal-logo";
import { NotificationBell } from "@/components/notification-bell";
import { ThemeToggle } from "./theme-toggle";
import { useCommandPalette } from "@/components/ws-command-palette";
import { createClient } from "@/lib/supabase/client";
import { useProductHref } from "@/lib/use-product-href";
import { SIDEBAR_COOKIE } from "./sidebar-pref";
import { menuPosition } from "./anchored-menu";

export type SidebarItem = {
  href: string;
  label: string;
  icon: IconName;
  // Signal: an icon drawn from an SVG file (used as a mask, so it takes the item's text colour) and a small hint chip, as in the design file.
  maskIcon?: string;
  hint?: string;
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
      {item.maskIcon ? <span className={styles.sbMask} style={{ WebkitMaskImage: `url(${item.maskIcon})`, maskImage: `url(${item.maskIcon})` }} aria-hidden="true" /> : <Icon name={item.icon} size={18} />}
      <span className={styles.sbLabel}>{item.label}</span>
      {item.hint && <span className={styles.sbHint}>{item.hint}</span>}
    </Link>
  );
}

function ProductMenu({ showOutlier, current, name }: { showOutlier: boolean; current: "workspace" | "signal" | "outlier"; name: string }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<React.CSSProperties>({});
  const ref = useRef<HTMLDivElement>(null);
  useOutside(ref, () => setOpen(false), open);
  const entries = useProductEntries(showOutlier);
  return (
    <div ref={ref} className={styles.sbProduct}>
      <button type="button" className={cx(styles.sbProductBtn, styles.sbTip)} data-tip={`${name} · switch app`} aria-haspopup="menu" aria-expanded={open} aria-label={`${name}${current === "workspace" ? "" : " by Creos Labs"}. Switch app`} onClick={() => { setPos(menuPosition(ref.current)); setOpen((v) => !v); }}>
        {current === "signal" ? (
          <span className={styles.sbLogo}>
            <SignalLogo />
          </span>
        ) : (
          <>
            <BrandMark size={24} />
            <span className={styles.sbName}>{name}</span>
          </>
        )}
        <Icon name="chevronDown" size={14} className={styles.sbChevron} style={{ color: "var(--ws-ink-45)", marginLeft: "auto" }} />
      </button>
      {open && (
        <div className={styles.sbMenu} style={pos} role="menu" aria-label="Switch app">
          <p className={styles.menuLabel} style={{ textTransform: "none", letterSpacing: 0, fontSize: 12 }}>
            Creos Labs apps
          </p>
          {entries.map((e) => (
            e.href === null ? (
              <span key={e.key} role="menuitem" aria-disabled="true" className={cx(styles.menuItem, styles.menuItemMuted)} style={{ cursor: "not-allowed", opacity: 0.6 }}>
                {e.label}
                <span style={{ fontSize: 11 }}>Coming soon</span>
              </span>
            ) : (
              <Link key={e.key} href={e.href} role="menuitem" onClick={() => setOpen(false)} className={cx(styles.menuItem, e.key !== current && styles.menuItemMuted)} aria-current={e.key === current ? "true" : undefined}>
                {e.label}
                {e.key === current && <span style={{ color: "var(--ws-accent-text)" }}>•</span>}
              </Link>
            )
          ))}
        </div>
      )}
    </div>
  );
}

function UsageBlock({ usage, signal }: { usage: SidebarUsage; signal?: boolean }) {
  const billingHref = useProductHref("root", "/workspace/billing");
  const fraction = usage.limit ? Math.min(1, usage.used / usage.limit) : 0;
  const resets = new Date(usage.resetsOn).toLocaleDateString("en-AU", { day: "numeric", month: "short" });
  const summary = usage.limit === null ? `${usage.used} used, no monthly cap` : `${usage.used} of ${usage.limit.toLocaleString("en-AU")} analyses used`;
  return (
    <Link href={billingHref} className={cx(styles.sbUsage, styles.sbTip)} data-tip={`${usage.planLabel}: ${summary}`} aria-label={`${usage.planLabel} plan. ${summary}. Subscription and usage`}>
      <span className={styles.sbUsageMini}>{usage.limit === null ? usage.used : `${Math.round(fraction * 100)}%`}</span>
      <div className={cx(styles.sbUsageRow, styles.sbUsageFull)}>
        <span>{usage.planLabel} plan</span>
        <span className={styles.sbUsageNum}>{usage.limit === null ? usage.used : `${usage.used}${signal ? " / " : "/"}${usage.limit.toLocaleString("en-AU")}`}</span>
      </div>
      <div className={styles.sbBar} role="progressbar" aria-valuemin={0} aria-valuemax={usage.limit ?? undefined} aria-valuenow={usage.used} aria-label="Analyses used this month">
        <div className={cx(styles.sbBarFill, usage.state !== "ok" && styles.sbBarWarn)} style={{ width: usage.limit === null ? "0%" : `${Math.round(fraction * 100)}%` }} />
      </div>
      <div className={cx(styles.sbUsageNote, styles.sbUsageFull)}>
        {signal
          ? usage.state === "exhausted"
            ? "Limit reached"
            : `${usage.used.toLocaleString("en-AU")} ${usage.used === 1 ? "analysis" : "analyses"} used this month`
          : `${usage.state === "exhausted" ? "Limit reached" : usage.remaining === null ? "Shared across your workspaces" : `${usage.remaining.toLocaleString("en-AU")} left`} · resets ${resets}`}
      </div>
      <span className={styles.sbManage}>
        Manage plan
        <Icon name="arrowRight" size={14} />
      </span>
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
  scopeKey,
  contextLabel,
  product = { key: "signal", name: "Signal", helpSubject: "Signal support" },
  footItem = { href: "/signal/team", label: "Organisation settings", icon: "sliders" },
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
  // Changes when the workspace or organisation changes, so the page below starts clean and keeps nothing from the previous one.
  scopeKey: string;
  // Shown in the narrow-screen top bar, where the workspace selector is inside the drawer: the workspace the person is in.
  contextLabel?: string;
  // Which app this shell frames. One shell serves Creos Labs, Signal and Outlier, so there is one navigation system to keep consistent.
  product?: { key: "workspace" | "signal" | "outlier"; name: string; helpSubject: string };
  // The row above the profile menu, if any.
  footItem?: SidebarItem | null;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const mobile = useIsMobile();
  const openPalette = useCommandPalette();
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

  // Counts this person under their opaque id, or opts an operator out, on every Signal and Workspace page.
  useEffect(() => {
    void identifyForAnalytics();
  }, []);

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
    resetAnalyticsIdentity();
    router.push("/login");
    router.refresh();
  }

  // The New analysis row shows ⌘ N in Signal. Browsers may keep Cmd+N for themselves; where the page does receive it, it opens New analysis.
  useEffect(() => {
    if (product.key !== "signal" || !canAnalyse) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "n") {
        e.preventDefault();
        router.push(newAnalysisHref);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [product.key, canAnalyse, newAnalysisHref, router]);

  const dialog = mobile && drawerOpen;

  return (
    <div className={styles.shell} data-collapsed={collapsed} data-product={product.key} data-skin={product.key === "outlier" ? undefined : "signal"}>
      <aside
        ref={asideRef}
        className={styles.sidebar}
        data-open={drawerOpen}
        aria-label={product.name}
        {...(dialog ? { role: "dialog", "aria-modal": true } : {})}
        onMouseOver={showTip}
        onClick={() => setTip(null)}
        onFocus={showTip}
        onMouseLeave={() => setTip(null)}
        onBlur={() => setTip(null)}
      >
        <div className={styles.sbScroll}>
          <div className={styles.sbTop}>
            <ProductMenu showOutlier={showOutlier} current={product.key} name={product.name} />
            <button type="button" className={cx(styles.sbCollapseBtn, styles.sbTip)} data-tip={collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-pressed={collapsed} onClick={toggle}>
              <Icon name="panel" size={18} />
            </button>
          </div>

          <div className={styles.sbScope}>{scope}</div>

          {canAnalyse && (
            <Link href={newAnalysisHref} className={cx(styles.btn, styles.btnPrimary, styles.btnSm, styles.sbNew, styles.sbTip)} data-tip="New analysis" aria-current={pathname.startsWith("/signal/analyze") ? "page" : undefined}>
              <Icon name="plus" size={16} />
              <span className={styles.sbNewText}>New analysis</span>
            </Link>
          )}

          <nav ref={navRef} aria-label={product.name} onKeyDown={onNavKey} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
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
          {usage && <UsageBlock usage={usage} signal={product.key === "signal"} />}
          {footItem && <NavLink item={footItem} pathname={pathname} />}
          <ProfileMenu user={user} onSignOut={signOut} helpSubject={product.helpSubject} signal={product.key === "signal"} />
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
            {contextLabel && <span className={styles.appbarContext}>{contextLabel}</span>}
          </div>
          <button type="button" className={styles.search} onClick={openPalette} style={product.key === "signal" ? undefined : { width: 200 }}>
            <Icon name="searchGlass" />
            <span>{product.key === "signal" ? "Search creatives, clients..." : "Search"}</span>
            <span className={cx(styles.mono, styles.kbd)}>{product.key === "signal" ? "⌘ K" : "⌘K"}</span>
          </button>
          {product.key !== "outlier" && <ThemeToggle />}
          <NotificationBell />
          {canAnalyse && (
            <Link href={newAnalysisHref} className={cx(styles.btn, styles.btnPrimary, styles.btnSm)} style={{ display: mobile ? "inline-flex" : "none" }} aria-label="New analysis">
              <Icon name="plus" size={16} />
            </Link>
          )}
          {canAnalyse && product.key === "signal" && (
            <Link href={newAnalysisHref} className={cx(styles.btn, styles.btnPrimary, styles.appbarNew)}>
              <Icon name="plus" size={16} />
              New analysis
            </Link>
          )}
        </div>
        <Fragment key={scopeKey}>{children}</Fragment>
      </div>
    </div>
  );
}

// The person's own menu: account, help and sign out live here rather than as three rows of their own.
function ProfileMenu({ user, onSignOut, helpSubject, signal }: { user: { name: string; email: string; initials: string }; onSignOut: () => void; helpSubject: string; signal?: boolean }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<React.CSSProperties>({});
  const ref = useRef<HTMLDivElement>(null);
  useOutside(ref, () => setOpen(false), open);
  const accountHref = useProductHref("root", "/workspace/account");
  return (
    <div ref={ref} style={{ position: "relative" }}>
      <button type="button" className={cx(styles.sbItem, styles.sbTip)} data-tip={user.name} aria-haspopup="menu" aria-expanded={open} aria-label={`${user.name}. Open your menu`} onClick={() => { setPos(menuPosition(ref.current, "up")); setOpen((v) => !v); }}>
        <span className={styles.sbAvatar}>
          <Avatar initials={user.initials.slice(0, 1)} size={22} paper />
        </span>
        <span className={styles.sbWho}>
          <span className={styles.sbLabel}>{user.name}</span>
          <span className={styles.sbEmail}>{user.email}</span>
        </span>
        {signal ? (
          <span className={styles.sbDots} aria-hidden="true">
            •••
          </span>
        ) : (
          <Icon name="chevronDown" size={13} className={styles.sbChevron} style={{ marginLeft: "auto", color: "var(--ws-ink-45)", transform: "rotate(180deg)" }} />
        )}
      </button>
      {open && (
        <div className={styles.sbMenu} style={pos} role="menu" aria-label="Your menu">
          <p className={styles.menuEmail}>{user.email}</p>
          <div className={styles.menuRule} />
          <Link role="menuitem" href={accountHref} className={styles.menuItem} onClick={() => setOpen(false)}>
            Your account
          </Link>
          <a role="menuitem" href={`mailto:hello@creos-labs.com?subject=${encodeURIComponent(helpSubject)}`} className={styles.menuItem} onClick={() => setOpen(false)}>
            Help and support
          </a>
          <div className={styles.menuRule} />
          <button type="button" role="menuitem" className={styles.menuItem} onClick={onSignOut}>
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
